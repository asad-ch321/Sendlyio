import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isLoginWalled,
  isTinyfishConfigured,
  TinyfishNotConfiguredError,
  scrapeUrl,
} from "./tinyfish.server";

const CampaignIdInput = z.object({ campaignId: z.string().uuid() });
const LeadIdInput = z.object({ leadId: z.string().uuid() });

export type EnrichmentProgress = {
  total: number;
  enriched: number;
  pending: number;
  failed: number;
  skipped: number; // no website / linkedin to scrape
  scraper_configured: boolean;
};

type LeadRow = {
  id: string;
  website: string | null;
  linkedin: string | null;
  enrichment: Record<string, unknown> | null;
};

type EnrichmentPayload = {
  website_md: string | null;
  website_title: string | null;
  linkedin_md: string | null;
  linkedin_title: string | null;
  scraped_at: string;
  errors: string[];
  ok: boolean;
};

async function enrichOne(lead: LeadRow): Promise<EnrichmentPayload> {
  const errors: string[] = [];
  let website_md: string | null = null;
  let website_title: string | null = null;
  let linkedin_md: string | null = null;
  let linkedin_title: string | null = null;

  if (lead.website && lead.website.trim()) {
    const r = await scrapeUrl(lead.website);
    if (r.error) errors.push(`website: ${r.error}`);
    website_md = r.markdown;
    website_title = r.title;
  }

  if (lead.linkedin && lead.linkedin.trim()) {
    if (isLoginWalled(lead.linkedin)) {
      // LinkedIn needs a login TinyFish can't provide; fetching would only burn quota.
      errors.push("linkedin: skipped (profile is behind a login)");
    } else {
      const r = await scrapeUrl(lead.linkedin);
      if (r.error) errors.push(`linkedin: ${r.error}`);
      linkedin_md = r.markdown;
      linkedin_title = r.title;
    }
  }

  return {
    website_md,
    website_title,
    linkedin_md,
    linkedin_title,
    scraped_at: new Date().toISOString(),
    errors,
    ok: Boolean(website_md || linkedin_md),
  };
}

/**
 * Enrich all leads in a campaign that have a website/linkedin but no enrichment yet.
 * Concurrency: 3 leads in parallel (each lead may scrape 2 URLs sequentially).
 */
export const enrichCampaignLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CampaignIdInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!isTinyfishConfigured()) throw new TinyfishNotConfiguredError();

    const { data: camp, error: campErr } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", data.campaignId)
      .eq("user_id", userId)
      .single();
    if (campErr || !camp) throw new Error("Campaign not found");

    const { data: leads, error: leadsErr } = await supabase
      .from("leads")
      .select("id, website, linkedin, enrichment")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .is("enrichment", null);
    if (leadsErr) throw new Error(leadsErr.message);

    const scrapable = (leads ?? []).filter(
      (l) => (l.website && l.website.trim()) || (l.linkedin && l.linkedin.trim()),
    ) as LeadRow[];

    if (scrapable.length === 0) {
      return { total: 0, enriched: 0, failed: 0 };
    }

    let enriched = 0;
    let failed = 0;
    const CONCURRENCY = 3;
    let index = 0;

    async function worker() {
      while (true) {
        const i = index++;
        if (i >= scrapable.length) return;
        const lead = scrapable[i];
        try {
          const payload = await enrichOne(lead);
          await supabase
            .from("leads")
            .update({
              enrichment: payload,
              enriched_at: payload.scraped_at,
            })
            .eq("id", lead.id)
            .eq("user_id", userId);
          if (payload.ok) enriched++;
          else failed++;
        } catch (e: unknown) {
          failed++;
          const msg = e instanceof Error ? e.message : String(e);
          await supabase
            .from("leads")
            .update({
              enrichment: {
                website_md: null,
                linkedin_md: null,
                scraped_at: new Date().toISOString(),
                errors: [msg],
                ok: false,
              },
              enriched_at: new Date().toISOString(),
            })
            .eq("id", lead.id)
            .eq("user_id", userId);
        }
      }
    }

    const workers = Array.from(
      { length: Math.min(CONCURRENCY, scrapable.length) },
      worker,
    );
    await Promise.all(workers);

    return { total: scrapable.length, enriched, failed };
  });

/**
 * Polled by the UI to render live progress.
 */
export const getEnrichmentProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CampaignIdInput.parse(d))
  .handler(async ({ data, context }): Promise<EnrichmentProgress> => {
    const { supabase, userId } = context;

    const { data: leads, error } = await supabase
      .from("leads")
      .select("website, linkedin, enrichment")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);

    let total = 0;
    let enriched = 0;
    let pending = 0;
    let failed = 0;
    let skipped = 0;

    for (const lead of leads ?? []) {
      total++;
      const hasUrl = (lead.website && lead.website.trim()) || (lead.linkedin && lead.linkedin.trim());
      if (!hasUrl) {
        skipped++;
        continue;
      }
      if (!lead.enrichment) {
        pending++;
        continue;
      }
      const en = lead.enrichment as { ok?: boolean };
      if (en.ok) enriched++;
      else failed++;
    }

    return {
      total,
      enriched,
      pending,
      failed,
      skipped,
      scraper_configured: isTinyfishConfigured(),
    };
  });

/**
 * Re-enrich a single lead (manual retry).
 */
export const reenrichLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => LeadIdInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!isTinyfishConfigured()) throw new TinyfishNotConfiguredError();

    const { data: lead, error } = await supabase
      .from("leads")
      .select("id, website, linkedin, enrichment")
      .eq("id", data.leadId)
      .eq("user_id", userId)
      .single();
    if (error || !lead) throw new Error("Lead not found");

    const payload = await enrichOne(lead as LeadRow);
    await supabase
      .from("leads")
      .update({ enrichment: payload, enriched_at: payload.scraped_at })
      .eq("id", lead.id)
      .eq("user_id", userId);

    return payload;
  });
