// Lightweight RFC2822 builder + provider dispatch for warmup mail.
// No tracking pixel, no unsubscribe footer (would tank deliverability).
import nodemailer from "nodemailer";
import { decryptToken, encryptToken } from "@/lib/oauth-crypto.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { WarmupInbox } from "./peer-pool.server";

const WARMUP_HEADER = "X-Warmup-Token";

function base64Url(s: string): string {
  return Buffer.from(s, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function buildRfc(args: {
  fromEmail: string;
  fromName: string | null;
  toEmail: string;
  subject: string;
  body: string;
  token: string;
}): string {
  const fromHeader = args.fromName
    ? `"${args.fromName.replace(/"/g, '\\"')}" <${args.fromEmail}>`
    : args.fromEmail;
  const headers = [
    `From: ${fromHeader}`,
    `To: ${args.toEmail}`,
    `Subject: ${args.subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: 7bit`,
    `${WARMUP_HEADER}: ${args.token}`,
  ];
  return headers.join("\r\n") + "\r\n\r\n" + args.body + "\r\n";
}

async function refreshGmailToken(inbox: WarmupInbox): Promise<string> {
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

async function getGmailToken(inbox: WarmupInbox): Promise<string> {
  const expiresSoon =
    !inbox.oauth_expires_at ||
    new Date(inbox.oauth_expires_at).getTime() - 60_000 < Date.now();
  if (!expiresSoon && inbox.oauth_access_token_encrypted) {
    return decryptToken(inbox.oauth_access_token_encrypted);
  }
  return refreshGmailToken(inbox);
}

async function sendGmail(
  inbox: WarmupInbox,
  raw: string,
): Promise<{ messageId: string }> {
  const token = await getGmailToken(inbox);
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: base64Url(raw) }),
    },
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gmail warmup send failed: ${res.status} ${t.slice(0, 200)}`);
  }
  const json = (await res.json()) as { id: string };
  return { messageId: json.id };
}

async function sendSmtp(
  inbox: WarmupInbox,
  args: {
    toEmail: string;
    subject: string;
    body: string;
    token: string;
  },
): Promise<{ messageId: string }> {
  if (
    !inbox.smtp_host ||
    !inbox.smtp_port ||
    !inbox.smtp_user ||
    !inbox.smtp_password_encrypted
  ) {
    throw new Error("Inbox missing SMTP credentials");
  }
  const transporter = nodemailer.createTransport({
    host: inbox.smtp_host,
    port: inbox.smtp_port,
    secure: inbox.smtp_secure ?? true,
    auth: {
      user: inbox.smtp_user,
      pass: decryptToken(inbox.smtp_password_encrypted),
    },
  });
  const info = await transporter.sendMail({
    from: inbox.display_name
      ? `"${inbox.display_name.replace(/"/g, '\\"')}" <${inbox.email}>`
      : inbox.email,
    to: args.toEmail,
    subject: args.subject,
    text: args.body,
    headers: { [WARMUP_HEADER]: args.token },
  });
  const messageId = (info.messageId ?? "").replace(/^<|>$/g, "") || `${Date.now()}@smtp`;
  return { messageId };
}

export async function sendWarmupEmail(args: {
  sender: WarmupInbox;
  recipient: WarmupInbox;
  subject: string;
  body: string;
  token: string;
}): Promise<{ messageId: string }> {
  const { sender, recipient, subject, body, token } = args;
  if (sender.provider === "gmail") {
    const raw = buildRfc({
      fromEmail: sender.email,
      fromName: sender.display_name,
      toEmail: recipient.email,
      subject,
      body,
      token,
    });
    return sendGmail(sender, raw);
  }
  return sendSmtp(sender, {
    toEmail: recipient.email,
    subject,
    body,
    token,
  });
}
