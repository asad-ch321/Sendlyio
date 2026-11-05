/**
 * Bounce classification + handling for SMTP send path.
 *
 * Policy:
 *  - hard bounce (5xx, no-such-user, etc.) → suppress immediately, cancel pending
 *  - soft bounce (4xx, temporary) → increment bounce_count; after 3rd soft, escalate to hard
 *  - non-bounce errors (auth, connection refused, etc.) → not handled here
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type BounceType = "hard" | "soft" | null;

const SOFT_BOUNCE_THRESHOLD = 3;

const HARD_PATTERNS = [
  /no such user/i,
  /user unknown/i,
  /user not found/i,
  /does not exist/i,
  /invalid recipient/i,
  /no mailbox/i,
  /address rejected/i,
  /recipient address rejected/i,
  /mailbox unavailable/i,
  /relay access denied/i,
  /blocked/i,
  /blacklist/i,
];

const SOFT_PATTERNS = [
  /mailbox full/i,
  /over quota/i,
  /try again later/i,
  /temporarily/i,
  /greylist/i,
  /deferred/i,
  /timeout/i,
  /connection refused/i,
];

type AnyErr = {
  responseCode?: number;
  code?: string;
  message?: string;
  response?: string;
};

// Failures of the sender's own mailbox (bad password, connection) — the
// recipient's address is fine, so these must never count as a bounce.
const SENDER_SIDE_CODES = new Set(["EAUTH", "ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ECONNREFUSED", "ECONNRESET"]);
const AUTH_RESPONSE_CODES = new Set([454, 530, 534, 535]);
const AUTH_PATTERNS = [
  /invalid login/i,
  /authentication (?:credentials invalid|failed|unsuccessful|required)/i,
  /username and password not accepted/i,
  /application-specific password required/i,
];

/** True when the error is the sender's mailbox failing to log in. */
export function isSmtpAuthError(err: unknown): boolean {
  const e = (err ?? {}) as AnyErr;
  const code = typeof e.responseCode === "number" ? e.responseCode : null;
  const text = `${e.response ?? ""} ${e.message ?? ""}`;
  return e.code === "EAUTH" || (code !== null && AUTH_RESPONSE_CODES.has(code)) || AUTH_PATTERNS.some((re) => re.test(text));
}

/**
 * Map a thrown SMTP error (nodemailer-shaped) to a bounce type.
 * Returns null if the error is not recognized as a bounce.
 */
export function classifySmtpError(err: unknown): {
  type: BounceType;
  reason: string;
} {
  const e = (err ?? {}) as AnyErr;
  const code = typeof e.responseCode === "number" ? e.responseCode : null;
  const text = `${e.response ?? ""} ${e.message ?? ""}`.trim();
  const reason = (text || e.code || "unknown error").slice(0, 300);

  if (isSmtpAuthError(err) || (e.code && SENDER_SIDE_CODES.has(e.code))) {
    return { type: null, reason };
  }

  // 5xx — permanent failure
  if (code !== null && code >= 500 && code < 600) {
    return { type: "hard", reason };
  }
  // 4xx — transient failure
  if (code !== null && code >= 400 && code < 500) {
    return { type: "soft", reason };
  }

  // Fallback: pattern-match common phrases when responseCode is missing
  for (const re of HARD_PATTERNS) {
    if (re.test(text)) return { type: "hard", reason };
  }
  for (const re of SOFT_PATTERNS) {
    if (re.test(text)) return { type: "soft", reason };
  }

  return { type: null, reason };
}

/**
 * Apply a bounce against the lead + suppression list + pending emails.
 * Idempotent.
 */
export async function handleBounce(
  supabase: SupabaseClient,
  args: {
    userId: string;
    leadId: string;
    leadEmail: string;
    campaignId: string | null;
    type: "hard" | "soft";
    reason: string;
  },
): Promise<{ suppressed: boolean; finalType: "hard" | "soft" }> {
  const { data: leadRow } = await supabase
    .from("leads")
    .select("bounce_count")
    .eq("id", args.leadId)
    .maybeSingle();

  const currentCount = leadRow?.bounce_count ?? 0;
  const newCount = args.type === "soft" ? currentCount + 1 : currentCount;

  // Escalate soft → hard if threshold reached
  const finalType: "hard" | "soft" =
    args.type === "hard" || newCount >= SOFT_BOUNCE_THRESHOLD ? "hard" : "soft";

  await supabase
    .from("leads")
    .update({
      bounce_count: newCount,
      bounce_type: finalType,
      last_bounce_at: new Date().toISOString(),
      last_bounce_reason: args.reason.slice(0, 500),
      ...(finalType === "hard" ? { status: "bounced" } : {}),
    })
    .eq("id", args.leadId)
    .eq("user_id", args.userId);

  if (finalType !== "hard") {
    return { suppressed: false, finalType };
  }

  // Hard bounce — suppress + cancel queued follow-ups
  await supabase.from("suppressions").upsert(
    {
      user_id: args.userId,
      email: args.leadEmail,
      reason: "bounce",
      campaign_id: args.campaignId,
    },
    { onConflict: "user_id,email" },
  );

  await supabase
    .from("emails")
    .update({ status: "failed", error_message: `bounced: ${args.reason}`.slice(0, 500) })
    .eq("user_id", args.userId)
    .eq("lead_id", args.leadId)
    .eq("status", "queued");

  // Deliverability protection: if this campaign's bounce rate is high, auto-pause it
  // so a bad list can't keep sending and burn the sender's domain reputation.
  if (args.campaignId) {
    try {
      const [{ count: sentCount }, { count: bouncedCount }] = await Promise.all([
        supabase.from("emails").select("id", { count: "exact", head: true }).eq("campaign_id", args.campaignId).eq("status", "sent"),
        supabase.from("emails").select("id", { count: "exact", head: true }).eq("campaign_id", args.campaignId).not("bounced_at", "is", null),
      ]);
      const bounced = bouncedCount ?? 0;
      const total = (sentCount ?? 0) + bounced;
      if (total >= 20 && bounced / total > 0.05) {
        const { data: camp } = await supabase.from("campaigns").select("status").eq("id", args.campaignId).maybeSingle();
        if (camp?.status === "active") {
          await supabase.from("campaigns").update({ status: "paused" }).eq("id", args.campaignId);
          try {
            const { notifyUser } = await import("@/lib/notifications.server");
            await notifyUser(args.userId, {
              type: "inbox_health",
              severity: "warning",
              title: "Campaign auto-paused — high bounce rate",
              body: `Bounce rate hit ${Math.round((bounced / total) * 100)}% (${bounced}/${total}). Paused to protect your sender reputation. Verify/clean the list, then resume.`,
              link: "/campaigns",
            });
          } catch (e) { console.error("auto-pause notify failed", e); }
        }
      }
    } catch (e) { console.error("bounce-rate auto-pause check failed", e); }
  }

  return { suppressed: true, finalType };
}
