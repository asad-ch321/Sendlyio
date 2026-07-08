import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptToken } from "@/lib/oauth-crypto.server";
import { appOrigin, decodeSlackState, slackRedirectUri } from "@/lib/slack.server";

/**
 * Slack OAuth v2 callback.
 *
 * Slack redirects the user's browser here with `?code=...&state=...`. We verify
 * the signed `state` (which carries the userId), exchange the code for an
 * Incoming Webhook, store it encrypted, then bounce back to Settings →
 * Connections with a status flag.
 */
export const Route = createFileRoute("/api/integrations/slack/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const settingsUrl = `${appOrigin()}/settings?tab=connections`;
        const back = (status: string) =>
          new Response(null, { status: 302, headers: { Location: `${settingsUrl}&slack=${status}` } });

        const url = new URL(request.url);

        if (url.searchParams.get("error")) return back("denied");

        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state) return back("error");

        const userId = decodeSlackState(state);
        if (!userId) return back("error");

        const clientId = process.env.SLACK_CLIENT_ID;
        const clientSecret = process.env.SLACK_CLIENT_SECRET;
        if (!clientId || !clientSecret) {
          console.error("[slack-oauth] SLACK_CLIENT_ID/SECRET not configured");
          return back("error");
        }

        try {
          const res = await fetch("https://slack.com/api/oauth.v2.access", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: clientId,
              client_secret: clientSecret,
              code,
              redirect_uri: slackRedirectUri(),
            }).toString(),
          });
          const json: any = await res.json();

          if (!json?.ok || !json?.incoming_webhook?.url) {
            console.error("[slack-oauth] token exchange failed:", json?.error);
            return back("error");
          }

          const admin = supabaseAdmin as any;
          const { error } = await admin.from("slack_connections").upsert(
            {
              user_id: userId,
              team_id: json.team?.id ?? null,
              team_name: json.team?.name ?? null,
              channel_id: json.incoming_webhook?.channel_id ?? null,
              channel_name: json.incoming_webhook?.channel ?? null,
              authed_user_id: json.authed_user?.id ?? null,
              scope: json.scope ?? null,
              webhook_url_encrypted: encryptToken(json.incoming_webhook.url),
              enabled: true,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );
          if (error) {
            console.error("[slack-oauth] upsert failed:", error.message);
            return back("error");
          }

          return back("connected");
        } catch (e) {
          console.error("[slack-oauth] callback error:", e instanceof Error ? e.message : e);
          return back("error");
        }
      },
    },
  },
});
