import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptToken } from "@/lib/oauth-crypto.server";
import { appOrigin, decodeState, exchangeCode, getPortalId } from "@/lib/hubspot.server";

/**
 * HubSpot OAuth 2.0 callback.
 *
 * HubSpot redirects here with `?code=...&state=...`. We verify the signed state
 * (carries the userId), exchange the code for access + refresh tokens, look up
 * the portal id, store everything encrypted, then bounce back to Settings →
 * Connections.
 */
export const Route = createFileRoute("/api/integrations/hubspot/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const settingsUrl = `${appOrigin()}/settings?tab=connections`;
        const back = (status: string) =>
          new Response(null, { status: 302, headers: { Location: `${settingsUrl}&hubspot=${status}` } });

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

          const portalId = await getPortalId(tokens.access_token);

          const admin = supabaseAdmin as any;
          const { error } = await admin.from("hubspot_connections").upsert(
            {
              user_id: userId,
              portal_id: portalId,
              access_token_encrypted: encryptToken(tokens.access_token),
              refresh_token_encrypted: encryptToken(tokens.refresh_token),
              expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
              enabled: true,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );
          if (error) {
            console.error("[hubspot-oauth] upsert failed:", error.message);
            return back("error");
          }

          return back("connected");
        } catch (e) {
          console.error("[hubspot-oauth] callback error:", e instanceof Error ? e.message : e);
          return back("error");
        }
      },
    },
  },
});
