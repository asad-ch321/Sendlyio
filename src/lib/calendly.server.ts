import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptToken, decryptToken } from "@/lib/oauth-crypto.server";

/**
 * Calendly integration (OAuth 2.0 + webhooks).
 *
 * A user connects their Calendly once. On connect we register a webhook
 * subscription (invitee.created / invitee.canceled) scoped to that user, with a
 * per-user callback URL and a shared signing key. When a prospect books, the
 * matching lead is marked hot and the user is notified (which also fans out to
 * Slack). Access tokens expire (~2h) so we store the refresh token and refresh
 * on demand. No per-user API cost — it's the user's own Calendly.
 */

const AUTH_BASE = "https://auth.calendly.com";
const API = "https://api.calendly.com";
const STATE_TTL_MS = 10 * 60 * 1000;
const EXPIRY_SKEW_MS = 5 * 60 * 1000;

export function appOrigin(): string {
  return (process.env.APP_URL ?? process.env.PUBLIC_APP_URL ?? "https://sendlyio.com").replace(
    /\/+$/,
    "",
  );
}

export function calendlyRedirectUri(): string {
  return `${appOrigin()}/api/integrations/calendly/callback`;
}

/** Per-user webhook callback URL — the opaque token identifies the connection. */
export function calendlyWebhookUrl(userId: string): string {
  return `${appOrigin()}/api/integrations/calendly/webhook?token=${encodeURIComponent(encryptToken(userId))}`;
}

/** Decode the userId carried in the webhook callback URL's token param. */
export function userIdFromWebhookToken(token: string): string | null {
  try {
    const v = decryptToken(token);
    return v || null;
  } catch {
    return null;
  }
}

// ── OAuth state ─────────────────────────────────────────────────────────────

export function encodeState(userId: string): string {
  return encryptToken(JSON.stringify({ u: userId, t: Date.now() }));
}

export function decodeState(state: string): string | null {
  try {
    const parsed = JSON.parse(decryptToken(state)) as { u?: unknown; t?: unknown };
    if (typeof parsed.u !== "string" || typeof parsed.t !== "number") return null;
    if (Date.now() - parsed.t > STATE_TTL_MS) return null;
    return parsed.u;
  } catch {
    return null;
  }
}

export function buildAuthorizeUrl(state: string): string {
  const clientId = process.env.CALENDLY_CLIENT_ID;
  if (!clientId) throw new Error("Calendly integration is not configured on the server.");
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: calendlyRedirectUri(),
    state,
  });
  return `${AUTH_BASE}/oauth/authorize?${params.toString()}`;
}

// ── Token exchange / refresh ────────────────────────────────────────────────

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  owner?: string; // user URI
  organization?: string; // organization URI
};

function basicAuthHeader(): string | null {
  const id = process.env.CALENDLY_CLIENT_ID;
  const secret = process.env.CALENDLY_CLIENT_SECRET;
  if (!id || !secret) return null;
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

async function postToken(body: Record<string, string>): Promise<TokenResponse | null> {
  const auth = basicAuthHeader();
  if (!auth) return null;
  try {
    const res = await fetch(`${AUTH_BASE}/oauth/token`, {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body).toString(),
    });
    if (!res.ok) {
      console.error("[calendly] token endpoint error:", res.status, await res.text());
      return null;
    }
    return (await res.json()) as TokenResponse;
  } catch (e) {
    console.error("[calendly] token request failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function exchangeCode(code: string): Promise<TokenResponse | null> {
  return postToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: calendlyRedirectUri(),
  });
}

type ConnRow = {
  user_id: string;
  access_token_encrypted: string;
  refresh_token_encrypted: string;
  expires_at: string;
  enabled: boolean;
};

async function ensureToken(row: ConnRow): Promise<string | null> {
  const expiresAt = new Date(row.expires_at).getTime();
  if (Date.now() < expiresAt - EXPIRY_SKEW_MS) {
    return decryptToken(row.access_token_encrypted);
  }
  const refreshed = await postToken({
    grant_type: "refresh_token",
    refresh_token: decryptToken(row.refresh_token_encrypted),
  });
  if (!refreshed) return null;

  const admin = supabaseAdmin as any;
  await admin
    .from("calendly_connections")
    .update({
      access_token_encrypted: encryptToken(refreshed.access_token),
      refresh_token_encrypted: encryptToken(refreshed.refresh_token),
      expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
    })
    .eq("user_id", row.user_id);

  return refreshed.access_token;
}

export async function getValidAccessToken(userId: string): Promise<string | null> {
  const admin = supabaseAdmin as any;
  const { data } = await admin
    .from("calendly_connections")
    .select("user_id, access_token_encrypted, refresh_token_encrypted, expires_at, enabled")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  return ensureToken(data as ConnRow);
}

// ── Webhook subscription management ─────────────────────────────────────────

export function newSigningKey(): string {
  return randomBytes(32).toString("hex");
}

/**
 * App-level webhook signing key from the Calendly OAuth app. Calendly may sign
 * OAuth-app webhooks with this rather than the per-subscription key, so the
 * receiver accepts either.
 */
export function appWebhookSigningKey(): string {
  return process.env.CALENDLY_WEBHOOK_SIGNING_KEY ?? "";
}

/** Register a user-scoped webhook subscription. Returns its resource URI. */
export async function createWebhookSubscription(
  token: string,
  args: { url: string; organization: string; user: string; signingKey: string },
): Promise<string | null> {
  try {
    const res = await fetch(`${API}/webhook_subscriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url: args.url,
        events: ["invitee.created", "invitee.canceled"],
        organization: args.organization,
        user: args.user,
        scope: "user",
        signing_key: args.signingKey,
      }),
    });
    if (!res.ok) {
      console.error("[calendly] create webhook failed:", res.status, await res.text());
      return null;
    }
    const json: any = await res.json();
    return json?.resource?.uri ?? null;
  } catch (e) {
    console.error("[calendly] create webhook error:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function deleteWebhookSubscription(token: string, webhookUri: string): Promise<void> {
  try {
    await fetch(webhookUri, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  } catch (e) {
    console.error("[calendly] delete webhook error:", e instanceof Error ? e.message : e);
  }
}

/** Verify a Calendly-Webhook-Signature header (`t=...,v1=...`) over the raw body. */
export function verifyWebhookSignature(signingKey: string, header: string | null, rawBody: string): boolean {
  if (!signingKey || !header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const [k, v] = p.split("=");
      return [k?.trim(), v?.trim()];
    }),
  ) as { t?: string; v1?: string };
  if (!parts.t || !parts.v1) return false;
  const expected = createHmac("sha256", signingKey).update(`${parts.t}.${rawBody}`).digest("hex");
  const a = Buffer.from(parts.v1);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ── Booking dispatch ────────────────────────────────────────────────────────

type InviteePayload = {
  email?: string;
  name?: string;
  scheduled_event?: { name?: string; start_time?: string };
};

/** Mark the matching lead hot and notify the user (also fans out to Slack). */
export async function handleInviteeCreated(userId: string, payload: InviteePayload): Promise<void> {
  const email = payload?.email;
  const name = payload?.name || email || "Someone";
  const eventName = payload?.scheduled_event?.name || "a meeting";
  const start = payload?.scheduled_event?.start_time;

  const admin = supabaseAdmin as any;
  if (email) {
    await admin.from("leads").update({ temperature: "hot" }).eq("user_id", userId).eq("email", email);
  }

  let when = "";
  if (start) {
    const d = new Date(start);
    if (!Number.isNaN(d.getTime())) when = ` for ${d.toUTCString().replace(":00 GMT", " GMT")}`;
  }

  try {
    const { notifyUser } = await import("@/lib/notifications.server");
    await notifyUser(userId, {
      type: "reply",
      title: "📅 Meeting booked",
      body: `${name} booked ${eventName}${when}.`,
      link: "/replies",
      severity: "success",
    });
  } catch (e) {
    console.error("[calendly] notify failed:", e instanceof Error ? e.message : e);
  }
}

export async function handleInviteeCanceled(userId: string, payload: InviteePayload): Promise<void> {
  const name = payload?.name || payload?.email || "Someone";
  const eventName = payload?.scheduled_event?.name || "a meeting";
  try {
    const { notifyUser } = await import("@/lib/notifications.server");
    await notifyUser(userId, {
      type: "reply",
      title: "Meeting canceled",
      body: `${name} canceled ${eventName}.`,
      link: "/replies",
      severity: "warning",
    });
  } catch (e) {
    console.error("[calendly] notify failed:", e instanceof Error ? e.message : e);
  }
}

/** Lightweight connectivity check used by the "Test" button. */
export async function pingCalendly(userId: string): Promise<boolean> {
  const token = await getValidAccessToken(userId);
  if (!token) return false;
  try {
    const res = await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${token}` } });
    return res.ok;
  } catch {
    return false;
  }
}
