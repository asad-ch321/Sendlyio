import { decryptToken, encryptToken } from "@/lib/oauth-crypto.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildRfc2822, base64Url, type BuildArgs } from "./message-builder.server";

type InboxRow = {
  id: string;
  email: string;
  display_name: string | null;
  oauth_access_token_encrypted: string | null;
  oauth_refresh_token_encrypted: string | null;
  oauth_expires_at: string | null;
};

async function refreshAccessToken(inbox: InboxRow): Promise<string> {
  if (!inbox.oauth_refresh_token_encrypted) {
    throw new Error("No refresh token on inbox");
  }
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google OAuth not configured");

  const refreshToken = decryptToken(inbox.oauth_refresh_token_encrypted);
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Token refresh failed: ${res.status} ${t.slice(0, 200)}`);
  }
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

export async function sendViaGmail(
  inbox: InboxRow,
  args: Omit<BuildArgs, "fromEmail" | "fromName">,
): Promise<{ messageId: string; threadId: string }> {
  const accessToken = await getAccessToken(inbox);
  const raw = buildRfc2822({
    ...args,
    fromEmail: inbox.email,
    fromName: inbox.display_name,
  });
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: base64Url(raw) }),
    },
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gmail send failed: ${res.status} ${t.slice(0, 300)}`);
  }
  const json = (await res.json()) as { id: string; threadId: string };
  return { messageId: json.id, threadId: json.threadId };
}
