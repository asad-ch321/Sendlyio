// IMAP reader for SMTP-provider inboxes. Fetches new INBOX messages since last UID watermark.
import { ImapFlow } from "imapflow";
import { decryptToken } from "@/lib/oauth-crypto.server";

type ImapInboxRow = {
  id: string;
  email: string;
  imap_host: string | null;
  imap_port: number | null;
  imap_user: string | null;
  imap_secure: boolean | null;
  imap_password_encrypted: string | null;
  last_history_id: string | null;
};

export type IncomingImapMessage = {
  id: string; // Message-ID header (or fallback to uidvalidity:uid)
  threadId: string; // Message-ID we are replying to, or our own id
  fromEmail: string;
  fromName: string | null;
  subject: string | null;
  snippet: string;
  inReplyTo: string | null;
  internalDate: string; // ms epoch as string
};

function parseAddress(addr: any): { email: string; name: string | null } | null {
  if (!addr) return null;
  const email = `${addr.mailbox ?? ""}@${addr.host ?? ""}`.toLowerCase();
  if (!addr.mailbox || !addr.host) return null;
  return { email, name: addr.name || null };
}

// Watermark format: "uidvalidity:uid"
function parseWatermark(s: string | null): { uidValidity: string; uid: number } | null {
  if (!s) return null;
  const [v, u] = s.split(":");
  if (!v || !u) return null;
  const uid = Number(u);
  if (!Number.isFinite(uid)) return null;
  return { uidValidity: v, uid };
}

function makeWatermark(uidValidity: bigint | string | number, uid: number): string {
  return `${uidValidity}:${uid}`;
}

export async function fetchNewImapMessages(
  inbox: ImapInboxRow,
): Promise<{ messages: IncomingImapMessage[]; newHistoryId: string | null }> {
  if (!inbox.imap_host || !inbox.imap_user || !inbox.imap_password_encrypted) {
    return { messages: [], newHistoryId: null };
  }
  const password = decryptToken(inbox.imap_password_encrypted);

  const client = new ImapFlow({
    host: inbox.imap_host,
    port: inbox.imap_port ?? 993,
    secure: inbox.imap_secure ?? true,
    auth: { user: inbox.imap_user, pass: password },
    logger: false,
  });

  const messages: IncomingImapMessage[] = [];
  let newWatermark: string | null = null;

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const mailbox = client.mailbox as any;
      const uidValidity = String(mailbox?.uidValidity ?? "0");
      const uidNext = Number(mailbox?.uidNext ?? 1);

      const prev = parseWatermark(inbox.last_history_id);

      // First run, or UIDVALIDITY changed → just record watermark, don't backfill.
      if (!prev || prev.uidValidity !== uidValidity) {
        newWatermark = makeWatermark(uidValidity, Math.max(uidNext - 1, 0));
        return { messages: [], newHistoryId: newWatermark };
      }

      const fromUid = prev.uid + 1;
      if (fromUid >= uidNext) {
        return { messages: [], newHistoryId: inbox.last_history_id };
      }

      let maxSeenUid = prev.uid;
      const range = `${fromUid}:*`;

      for await (const msg of client.fetch(
        range,
        { uid: true, envelope: true, internalDate: true, bodyStructure: false, flags: true },
        { uid: true },
      )) {
        if (typeof msg.uid === "number" && msg.uid > maxSeenUid) maxSeenUid = msg.uid;

        const env = msg.envelope;
        if (!env) continue;
        const fromArr = env.from ?? [];
        const from = parseAddress(fromArr[0]);
        if (!from) continue;

        // Skip messages we sent ourselves.
        if (from.email === inbox.email.toLowerCase()) continue;

        // Try to get a short snippet (best-effort, small fetch).
        let snippet = "";
        try {
          const part = await client.download(`${msg.uid}`, "TEXT", { uid: true, maxBytes: 2048 });
          if (part?.content) {
            const chunks: Buffer[] = [];
            for await (const c of part.content as any) chunks.push(c as Buffer);
            snippet = Buffer.concat(chunks).toString("utf8").replace(/\s+/g, " ").trim().slice(0, 280);
          }
        } catch {
          // ignore snippet errors
        }

        // Strip angle brackets so ids match how sent emails store message_id/thread_id.
        const bare = (id: string | null | undefined) => (id ?? "").trim().replace(/^<|>$/g, "") || null;
        const messageId = bare(env.messageId) || `imap-${uidValidity}-${msg.uid}`;
        const inReplyTo = bare(env.inReplyTo);
        messages.push({
          id: messageId,
          threadId: inReplyTo || messageId,
          fromEmail: from.email,
          fromName: from.name,
          subject: env.subject ?? null,
          snippet,
          inReplyTo,
          internalDate: String((msg.internalDate ?? env.date ?? new Date()).valueOf()),
        });
      }

      newWatermark = makeWatermark(uidValidity, maxSeenUid);
    } finally {
      lock.release();
    }
  } finally {
    try {
      await client.logout();
    } catch {
      // ignore
    }
  }

  return { messages, newHistoryId: newWatermark };
}
