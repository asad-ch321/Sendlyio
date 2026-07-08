import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decryptToken } from "@/lib/oauth-crypto.server";
import {
  appWebhookSigningKey,
  handleInviteeCanceled,
  handleInviteeCreated,
  userIdFromWebhookToken,
  verifyWebhookSignature,
} from "@/lib/calendly.server";

/**
 * Calendly webhook receiver. The `token` query param (set when the subscription
 * was created) identifies the connection; the signature is verified against that
 * connection's stored signing key before we act on the event.
 */
export const Route = createFileRoute("/api/integrations/calendly/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get("token");
        const userId = token ? userIdFromWebhookToken(token) : null;
        if (!userId) return new Response("bad token", { status: 400 });

        const raw = await request.text();

        const admin = supabaseAdmin as any;
        const { data: conn } = await admin
          .from("calendly_connections")
          .select("signing_key_encrypted, enabled")
          .eq("user_id", userId)
          .maybeSingle();
        if (!conn) return new Response("no connection", { status: 404 });

        // Verify authenticity before trusting the payload. Calendly may sign with
        // the per-subscription key we set, or the app-level signing key — accept
        // either.
        const perConnKey = conn.signing_key_encrypted ? decryptToken(conn.signing_key_encrypted) : "";
        const appKey = appWebhookSigningKey();
        const sig = request.headers.get("calendly-webhook-signature");
        const ok =
          (perConnKey && verifyWebhookSignature(perConnKey, sig, raw)) ||
          (appKey && verifyWebhookSignature(appKey, sig, raw));
        if (!ok) {
          return new Response("bad signature", { status: 401 });
        }

        // Ack immediately if the user paused booking sync.
        if (conn.enabled === false) return new Response("ok (disabled)", { status: 200 });

        let evt: any;
        try {
          evt = JSON.parse(raw);
        } catch {
          return new Response("bad json", { status: 400 });
        }

        try {
          if (evt?.event === "invitee.created") {
            await handleInviteeCreated(userId, evt.payload ?? {});
          } else if (evt?.event === "invitee.canceled") {
            await handleInviteeCanceled(userId, evt.payload ?? {});
          }
        } catch (e) {
          console.error("[calendly-webhook] processing failed:", e instanceof Error ? e.message : e);
          return new Response("processing error", { status: 500 });
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
