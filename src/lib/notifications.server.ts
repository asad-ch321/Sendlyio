import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendSlackForNotification } from "@/lib/slack.server";

export type NotificationSeverity = "info" | "success" | "warning" | "error";
export type NotificationType =
  | "admin_broadcast"
  | "campaign"
  | "reply"
  | "inbox_health"
  | "warmup"
  | "billing"
  | "product_update"
  | "data_retention";

export interface NotifyPayload {
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
  severity?: NotificationSeverity;
}

/**
 * High-value notification types that also go out as an email (in addition to
 * the in-app bell). Low-signal types (warmup, minor campaign/product updates)
 * stay in-app only to avoid inbox spam.
 */
const EMAIL_TYPES = new Set<NotificationType>(["reply", "inbox_health", "billing", "data_retention"]);

/** Service notices that are emailed even when the user turned notification emails off. */
const ALWAYS_EMAIL_TYPES = new Set<NotificationType>(["data_retention"]);

function appUrl(): string {
  return process.env.APP_URL ?? process.env.PUBLIC_APP_URL ?? "https://sendlyio.com";
}

function buildEmailHtml(p: NotifyPayload): string {
  const base = appUrl();
  const link = p.link ? (p.link.startsWith("http") ? p.link : `${base}${p.link}`) : null;
  const body = p.body ? `<p style="margin:0 0 16px;color:#475569;font-size:15px;line-height:1.6">${p.body}</p>` : "";
  const cta = link
    ? `<a href="${link}" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:8px">Open in Sendlyio</a>`
    : "";
  return `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px">
  <div style="font-weight:800;font-size:18px;color:#7c3aed;margin-bottom:20px">Sendlyio</div>
  <h1 style="margin:0 0 12px;font-size:18px;color:#0f172a">${p.title}</h1>
  ${body}
  ${cta}
  <p style="margin:28px 0 0;color:#94a3b8;font-size:12px;line-height:1.5">${
    ALWAYS_EMAIL_TYPES.has(p.type)
      ? "This is a service notice about your Sendlyio account data."
      : "You're receiving this because email notifications are on. Turn them off anytime in Settings → Notifications."
  }</p>
</div>`;
}

/** Enqueue an email for a notification when the recipient opted in. Best-effort. */
async function maybeEmail(
  userId: string,
  p: NotifyPayload,
  prefetched?: { email: string | null; email_notifications: boolean },
): Promise<void> {
  if (!EMAIL_TYPES.has(p.type)) return;
  try {
    let email = prefetched?.email ?? null;
    let enabled = prefetched?.email_notifications ?? true;
    if (!prefetched) {
      const { data } = await supabaseAdmin
        .from("profiles")
        .select("email, email_notifications")
        .eq("id", userId)
        .maybeSingle();
      email = (data as any)?.email ?? null;
      enabled = (data as any)?.email_notifications ?? true;
    }
    if (!enabled && !ALWAYS_EMAIL_TYPES.has(p.type)) return;
    // profiles.email can be null for older rows — fall back to the auth record.
    if (!email) {
      const { data: au } = await supabaseAdmin.auth.admin.getUserById(userId);
      email = au?.user?.email ?? null;
    }
    if (!email) return;

    await supabaseAdmin.rpc("enqueue_email", {
      queue_name: "transactional_emails",
      payload: {
        to: email,
        subject: p.title,
        html: buildEmailHtml(p),
        message_id: randomUUID(),
        idempotency_key: randomUUID(),
        label: `notification:${p.type}`,
        queued_at: new Date().toISOString(),
      },
    });
  } catch (e) {
    console.error("maybeEmail failed:", e instanceof Error ? e.message : e);
  }
}

export async function notifyUser(userId: string, p: NotifyPayload) {
  if (!userId) return;
  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    type: p.type,
    title: p.title,
    body: p.body ?? null,
    link: p.link ?? null,
    severity: p.severity ?? "info",
  });
  if (error) console.error("notifyUser failed:", error.message);
  await maybeEmail(userId, p);
  await sendSlackForNotification(userId, p);
}

export async function notifyUsers(userIds: string[], p: NotifyPayload) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return;
  const rows = ids.map((user_id) => ({
    user_id,
    type: p.type,
    title: p.title,
    body: p.body ?? null,
    link: p.link ?? null,
    severity: p.severity ?? "info",
  }));
  const { error } = await supabaseAdmin.from("notifications").insert(rows);
  if (error) console.error("notifyUsers failed:", error.message);

  // Slack fan-out is filtered per-user (by connection + subscribed events).
  await Promise.all(ids.map((id) => sendSlackForNotification(id, p)));

  if (!EMAIL_TYPES.has(p.type)) return;
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, email, email_notifications")
    .in("id", ids);
  await Promise.all(
    (profiles ?? []).map((row: any) =>
      maybeEmail(row.id, p, { email: row.email, email_notifications: row.email_notifications }),
    ),
  );
}
