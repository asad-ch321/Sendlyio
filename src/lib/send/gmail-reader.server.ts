// Gmail reader: incremental history fetch + message inspection.
import { decryptToken, encryptToken } from "@/lib/oauth-crypto.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type InboxRow = {
  id: string;
  email: string;
  oauth_access_token_encrypted: string | null;
  oauth_refresh_token_encrypted: string | null;
  oauth_expires_at: string | null;
};

async function refreshAccessToken(inbox: InboxRow): Promise<string> {
  if (!inbox.oauth_refresh_token_encrypted) throw new Error("No refresh token");
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google OAuth not configured");

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: decryptToken(inbox.oauth_refresh_token_encrypted),
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!res.ok) throw new Error(`Token refresh failed: ${res.status}`);
  const tokens = (await res.json()) as { access_token: string; expires_in: number };
  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
  await supabaseAdmin
    .from("inboxes")
    .update({
      oauth_access_token_encrypted: encryptToken(tokens.access_token),
      oauth_expires_at: expiresAt,
    })
    .eq("id", inbox.id);
  return tokens.access_token;
}

async function getAccessToken(inbox: InboxRow): Promise<string> {
  const expiresSoon =
    !inbox.oauth_expires_at ||
    new Date(inbox.oauth_expires_at).getTime() - 60_000 < Date.now();
  if (!expiresSoon && inbox.oauth_access_token_encrypted) {
    return decryptToken(inbox.oauth_access_token_encrypted);
  }
  return refreshAccessToken(inbox);
}

async function gfetch(token: string, url: string): Promise<any> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gmail ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

export type IncomingMessage = {
  id: string;
  threadId: string;
  fromEmail: string;
  fromName: string | null;
  subject: string | null;
  snippet: string;
  inReplyTo: string | null;
  internalDate: string;
};

function parseFrom(value: string): { email: string; name: string | null } {
  const m = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: (m[1] || null)?.trim() || null, email: m[2].trim().toLowerCase() };
  return { email: value.trim().toLowerCase(), name: null };
}

function headerValue(headers: Array<{ name: string; value: string }>, key: string): string | null {
  const h = headers.find((x) => x.name.toLowerCase() === key.toLowerCase());
  return h?.value ?? null;
}

// Fetch new inbound messages since last_history_id (or initialize watermark).
export async function fetchNewMessages(
  inbox: InboxRow,
): Promise<{ messages: IncomingMessage[]; newHistoryId: string | null }> {
  const token = await getAccessToken(inbox);

  // Get current profile historyId — used to initialize watermark on first run.
  const profile = await gfetch(token, "https://gmail.googleapis.com/gmail/v1/users/me/profile");
  const currentHistoryId: string = profile.historyId;

  const { data: inboxRow } = await supabaseAdmin
    .from("inboxes")
    .select("last_history_id")
    .eq("id", inbox.id)
    .maybeSingle();
  const startHistoryId = inboxRow?.last_history_id;

  if (!startHistoryId) {
    // First run — just record the watermark, don't scan history.
    return { messages: [], newHistoryId: currentHistoryId };
  }

  // Pull history (paginated).
  const messageIds: string[] = [];
  let pageToken: string | undefined;
  let pages = 0;
  do {
    const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/history");
    url.searchParams.set("startHistoryId", startHistoryId);
    url.searchParams.set("historyTypes", "messageAdded");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    let history: any;
    try {
      history = await gfetch(token, url.toString());
    } catch (e: any) {
      // 404 = history expired (>7 days). Reset watermark and skip.
      if (String(e?.message ?? "").includes("404")) {
        return { messages: [], newHistoryId: currentHistoryId };
      }
      throw e;
    }

    for (const h of history.history ?? []) {
      for (const m of h.messagesAdded ?? []) {
        if (m.message?.id) messageIds.push(m.message.id);
      }
    }
    pageToken = history.nextPageToken;
    pages++;
  } while (pageToken && pages < 10);

  // Fetch each message metadata.
  const messages: IncomingMessage[] = [];
  const uniqueIds = [...new Set(messageIds)];
  for (const id of uniqueIds) {
    try {
      const msg = await gfetch(
        token,
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=In-Reply-To`,
      );
      const headers = msg.payload?.headers ?? [];
      const fromHeader = headerValue(headers, "From");
      if (!fromHeader) continue;
      const from = parseFrom(fromHeader);
      // Skip messages we sent ourselves
      if (from.email === inbox.email.toLowerCase()) continue;
      // Skip messages not in INBOX (sent items would appear too)
      if (Array.isArray(msg.labelIds) && !msg.labelIds.includes("INBOX")) continue;
      messages.push({
        id: msg.id,
        threadId: msg.threadId,
        fromEmail: from.email,
        fromName: from.name,
        subject: headerValue(headers, "Subject"),
        snippet: msg.snippet ?? "",
        inReplyTo: headerValue(headers, "In-Reply-To"),
        internalDate: msg.internalDate ?? `${Date.now()}`,
      });
    } catch (e) {
      console.error(`fetchNewMessages: failed to fetch ${id}`, e);
    }
  }

  return { messages, newHistoryId: currentHistoryId };
}
