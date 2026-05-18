// Scans inbox + spam folders for messages carrying X-Warmup-Token.
// - Marks warmup_messages.detected_at + landed + rescued_from_spam
// - Moves spam-bound warmup mail back to inbox (Gmail labels / IMAP move)
// - Marks as read + adds star
import { ImapFlow } from "imapflow";
import { decryptToken, encryptToken } from "@/lib/oauth-crypto.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { WarmupInbox } from "./peer-pool.server";

const LOOKBACK_HOURS = 24;

// -------- Gmail --------

async function refreshGmailToken(inbox: WarmupInbox): Promise<string> {
  if (!inbox.oauth_refresh_token_encrypted) throw new Error("No refresh token");
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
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
  await supabaseAdmin
    .from("inboxes")
    .update({
      oauth_access_token_encrypted: encryptToken(tokens.access_token),
      oauth_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
    })
    .eq("id", inbox.id);
  return tokens.access_token;
}

async function getGmailToken(inbox: WarmupInbox): Promise<string> {
  const expiresSoon =
    !inbox.oauth_expires_at ||
    new Date(inbox.oauth_expires_at).getTime() - 60_000 < Date.now();
  if (!expiresSoon && inbox.oauth_access_token_encrypted) {
    return decryptToken(inbox.oauth_access_token_encrypted);
  }
  return refreshGmailToken(inbox);
}

async function gfetch(token: string, url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gmail ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

async function scanGmail(inbox: WarmupInbox): Promise<
  Array<{ token: string; landed: "inbox" | "spam"; messageId: string; rescued: boolean }>
> {
  const token = await getGmailToken(inbox);
  const afterSec = Math.floor((Date.now() - LOOKBACK_HOURS * 3600 * 1000) / 1000);
  const query = `(in:inbox OR in:spam) after:${afterSec}`;
  const list = await gfetch(
    token,
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=100`,
  );
  const out: Array<{ token: string; landed: "inbox" | "spam"; messageId: string; rescued: boolean }> = [];
  for (const m of list.messages ?? []) {
    try {
      const msg = await gfetch(
        token,
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=X-Warmup-Token`,
      );
      const headers = msg.payload?.headers ?? [];
      const wm = headers.find((h: any) => h.name?.toLowerCase() === "x-warmup-token");
      if (!wm?.value) continue;
      const labels: string[] = msg.labelIds ?? [];
      const inSpam = labels.includes("SPAM");
      const inInbox = labels.includes("INBOX");
      if (!inSpam && !inInbox) continue;
      let rescued = false;
      if (inSpam) {
        // Move to inbox, mark read, star
        await gfetch(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}/modify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            addLabelIds: ["INBOX", "STARRED"],
            removeLabelIds: ["SPAM", "UNREAD"],
          }),
        });
        rescued = true;
      } else if (labels.includes("UNREAD")) {
        await gfetch(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}/modify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ addLabelIds: ["STARRED"], removeLabelIds: ["UNREAD"] }),
        });
      }
      out.push({
        token: wm.value,
        landed: inSpam ? "spam" : "inbox",
        messageId: m.id,
        rescued,
      });
    } catch (e) {
      console.error("warmup gmail scan err", e);
    }
  }
  return out;
}

// -------- IMAP --------

async function scanImapFolder(
  client: ImapFlow,
  folder: string,
  landed: "inbox" | "spam",
  rescueMoveTo: string | null,
): Promise<
  Array<{ token: string; landed: "inbox" | "spam"; messageId: string; rescued: boolean }>
> {
  const out: Array<{ token: string; landed: "inbox" | "spam"; messageId: string; rescued: boolean }> = [];
  let lock;
  try {
    lock = await client.getMailboxLock(folder);
  } catch {
    return out;
  }
  try {
    const since = new Date(Date.now() - LOOKBACK_HOURS * 3600 * 1000);
    const uids = await client.search({ since });
    if (!uids || uids.length === 0) return out;
    const toMove: number[] = [];
    for await (const msg of client.fetch(
      uids,
      { uid: true, headers: ["x-warmup-token", "message-id"] },
      { uid: true },
    )) {
      const headerBuf = (msg as any).headers as Buffer | undefined;
      if (!headerBuf) continue;
      const text = headerBuf.toString("utf8").toLowerCase();
      const tokMatch = text.match(/x-warmup-token:\s*(\S+)/i);
      if (!tokMatch) continue;
      const token = tokMatch[1].trim();
      const midMatch = text.match(/message-id:\s*<?([^>\s]+)>?/i);
      const messageId = midMatch ? midMatch[1] : `imap-${msg.uid}`;
      // Mark as read + flagged
      try {
        await client.messageFlagsAdd(`${msg.uid}`, ["\\Seen", "\\Flagged"], { uid: true });
      } catch {
        // ignore
      }
      let rescued = false;
      if (landed === "spam" && rescueMoveTo) {
        toMove.push(msg.uid as number);
        rescued = true;
      }
      out.push({ token, landed, messageId, rescued });
    }
    if (toMove.length > 0 && rescueMoveTo) {
      try {
        await client.messageMove(toMove.join(","), rescueMoveTo, { uid: true });
      } catch (e) {
        console.error("warmup imap move err", e);
      }
    }
  } finally {
    lock.release();
  }
  return out;
}

async function scanImap(inbox: WarmupInbox): Promise<
  Array<{ token: string; landed: "inbox" | "spam"; messageId: string; rescued: boolean }>
> {
  if (!inbox.imap_host || !inbox.imap_user || !inbox.imap_password_encrypted) return [];
  const client = new ImapFlow({
    host: inbox.imap_host,
    port: inbox.imap_port ?? 993,
    secure: inbox.imap_secure ?? true,
    auth: {
      user: inbox.imap_user,
      pass: decryptToken(inbox.imap_password_encrypted),
    },
    logger: false,
  });
  await client.connect();
  try {
    const inboxResults = await scanImapFolder(client, "INBOX", "inbox", null);
    // Find a spam folder (Junk / Spam / [Gmail]/Spam are common)
    let spamFolder: string | null = null;
    try {
      const list = await client.list();
      const candidate = list.find((b: any) => {
        const f = (b.specialUse ?? "").toLowerCase();
        if (f === "\\junk") return true;
        const name = (b.path ?? "").toLowerCase();
        return name === "junk" || name === "spam" || name.includes("/spam") || name.includes("/junk");
      });
      if (candidate) spamFolder = candidate.path;
    } catch {
      // ignore
    }
    const spamResults = spamFolder
      ? await scanImapFolder(client, spamFolder, "spam", "INBOX")
      : [];
    return [...inboxResults, ...spamResults];
  } finally {
    try {
      await client.logout();
    } catch {
      // ignore
    }
  }
}

// -------- Public entry --------

export async function readAndRescueWarmupForInbox(inbox: WarmupInbox): Promise<{
  detected: number;
  rescued: number;
}> {
  let findings: Array<{ token: string; landed: "inbox" | "spam"; messageId: string; rescued: boolean }> = [];
  try {
    findings = inbox.provider === "gmail" ? await scanGmail(inbox) : await scanImap(inbox);
  } catch (e) {
    console.error(`warmup read failed for inbox ${inbox.id}`, e);
    return { detected: 0, rescued: 0 };
  }

  let detected = 0;
  let rescued = 0;

  for (const f of findings) {
    const { data: wm } = await supabaseAdmin
      .from("warmup_messages")
      .select("id, status, recipient_inbox_id")
      .eq("token", f.token)
      .eq("recipient_inbox_id", inbox.id)
      .maybeSingle();
    if (!wm) continue;
    if (wm.status !== "sent") continue; // already processed
    await supabaseAdmin
      .from("warmup_messages")
      .update({
        status: f.landed === "inbox" ? "delivered" : "spam",
        landed: f.landed,
        rescued_from_spam: f.rescued,
        detected_at: new Date().toISOString(),
        message_id: f.messageId,
      })
      .eq("id", wm.id);
    detected++;
    if (f.rescued) rescued++;
  }

  await supabaseAdmin
    .from("inboxes")
    .update({ warmup_last_sync_at: new Date().toISOString() })
    .eq("id", inbox.id);

  return { detected, rescued };
}
