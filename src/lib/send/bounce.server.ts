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

  return { suppressed: true, finalType };
}
