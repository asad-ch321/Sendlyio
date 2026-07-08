import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptToken } from "@/lib/oauth-crypto.server";
import {
  appOrigin,
  calendlyWebhookUrl,
  createWebhookSubscription,
  decodeState,
  exchangeCode,
  newSigningKey,
} from "@/lib/calendly.server";

/**
 * Calendly OAuth callback. Exchanges the code, resolves the user + organization
 * URIs, registers a user-scoped booking webhook, and stores the connection.
 */
export const Route = createFileRoute("/api/integrations/calendly/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const settingsUrl = `${appOrigin()}/settings?tab=connections`;
        const back = (status: string) =>
          new Response(null, { status: 302, headers: { Location: `${settingsUrl}&calendly=${status}` } });

        const url = new URL(request.url);
        if (url.searchParams.get("error")) return back("denied");

        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state) return back("error");

        const userId = decodeState(state);
        if (!userId) return back("error");

        try {
          const tokens = await exchangeCode(code);
          if (!tokens?.access_token || !tokens?.refresh_token) return back("error");

          // owner (user URI) + organization come in the token payload; fall back
          // to /users/me if a given response omits them.
          let ownerUri = tokens.owner ?? null;
          let orgUri = tokens.organization ?? null;
          if (!ownerUri || !orgUri) {
            const me = await fetch("https://api.calendly.com/users/me", {
              headers: { Authorization: `Bearer ${tokens.access_token}` },
            });
            if (me.ok) {
              const j: any = await me.json();
              ownerUri = ownerUri ?? j?.resource?.uri ?? null;
              orgUri = orgUri ?? j?.resource?.current_organization ?? null;
            }
          }

          // Register the booking webhook (best-effort — connection still saves
          // even if this fails, and the UI flags it).
          const signingKey = newSigningKey();
          let webhookUri: string | null = null;
          if (ownerUri && orgUri) {
            webhookUri = await createWebhookSubscription(tokens.access_token, {
              url: calendlyWebhookUrl(userId),
              organization: orgUri,
              user: ownerUri,
              signingKey,
            });
          }

          const admin = supabaseAdmin as any;
          const { error } = await admin.from("calendly_connections").upsert(
            {
              user_id: userId,
              owner_uri: ownerUri,
              organization_uri: orgUri,
              webhook_uri: webhookUri,
              signing_key_encrypted: encryptToken(signingKey),
              access_token_encrypted: encryptToken(tokens.access_token),
              refresh_token_encrypted: encryptToken(tokens.refresh_token),
              expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
              enabled: true,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );
          if (error) {
            console.error("[calendly-oauth] upsert failed:", error.message);
            return back("error");
          }

          return back(webhookUri ? "connected" : "connected_no_webhook");
        } catch (e) {
          console.error("[calendly-oauth] callback error:", e instanceof Error ? e.message : e);
          return back("error");
        }
      },
    },
  },
});
