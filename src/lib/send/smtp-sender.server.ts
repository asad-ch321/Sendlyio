import nodemailer from "nodemailer";
import { decryptToken } from "@/lib/oauth-crypto.server";
import { type BuildArgs } from "./message-builder.server";

type SmtpInbox = {
  id: string;
  email: string;
  display_name: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_user: string | null;
  smtp_password_encrypted: string | null;
  smtp_secure: boolean | null;
};

export async function sendViaSmtp(
  inbox: SmtpInbox,
  args: Omit<BuildArgs, "fromEmail" | "fromName">,
): Promise<{ messageId: string; threadId: string }> {
  if (!inbox.smtp_host || !inbox.smtp_port || !inbox.smtp_user || !inbox.smtp_password_encrypted) {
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

  const unsubUrl = `${args.appUrl}/api/public/unsubscribe?t=${encodeURIComponent(args.unsubscribeToken)}`;
  // Deliverability: send a PLAIN-TEXT email that looks like a personal 1:1 message
  // (no HTML, no tracking pixel, no loud footer) so it lands in Primary, not Promotions.
  // Compliance/opt-out is carried by the List-Unsubscribe header + one quiet line.
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(args.body);
  const text = looksLikeHtml ? args.body.replace(/<[^>]+>/g, "") : args.body;

  const info = await transporter.sendMail({
    from: inbox.display_name
      ? `"${inbox.display_name.replace(/"/g, '\\"')}" <${inbox.email}>`
      : inbox.email,
    to: args.toName ? `"${args.toName}" <${args.toEmail}>` : args.toEmail,
    subject: args.subject,
    text: `${text}\n\nNot interested? Unsubscribe: ${unsubUrl}`,
    // No `html` field on purpose — plain-text only for inbox placement.
    headers: {
      "List-Unsubscribe": `<${unsubUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      ...(args.inReplyTo ? { "In-Reply-To": args.inReplyTo } : {}),
      ...(args.references ? { References: args.references } : {}),
    },
  });

  const messageId = (info.messageId ?? "").replace(/^<|>$/g, "") || `${Date.now()}@smtp`;
  return { messageId, threadId: messageId };
}
