import { createFileRoute } from "@tanstack/react-router";
import { getCookie, deleteCookie } from "@tanstack/react-start/server";
import { verifyState } from "@/lib/oauth-crypto.server";
import { encryptToken } from "@/lib/oauth-crypto.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getGoogleOAuthRedirectUri } from "@/lib/oauth-origin.server";

function redirect(to: string) {
  return new Response(null, { status: 302, headers: { Location: to } });
}

function redirectToInbox(returnOrigin: string | undefined, params: string) {
  return redirect(`${returnOrigin ?? ""}/inboxes?${params}`);
}

export const Route = createFileRoute("/api/oauth/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const error = url.searchParams.get("error");

        if (error) return redirect(`/inboxes?oauth_error=${encodeURIComponent(error)}`);
        if (!code || !state) return redirect("/inboxes?oauth_error=missing_params");

        const cookieState = getCookie("g_oauth_state");
        if (cookieState && cookieState !== state) {
          return redirect("/inboxes?oauth_error=state_mismatch");
        }
        if (cookieState) deleteCookie("g_oauth_state", { path: "/" });

        const verified = verifyState(state);
        if (!verified) return redirect("/inboxes?oauth_error=invalid_state");

        const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
        if (!clientId || !clientSecret) return redirectToInbox(verified.returnOrigin, "oauth_error=not_configured");

        const redirectUri = getGoogleOAuthRedirectUri();

        // Exchange code for tokens
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        if (!tokenRes.ok) {
          const t = await tokenRes.text();
          console.error("Google token exchange failed:", t);
          return redirectToInbox(verified.returnOrigin, "oauth_error=token_exchange");
        }
        const tokens = (await tokenRes.json()) as {
          access_token: string;
          refresh_token?: string;
          expires_in: number;
          scope: string;
        };

        // Fetch userinfo
        const uiRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        if (!uiRes.ok) return redirectToInbox(verified.returnOrigin, "oauth_error=userinfo");
        const userinfo = (await uiRes.json()) as { email: string; name?: string };

        const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

        // Upsert inbox
        const { error: dbErr } = await supabaseAdmin
          .from("inboxes")
          .upsert(
            {
              user_id: verified.userId,
              provider: "gmail",
              email: userinfo.email,
              display_name: userinfo.name ?? null,
              oauth_access_token_encrypted: encryptToken(tokens.access_token),
              oauth_refresh_token_encrypted: tokens.refresh_token
                ? encryptToken(tokens.refresh_token)
                : null,
              oauth_expires_at: expiresAt,
              status: "active",
              daily_limit: 500,
            },
            { onConflict: "user_id,email" } as any
          );

        if (dbErr) {
          // fall back to insert if no unique constraint exists
          const { error: insErr } = await supabaseAdmin.from("inboxes").insert({
            user_id: verified.userId,
            provider: "gmail",
            email: userinfo.email,
            display_name: userinfo.name ?? null,
            oauth_access_token_encrypted: encryptToken(tokens.access_token),
            oauth_refresh_token_encrypted: tokens.refresh_token
              ? encryptToken(tokens.refresh_token)
              : null,
            oauth_expires_at: expiresAt,
            status: "active",
            daily_limit: 500,
          });
          if (insErr) {
            console.error("Failed to save inbox:", insErr);
            return redirectToInbox(verified.returnOrigin, "oauth_error=db_save");
          }
        }

        return redirectToInbox(verified.returnOrigin, "connected=gmail");
      },
    },
  },
});
