import nodemailer from "nodemailer";
import { decryptToken } from "@/lib/oauth-crypto.server";
import { buildHtmlBody, type BuildArgs } from "./message-builder.server";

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

  const fullArgs: BuildArgs = {
    ...args,
    fromEmail: inbox.email,
    fromName: inbox.display_name,
  };

  const unsubUrl = `${args.appUrl}/api/public/unsubscribe?t=${encodeURIComponent(args.unsubscribeToken)}`;
  const html = buildHtmlBody(fullArgs);
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(args.body);
  const text = looksLikeHtml ? args.body.replace(/<[^>]+>/g, "") : args.body;

  const info = await transporter.sendMail({
    from: inbox.display_name
      ? `"${inbox.display_name.replace(/"/g, '\\"')}" <${inbox.email}>`
      : inbox.email,
    to: args.toName ? `"${args.toName}" <${args.toEmail}>` : args.toEmail,
    subject: args.subject,
    text: `${text}\n\n---\nUnsubscribe: ${unsubUrl}\n`,
    html,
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
