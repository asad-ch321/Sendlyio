import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptToken, decryptToken } from "@/lib/oauth-crypto.server";
import type { NotifyPayload } from "@/lib/notifications.server";

/**
 * Slack integration (OAuth v2, Incoming Webhooks).
 *
 * A user connects their Slack workspace once ("Add to Slack") and picks a
 * channel; Slack returns an Incoming Webhook URL which we store encrypted. When
 * a high-signal notification fires (see notifications.server → notifyUser), we
 * post a message to that webhook if the user has Slack enabled for that type.
 *
 * No per-user API cost — the workspace is the user's own.
 */

const STATE_TTL_MS = 10 * 60 * 1000; // OAuth round-trip window

/** Absolute app origin (no trailing slash) used for redirect URIs and links. */
export function appOrigin(): string {
  return (process.env.APP_URL ?? process.env.PUBLIC_APP_URL ?? "https://sendlyio.com").replace(
    /\/+$/,
    "",
  );
}

/** OAuth redirect URI — must match the value registered in the Slack app. */
export function slackRedirectUri(): string {
  return `${appOrigin()}/api/integrations/slack/callback`;
}

/**
 * Encode the OAuth `state` param: authenticated-encrypted {userId, ts}. Because
 * encryptToken is AES-GCM, the value is tamper-proof; the timestamp bounds the
 * round trip so a leaked state can't be replayed later.
 */
export function encodeSlackState(userId: string): string {
  return encryptToken(JSON.stringify({ u: userId, t: Date.now() }));
}

/** Verify + decode the OAuth `state`; returns the userId or null if invalid/expired. */
export function decodeSlackState(state: string): string | null {
  try {
    const parsed = JSON.parse(decryptToken(state)) as { u?: unknown; t?: unknown };
    if (typeof parsed.u !== "string" || typeof parsed.t !== "number") return null;
    if (Date.now() - parsed.t > STATE_TTL_MS) return null;
    return parsed.u;
  } catch {
    return null;
  }
}

/** POST a simple message to a Slack Incoming Webhook. Best-effort; never throws. */
export async function postToSlackWebhook(webhookUrl: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    return res.ok;
  } catch (e) {
    console.error("[slack] webhook post failed:", e instanceof Error ? e.message : e);
    return false;
  }
}

/**
 * Forward a notification to the user's Slack channel, if connected + enabled +
 * subscribed to this notification type. Best-effort — failures are logged, never
 * thrown, so they can't break the notification pipeline.
 */
export async function sendSlackForNotification(userId: string, p: NotifyPayload): Promise<void> {
  if (!userId) return;
  try {
    const admin = supabaseAdmin as any;
    const { data } = await admin
      .from("slack_connections")
      .select("webhook_url_encrypted, enabled, events")
      .eq("user_id", userId)
      .maybeSingle();

    if (!data || data.enabled === false || !data.webhook_url_encrypted) return;
    const events: string[] = Array.isArray(data.events) ? data.events : [];
    if (events.length > 0 && !events.includes(p.type)) return;

    const webhookUrl = decryptToken(data.webhook_url_encrypted);
    const base = appOrigin();
    const link = p.link ? (p.link.startsWith("http") ? p.link : `${base}${p.link}`) : null;

    const lines = [`*${p.title}*`];
    if (p.body) lines.push(p.body);
    if (link) lines.push(`<${link}|Open in Sendlyio>`);

    await postToSlackWebhook(webhookUrl, lines.join("\n"));
  } catch (e) {
    console.error("[slack] notify dispatch failed:", e instanceof Error ? e.message : e);
  }
}
