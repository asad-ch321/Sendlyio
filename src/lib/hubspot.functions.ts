import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildAuthorizeUrl, encodeState, pingHubspot } from "@/lib/hubspot.server";

const SYNC_CATEGORIES = ["interested", "question", "not_interested"] as const;

/** Begin the HubSpot OAuth flow — returns the authorize URL to redirect to. */
export const startHubspotOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return { url: buildAuthorizeUrl(encodeState(context.userId)) };
  });

/** Current HubSpot connection status + prefs for the signed-in user. */
export const getHubspotConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any)
      .from("hubspot_connections")
      .select("portal_id, enabled, sync_categories, create_deals, created_at")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!data) return { connected: false as const };
    return {
      connected: true as const,
      portal_id: (data.portal_id ?? null) as string | null,
      enabled: (data.enabled ?? true) as boolean,
      sync_categories: (Array.isArray(data.sync_categories) ? data.sync_categories : []) as string[],
      create_deals: (data.create_deals ?? false) as boolean,
    };
  });

/** Disconnect HubSpot. */
export const disconnectHubspot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await (context.supabase as any)
      .from("hubspot_connections")
      .delete()
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const PrefsSchema = z.object({
  enabled: z.boolean().optional(),
  sync_categories: z.array(z.enum(SYNC_CATEGORIES)).optional(),
  create_deals: z.boolean().optional(),
});

/** Update HubSpot sync preferences. */
export const updateHubspotPrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => PrefsSchema.parse(d))
  .handler(async ({ data, context }) => {
    const patch: Record<string, unknown> = {};
    if (typeof data.enabled === "boolean") patch.enabled = data.enabled;
    if (data.sync_categories) patch.sync_categories = data.sync_categories;
    if (typeof data.create_deals === "boolean") patch.create_deals = data.create_deals;
    if (Object.keys(patch).length === 0) return { ok: true };

    const { error } = await (context.supabase as any)
      .from("hubspot_connections")
      .update(patch)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Verify the connection by making a lightweight authenticated API call. */
export const testHubspot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ok = await pingHubspot(context.userId);
    if (!ok) throw new Error("Couldn't reach HubSpot. Try reconnecting.");
    return { ok: true };
  });
