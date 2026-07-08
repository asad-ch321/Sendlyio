import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptToken, decryptToken } from "@/lib/oauth-crypto.server";

/**
 * HubSpot CRM integration (OAuth 2.0).
 *
 * A user connects their HubSpot account once. When a reply is classified into
 * one of their configured categories (default: "interested"), we upsert the
 * lead as a HubSpot contact, log a note with the reply, and optionally create a
 * deal. Access tokens expire (~30 min) so we store the refresh token and
 * refresh on demand.
 *
 * No per-user API cost — it's the user's own HubSpot portal.
 */

const TOKEN_URL = "https://api.hubapi.com/oauth/v1/token";
const API = "https://api.hubapi.com";
const AUTHORIZE_URL = "https://app.hubspot.com/oauth/authorize";
const STATE_TTL_MS = 10 * 60 * 1000;
// Refresh a little before actual expiry to avoid mid-request 401s.
const EXPIRY_SKEW_MS = 2 * 60 * 1000;

// Must match the requiredScopes configured on the HubSpot app exactly.
export const HUBSPOT_SCOPES = [
  "oauth",
  "crm.objects.contacts.read",
  "crm.objects.contacts.write",
  "crm.objects.deals.read",
  "crm.objects.deals.write",
].join(" ");

// HubSpot default association type ids (HUBSPOT_DEFINED).
const ASSOC_NOTE_TO_CONTACT = 202;
const ASSOC_DEAL_TO_CONTACT = 3;

export function appOrigin(): string {
  return (process.env.APP_URL ?? process.env.PUBLIC_APP_URL ?? "https://sendlyio.com").replace(
    /\/+$/,
    "",
  );
}

export function hubspotRedirectUri(): string {
  return `${appOrigin()}/api/integrations/hubspot/callback`;
}

export function buildAuthorizeUrl(state: string): string {
  const clientId = process.env.HUBSPOT_CLIENT_ID;
  if (!clientId) throw new Error("HubSpot integration is not configured on the server.");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: hubspotRedirectUri(),
    scope: HUBSPOT_SCOPES,
    state,
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

// ── OAuth state (authenticated-encrypted {userId, ts}) ──────────────────────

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

// ── Token exchange / refresh ────────────────────────────────────────────────

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number; // seconds
};

async function postToken(body: Record<string, string>): Promise<TokenResponse | null> {
  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body).toString(),
    });
    if (!res.ok) {
      console.error("[hubspot] token endpoint error:", res.status, await res.text());
      return null;
    }
    return (await res.json()) as TokenResponse;
  } catch (e) {
    console.error("[hubspot] token request failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Exchange an authorization code for tokens (used by the OAuth callback). */
export async function exchangeCode(code: string): Promise<TokenResponse | null> {
  const clientId = process.env.HUBSPOT_CLIENT_ID;
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return postToken({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: hubspotRedirectUri(),
    code,
  });
}

/** Look up the portal (hub) id for a fresh access token. */
export async function getPortalId(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch(`${API}/oauth/v1/access-tokens/${accessToken}`);
    if (!res.ok) return null;
    const json: any = await res.json();
    return json?.hub_id ? String(json.hub_id) : null;
  } catch {
    return null;
  }
}

type ConnRow = {
  user_id: string;
  access_token_encrypted: string;
  refresh_token_encrypted: string;
  expires_at: string;
  enabled: boolean;
  sync_categories: unknown;
  create_deals: boolean;
};

/**
 * Return a valid access token for the connection row, refreshing + persisting
 * if it is close to expiry. Returns null if refresh fails.
 */
async function ensureToken(row: ConnRow): Promise<string | null> {
  const expiresAt = new Date(row.expires_at).getTime();
  if (Date.now() < expiresAt - EXPIRY_SKEW_MS) {
    return decryptToken(row.access_token_encrypted);
  }

  const clientId = process.env.HUBSPOT_CLIENT_ID;
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  const refreshed = await postToken({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: decryptToken(row.refresh_token_encrypted),
  });
  if (!refreshed) return null;

  const admin = supabaseAdmin as any;
  await admin
    .from("hubspot_connections")
    .update({
      access_token_encrypted: encryptToken(refreshed.access_token),
      refresh_token_encrypted: encryptToken(refreshed.refresh_token),
      expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
    })
    .eq("user_id", row.user_id);

  return refreshed.access_token;
}

/** Get a currently-valid access token for a user, or null if not connected. */
export async function getValidAccessToken(userId: string): Promise<string | null> {
  const admin = supabaseAdmin as any;
  const { data } = await admin
    .from("hubspot_connections")
    .select("user_id, access_token_encrypted, refresh_token_encrypted, expires_at, enabled, sync_categories, create_deals")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  return ensureToken(data as ConnRow);
}

// ── CRM operations ──────────────────────────────────────────────────────────

async function hsFetch(token: string, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

async function findContactIdByEmail(token: string, email: string): Promise<string | null> {
  try {
    const res = await hsFetch(token, "/crm/v3/objects/contacts/search", {
      method: "POST",
      body: JSON.stringify({
        filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: email }] }],
        properties: ["email"],
        limit: 1,
      }),
    });
    if (!res.ok) return null;
    const json: any = await res.json();
    return json?.results?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

export type ContactProps = {
  email: string;
  firstname?: string | null;
  lastname?: string | null;
  company?: string | null;
  jobtitle?: string | null;
};

/** Create or update a contact by email. Returns the contact id, or null. */
export async function upsertContact(token: string, props: ContactProps): Promise<string | null> {
  const properties: Record<string, string> = { email: props.email };
  if (props.firstname) properties.firstname = props.firstname;
  if (props.lastname) properties.lastname = props.lastname;
  if (props.company) properties.company = props.company;
  if (props.jobtitle) properties.jobtitle = props.jobtitle;

  const existingId = await findContactIdByEmail(token, props.email);
  try {
    if (existingId) {
      const res = await hsFetch(token, `/crm/v3/objects/contacts/${existingId}`, {
        method: "PATCH",
        body: JSON.stringify({ properties }),
      });
      return res.ok ? existingId : null;
    }
    const res = await hsFetch(token, "/crm/v3/objects/contacts", {
      method: "POST",
      body: JSON.stringify({ properties }),
    });
    if (!res.ok) {
      console.error("[hubspot] create contact failed:", res.status, await res.text());
      return null;
    }
    const json: any = await res.json();
    return json?.id ?? null;
  } catch (e) {
    console.error("[hubspot] upsertContact error:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Attach a note (with the reply text) to a contact. Best-effort. */
export async function addNote(token: string, contactId: string, body: string): Promise<void> {
  try {
    await hsFetch(token, "/crm/v3/objects/notes", {
      method: "POST",
      body: JSON.stringify({
        properties: { hs_note_body: body, hs_timestamp: new Date().toISOString() },
        associations: [
          {
            to: { id: contactId },
            types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: ASSOC_NOTE_TO_CONTACT }],
          },
        ],
      }),
    });
  } catch (e) {
    console.error("[hubspot] addNote error:", e instanceof Error ? e.message : e);
  }
}

/** Create a deal in the default pipeline, associated to the contact. Best-effort. */
export async function createDeal(token: string, contactId: string, dealname: string): Promise<void> {
  try {
    await hsFetch(token, "/crm/v3/objects/deals", {
      method: "POST",
      body: JSON.stringify({
        properties: { dealname },
        associations: [
          {
            to: { id: contactId },
            types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: ASSOC_DEAL_TO_CONTACT }],
          },
        ],
      }),
    });
  } catch (e) {
    console.error("[hubspot] createDeal error:", e instanceof Error ? e.message : e);
  }
}

// ── Reply → HubSpot dispatch ────────────────────────────────────────────────

export type ReplySyncInput = {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  title?: string | null;
  category: string;
  inboundSubject?: string | null;
  inboundBody?: string | null;
};

/**
 * Push a classified reply's lead into the user's HubSpot, if connected +
 * enabled + the category is in their sync list. Best-effort — never throws.
 */
export async function syncReplyToHubspot(userId: string, input: ReplySyncInput): Promise<void> {
  if (!userId || !input.email) return;
  try {
    const admin = supabaseAdmin as any;
    const { data } = await admin
      .from("hubspot_connections")
      .select("user_id, access_token_encrypted, refresh_token_encrypted, expires_at, enabled, sync_categories, create_deals")
      .eq("user_id", userId)
      .maybeSingle();
    if (!data || data.enabled === false) return;

    const categories: string[] = Array.isArray(data.sync_categories) ? data.sync_categories : [];
    if (categories.length > 0 && !categories.includes(input.category)) return;

    const token = await ensureToken(data as ConnRow);
    if (!token) return;

    const contactId = await upsertContact(token, {
      email: input.email,
      firstname: input.firstName,
      lastname: input.lastName,
      company: input.company,
      jobtitle: input.title,
    });
    if (!contactId) return;

    const noteBody =
      `Sendlyio — ${input.category} reply` +
      (input.inboundSubject ? `\nSubject: ${input.inboundSubject}` : "") +
      (input.inboundBody ? `\n\n${input.inboundBody}` : "");
    await addNote(token, contactId, noteBody);

    if (data.create_deals && input.category === "interested") {
      const name = input.company || input.email;
      await createDeal(token, contactId, `${name} — inbound (Sendlyio)`);
    }
  } catch (e) {
    console.error("[hubspot] syncReply dispatch failed:", e instanceof Error ? e.message : e);
  }
}

/** Lightweight connectivity check used by the "Test" button. */
export async function pingHubspot(userId: string): Promise<boolean> {
  const token = await getValidAccessToken(userId);
  if (!token) return false;
  try {
    const res = await hsFetch(token, "/crm/v3/objects/contacts?limit=1", { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}
