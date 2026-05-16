import { createServerFn } from "@tanstack/react-start";
import { setCookie, getRequestHost, getRequestProtocol } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { signState } from "@/lib/oauth-crypto.server";

const SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
];

export const startGoogleOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    if (!clientId) throw new Error("Google OAuth not configured");

    const host = getRequestHost({ xForwardedHost: true });
    const proto = host.includes("localhost")
      ? "http"
      : getRequestProtocol({ xForwardedProto: true }) || "https";
    const redirectUri = `${proto}://${host}/api/oauth/google/callback`;

    const state = signState(context.userId);
    setCookie("g_oauth_state", state, {
      httpOnly: true,
      secure: proto === "https",
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      state,
    });

    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` };
  });
