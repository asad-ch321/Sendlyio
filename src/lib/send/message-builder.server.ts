// RFC 2822 message builder with tracking pixel + unsubscribe footer.

export type BuildArgs = {
  fromEmail: string;
  fromName?: string | null;
  toEmail: string;
  toName?: string | null;
  subject: string;
  body: string; // plain text or HTML
  trackingToken: string;
  unsubscribeToken: string;
  appUrl: string;
  inReplyTo?: string | null;
  references?: string | null;
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatAddress(email: string, name?: string | null): string {
  if (!name) return email;
  // Quote display name
  return `"${name.replace(/"/g, '\\"')}" <${email}>`;
}

export function buildHtmlBody(args: BuildArgs): string {
  const trackPx = `${args.appUrl}/api/public/track/open?t=${encodeURIComponent(args.trackingToken)}`;
  const unsubUrl = `${args.appUrl}/api/public/unsubscribe?t=${encodeURIComponent(args.unsubscribeToken)}`;
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(args.body);
  const bodyHtml = looksLikeHtml
    ? args.body
    : escapeHtml(args.body).replace(/\n/g, "<br/>");
  return `<!doctype html><html><body>
${bodyHtml}
<br/><br/>
<div style="font-size:11px;color:#888;margin-top:24px;border-top:1px solid #eee;padding-top:8px">
  <a href="${unsubUrl}" style="color:#888">Unsubscribe</a>
</div>
<img src="${trackPx}" width="1" height="1" alt="" style="display:none" />
</body></html>`;
}

function plainBody(args: BuildArgs): string {
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(args.body);
  const text = looksLikeHtml ? args.body.replace(/<[^>]+>/g, "") : args.body;
  const unsubUrl = `${args.appUrl}/api/public/unsubscribe?t=${encodeURIComponent(args.unsubscribeToken)}`;
  return `${text}\n\n---\nUnsubscribe: ${unsubUrl}\n`;
}

// Build raw RFC 2822 multipart message for Gmail API.
export function buildRfc2822(args: BuildArgs): string {
  const boundary = `=_lov_${Math.random().toString(36).slice(2)}`;
  const headers = [
    `From: ${formatAddress(args.fromEmail, args.fromName)}`,
    `To: ${formatAddress(args.toEmail, args.toName)}`,
    `Subject: ${args.subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    `List-Unsubscribe: <${args.appUrl}/api/public/unsubscribe?t=${encodeURIComponent(args.unsubscribeToken)}>`,
    `List-Unsubscribe-Post: List-Unsubscribe=One-Click`,
  ];
  if (args.inReplyTo) headers.push(`In-Reply-To: ${args.inReplyTo}`);
  if (args.references) headers.push(`References: ${args.references}`);

  const text = plainBody(args);
  const html = buildHtmlBody(args);
  const body = [
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: 7bit`,
    ``,
    text,
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: 7bit`,
    ``,
    html,
    `--${boundary}--`,
    ``,
  ].join("\r\n");

  return headers.join("\r\n") + "\r\n\r\n" + body;
}

export function base64Url(s: string): string {
  return Buffer.from(s, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
