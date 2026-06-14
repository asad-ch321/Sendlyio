import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callGeminiJson } from "@/lib/ai/gemini.server";

const VerdictInput = z.object({
  campaignId: z.string().uuid(),
  icp: z.string().min(10).max(2000),
});
const ProgressInput = z.object({ campaignId: z.string().uuid() });
const LeadVerdictInput = z.object({
  leadId: z.string().uuid(),
  icp: z.string().min(10).max(2000),
});

export type Verdict = "good_fit" | "maybe" | "bad_fit";

export type VerdictProgress = {
  total: number;
  pending: number;
  judged: number;
  good_fit: number;
  maybe: number;
  bad_fit: number;
  approved: number;
  excluded: number;
  saved_icp: string | null;
};

type LeadForVerdict = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title: string | null;
  website: string | null;
  linkedin: string | null;
  enrichment: Record<string, unknown> | null;
};

function summarizeLead(lead: LeadForVerdict): string {
  const lines: string[] = [];
  lines.push(`Name: ${[lead.first_name, lead.last_name].filter(Boolean).join(" ") || "(unknown)"}`);
  if (lead.title) lines.push(`Title: ${lead.title}`);
  if (lead.company) lines.push(`Company: ${lead.company}`);
  if (lead.website) lines.push(`Website: ${lead.website}`);
  if (lead.linkedin) lines.push(`LinkedIn: ${lead.linkedin}`);

  const en = (lead.enrichment ?? {}) as {
    website_title?: string | null;
    website_md?: string | null;
    linkedin_title?: string | null;
    linkedin_md?: string | null;
  };
  if (en.website_title) lines.push(`Website title: ${en.website_title}`);
  if (en.website_md) lines.push(`\nWebsite content:\n${en.website_md.slice(0, 2500)}`);
  if (en.linkedin_title) lines.push(`\nLinkedIn title: ${en.linkedin_title}`);
  if (en.linkedin_md) lines.push(`\nLinkedIn content:\n${en.linkedin_md.slice(0, 1500)}`);

  return lines.join("\n");
}

async function judgeLead(
  icp: string,
  lead: LeadForVerdict,
): Promise<{ verdict: Verdict; reason: string }> {
  const system = `You are a B2B sales qualification expert. Given an ICP (ideal customer profile) and a prospect's data, decide if they are a fit.
Return ONLY valid JSON: {"verdict": "good_fit"|"maybe"|"bad_fit", "reason": "1-2 sentence justification, max 200 chars"}
Rules:
- "good_fit": clear match on role, company size/type, and signals from their content
- "maybe": partial match or unclear from available data
- "bad_fit": wrong role, wrong industry, competitor, or clearly not a target
- Be honest. Reject more than you accept — reputation matters more than volume.`;

  const user = `ICP (ideal customer):
${icp}

Prospect:
${summarizeLead(lead)}`;

  let parsed: { verdict?: string; reason?: string } = {};
  try {
    parsed = await callGeminiJson<{ verdict?: string; reason?: string }>({
      system,
      user,
      max_tokens: 400,
    });
  } catch (e) {
    parsed = { verdict: "maybe", reason: e instanceof Error ? e.message.slice(0, 200) : "AI error" };
  }

  const raw = (parsed.verdict ?? "").toLowerCase().trim();
  const verdict: Verdict =
    raw === "good_fit" || raw === "good"
      ? "good_fit"
      : raw === "bad_fit" || raw === "bad"
        ? "bad_fit"
        : "maybe";

  return {
    verdict,
    reason: (parsed.reason ?? "").slice(0, 250) || "No reason provided",
  };
}

/**
 * Run AI verdict on all unjudged leads. Auto-marks approved/excluded.
 */
export const verdictCampaignLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => VerdictInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured");

    const { data: camp, error: campErr } = await supabase
      .from("campaigns")
      .select("id, agent_brief")
      .eq("id", data.campaignId)
      .eq("user_id", userId)
      .single();
    if (campErr || !camp) throw new Error("Campaign not found");

    // Persist ICP onto campaign for reuse
    const brief = (camp.agent_brief ?? {}) as Record<string, unknown>;
    await supabase
      .from("campaigns")
      .update({ agent_brief: { ...brief, icp: data.icp } })
      .eq("id", data.campaignId)
      .eq("user_id", userId);

    const { data: leads, error: leadsErr } = await supabase
      .from("leads")
      .select("id, email, first_name, last_name, company, title, website, linkedin, enrichment")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .is("ai_verdict", null);
    if (leadsErr) throw new Error(leadsErr.message);

    if (!leads || leads.length === 0) {
      return { total: 0, judged: 0, good_fit: 0, maybe: 0, bad_fit: 0 };
    }

    const counts = { good_fit: 0, maybe: 0, bad_fit: 0 };
    let index = 0;
    const CONCURRENCY = 4;

    async function worker() {
      while (true) {
        const i = index++;
        if (i >= leads!.length) return;
        const lead = leads![i] as LeadForVerdict;
        try {
          const r = await judgeLead(data.icp, lead);
          counts[r.verdict]++;
          await supabase
            .from("leads")
            .update({
              ai_verdict: r.verdict,
              verdict_reason: r.reason,
              verdict_at: new Date().toISOString(),
              // Lean inclusive: approve clear fits AND uncertain "maybe" leads,
              // exclude only clear bad fits. The user still reviews every draft
              // before anything sends, so a "maybe" shouldn't dead-end the flow.
              approved: r.verdict === "good_fit" || r.verdict === "maybe",
              excluded: r.verdict === "bad_fit",
            })
            .eq("id", lead.id)
            .eq("user_id", userId);
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : String(e);
          await supabase
            .from("leads")
            .update({
              ai_verdict: "maybe",
              verdict_reason: `Error: ${msg.slice(0, 200)}`,
              verdict_at: new Date().toISOString(),
            })
            .eq("id", lead.id)
            .eq("user_id", userId);
          counts.maybe++;
        }
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, leads.length) }, worker);
    await Promise.all(workers);

    return { total: leads.length, judged: leads.length, ...counts };
  });

export const getVerdictProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => ProgressInput.parse(d))
  .handler(async ({ data, context }): Promise<VerdictProgress> => {
    const { supabase, userId } = context;

    const [{ data: leads, error }, { data: camp }] = await Promise.all([
      supabase
        .from("leads")
        .select("ai_verdict, approved, excluded")
        .eq("campaign_id", data.campaignId)
        .eq("user_id", userId),
      supabase
        .from("campaigns")
        .select("agent_brief")
        .eq("id", data.campaignId)
        .eq("user_id", userId)
        .single(),
    ]);
    if (error) throw new Error(error.message);

    let total = 0;
    let pending = 0;
    let judged = 0;
    let good_fit = 0;
    let maybe = 0;
    let bad_fit = 0;
    let approved = 0;
    let excluded = 0;

    for (const lead of leads ?? []) {
      total++;
      if (!lead.ai_verdict) {
        pending++;
        continue;
      }
      judged++;
      if (lead.ai_verdict === "good_fit") good_fit++;
      else if (lead.ai_verdict === "bad_fit") bad_fit++;
      else maybe++;
      if (lead.approved) approved++;
      if (lead.excluded) excluded++;
    }

    const brief = (camp?.agent_brief ?? {}) as { icp?: string };
    return {
      total,
      pending,
      judged,
      good_fit,
      maybe,
      bad_fit,
      approved,
      excluded,
      saved_icp: brief.icp ?? null,
    };
  });

export const reverdictLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => LeadVerdictInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured");

    const { data: lead, error } = await supabase
      .from("leads")
      .select("id, email, first_name, last_name, company, title, website, linkedin, enrichment")
      .eq("id", data.leadId)
      .eq("user_id", userId)
      .single();
    if (error || !lead) throw new Error("Lead not found");

    const r = await judgeLead(data.icp, lead as LeadForVerdict);
    await supabase
      .from("leads")
      .update({
        ai_verdict: r.verdict,
        verdict_reason: r.reason,
        verdict_at: new Date().toISOString(),
        approved: r.verdict === "good_fit",
        excluded: r.verdict === "bad_fit",
      })
      .eq("id", lead.id)
      .eq("user_id", userId);

    return r;
  });
