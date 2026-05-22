import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY = "https://connector-gateway.lovable.dev/google_search_console";
const SITE_URL = "https://sendlyio.com/";
const SITEMAP_PATH = "sitemap.xml";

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

function gscHeaders() {
  const lovable = process.env.LOVABLE_API_KEY;
  const gsc = process.env.GOOGLE_SEARCH_CONSOLE_API_KEY;
  if (!lovable) throw new Error("LOVABLE_API_KEY is not configured");
  if (!gsc) throw new Error("GOOGLE_SEARCH_CONSOLE_API_KEY is not configured");
  return {
    Authorization: `Bearer ${lovable}`,
    "X-Connection-Api-Key": gsc,
    "Content-Type": "application/json",
  };
}

/** Internal — submit (or resubmit) the sitemap to GSC. Safe to call repeatedly. */
export async function submitSitemapInternal(): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const siteEnc = encodeURIComponent(SITE_URL);
    const feedEnc = encodeURIComponent(`${SITE_URL}${SITEMAP_PATH}`);
    const res = await fetch(
      `${GATEWAY}/webmasters/v3/sites/${siteEnc}/sitemaps/${feedEnc}`,
      { method: "PUT", headers: gscHeaders() },
    );
    if (!res.ok && res.status !== 204) {
      const body = await res.text();
      return { ok: false, error: `GSC sitemap submit ${res.status}: ${body}` };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "unknown error" };
  }
}

export const submitSitemap = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const r = await submitSitemapInternal();
    if (!r.ok) throw new Error(r.error);
    return { ok: true, siteUrl: SITE_URL, sitemap: `${SITE_URL}${SITEMAP_PATH}` };
  });

export const listSitemaps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const siteEnc = encodeURIComponent(SITE_URL);
    const res = await fetch(`${GATEWAY}/webmasters/v3/sites/${siteEnc}/sitemaps`, {
      headers: gscHeaders(),
    });
    if (!res.ok) throw new Error(`GSC list ${res.status}: ${await res.text()}`);
    return res.json();
  });

export const inspectUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ inspectionUrl: z.string().url().max(1000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const res = await fetch(`${GATEWAY}/webmasters/v3/urlInspection/index:inspect`, {
      method: "POST",
      headers: gscHeaders(),
      body: JSON.stringify({
        inspectionUrl: data.inspectionUrl,
        siteUrl: SITE_URL,
      }),
    });
    if (!res.ok) throw new Error(`GSC inspect ${res.status}: ${await res.text()}`);
    return res.json();
  });
