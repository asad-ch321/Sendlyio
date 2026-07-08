import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildAuthorizeUrl,
  encodeState,
  getValidAccessToken,
  deleteWebhookSubscription,
  pingCalendly,
} from "@/lib/calendly.server";

/** Begin the Calendly OAuth flow — returns the authorize URL to redirect to. */
export const startCalendlyOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return { url: buildAuthorizeUrl(encodeState(context.userId)) };
  });

/** Current Calendly connection status for the signed-in user. */
export const getCalendlyConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any)
      .from("calendly_connections")
      .select("enabled, webhook_uri, created_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!data) return { connected: false as const };
    return {
      connected: true as const,
      enabled: (data.enabled ?? true) as boolean,
      // Whether the booking webhook registered successfully.
      webhook_active: Boolean(data.webhook_uri),
    };
  });

/** Disconnect Calendly: remove the webhook subscription, then the row. */
export const disconnectCalendly = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = supabaseAdmin as any;
    const { data } = await admin
      .from("calendly_connections")
      .select("webhook_uri")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (data?.webhook_uri) {
      const token = await getValidAccessToken(context.userId);
      if (token) await deleteWebhookSubscription(token, data.webhook_uri);
    }

    const { error } = await (context.supabase as any)
      .from("calendly_connections")
      .delete()
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Toggle booking sync on/off. */
export const updateCalendlyPrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any)
      .from("calendly_connections")
      .update({ enabled: data.enabled })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Verify the connection with a lightweight authenticated call. */
export const testCalendly = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ok = await pingCalendly(context.userId);
    if (!ok) throw new Error("Couldn't reach Calendly. Try reconnecting.");
    return { ok: true };
  });
