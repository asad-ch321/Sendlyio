import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// NOTE: Google Search Console integration previously ran through the Lovable
// connector gateway. That dependency was removed during the self-hosting
// migration. These admin-only endpoints are stubbed to a clear "disabled"
// state. To re-enable, wire them to the Google Search Console API directly
// using a Google service-account / OAuth credential.
const SITE_URL = "https://sendlyio.com/";
const SITEMAP_PATH = "sitemap.xml";
const DISABLED_MSG =
  "Google Search Console integration is not configured. (Removed with the Lovable migration — re-wire to the GSC API directly to enable.)";

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin only");
}

/** Internal — previously submitted the sitemap to GSC. Now a no-op stub. */
export async function submitSitemapInternal(): Promise<{ ok: true } | { ok: false; error: string }> {
  return { ok: false, error: DISABLED_MSG };
}

export const submitSitemap = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    throw new Error(DISABLED_MSG);
  });

export const listSitemaps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    return { sitemap: [], disabled: true, message: DISABLED_MSG, siteUrl: SITE_URL, sitemapUrl: `${SITE_URL}${SITEMAP_PATH}` };
  });

export const inspectUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ inspectionUrl: z.string().url().max(1000) }).parse(input),
  )
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    throw new Error(DISABLED_MSG);
  });
