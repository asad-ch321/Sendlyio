import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callGatewayJson, MODELS } from "@/lib/ai/gateway.server";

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

/**
 * 0-100 lead quality score = AI ICP fit ONLY.
 * Email validity is tracked separately (the verification pill) and drives
 * exclusion — it is NOT folded into this number. good_fit → 100, maybe → 70,
 * bad_fit → 30. Score >= 80 auto-includes; below that is borderline → review.
 */
export function qualityScore(verdict: Verdict | null): number {
  return verdict === "good_fit" ? 100
    : verdict === "maybe" ? 70
    : verdict === "bad_fit" ? 30
    : 70;
}

/** Emails that can never be sent to → auto-excluded + sent to Excluded Contacts. */
export function isUnsendableEmail(reoonStatus: string | null): boolean {
  const v = (reoonStatus ?? "").toLowerCase();
  return v === "invalid" || v === "disposable";
}

export const AUTO_INCLUDE_SCORE = 80;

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
  reoon_status: string | null;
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
- "good_fit": matches the ICP on role/seniority OR company type/industry — a reasonable, contactable prospect. When it's plausibly relevant, lean good_fit.
- "maybe": only weak or partial signals, or genuinely too little data to tell.
- "bad_fit": clearly wrong — wrong role entirely, wrong industry, a competitor, or obviously not a target.
- Lean INCLUSIVE: the user took the time to collect these prospects, so most are worth contacting. Only mark bad_fit when it's a clear mismatch — don't reject for thin data.`;

  const user = `ICP (ideal customer):
${icp}

Prospect:
${summarizeLead(lead)}`;

  let parsed: { verdict?: string; reason?: string } = {};
  try {
    parsed = await callGatewayJson<{ verdict?: string; reason?: string }>({
      model: MODELS.batch,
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
    if (!process.env.AI_GATEWAY_API_KEY) throw new Error("AI_GATEWAY_API_KEY not configured");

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
      .select("id, email, first_name, last_name, company, title, website, linkedin, enrichment, reoon_status")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .is("ai_verdict", null);
    if (leadsErr) throw new Error(leadsErr.message);

    if (!leads || leads.length === 0) {
      return { total: 0, judged: 0, good_fit: 0, maybe: 0, bad_fit: 0 };
    }

    const counts = { good_fit: 0, maybe: 0, bad_fit: 0 };
    const unsendableEmails: string[] = []; // invalid/disposable → Excluded Contacts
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
          const score = qualityScore(r.verdict);
          const unsendable = isUnsendableEmail(lead.reoon_status);
          if (unsendable) unsendableEmails.push(lead.email);
          await supabase
            .from("leads")
            .update({
              ai_verdict: r.verdict,
              verdict_reason: r.reason,
              verdict_at: new Date().toISOString(),
              quality_score: score,
              // invalid/disposable email → excluded (goes to Excluded Contacts below).
              // Otherwise: score >= 80 → auto-include; below → borderline → review.
              approved: !unsendable && score >= AUTO_INCLUDE_SCORE,
              excluded: unsendable,
            })
            .eq("id", lead.id)
            .eq("user_id", userId);
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : String(e);
          const score = qualityScore("maybe");
          const unsendable = isUnsendableEmail(lead.reoon_status);
          if (unsendable) unsendableEmails.push(lead.email);
          await supabase
            .from("leads")
            .update({
              ai_verdict: "maybe",
              verdict_reason: `Error: ${msg.slice(0, 200)}`,
              verdict_at: new Date().toISOString(),
              quality_score: score,
              approved: !unsendable && score >= AUTO_INCLUDE_SCORE,
              excluded: unsendable,
            })
            .eq("id", lead.id)
            .eq("user_id", userId);
          counts.maybe++;
        }
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, leads.length) }, worker);
    await Promise.all(workers);

    // Invalid / disposable emails → Excluded Contacts (suppressions), deduped.
    if (unsendableEmails.length > 0) {
      const uniq = [...new Set(unsendableEmails)];
      const { data: existing } = await supabase
        .from("suppressions")
        .select("email")
        .eq("user_id", userId)
        .in("email", uniq);
      const have = new Set((existing ?? []).map((e: any) => e.email));
      const rows = uniq
        .filter((email) => !have.has(email))
        .map((email) => ({ user_id: userId, email, reason: "Invalid / disposable email", campaign_id: data.campaignId }));
      if (rows.length) await supabase.from("suppressions").insert(rows);
    }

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
    if (!process.env.AI_GATEWAY_API_KEY) throw new Error("AI_GATEWAY_API_KEY not configured");

    const { data: lead, error } = await supabase
      .from("leads")
      .select("id, email, first_name, last_name, company, title, website, linkedin, enrichment, reoon_status")
      .eq("id", data.leadId)
      .eq("user_id", userId)
      .single();
    if (error || !lead) throw new Error("Lead not found");

    const r = await judgeLead(data.icp, lead as LeadForVerdict);
    const score = qualityScore(r.verdict);
    const unsendable = isUnsendableEmail((lead as LeadForVerdict).reoon_status);
    await supabase
      .from("leads")
      .update({
        ai_verdict: r.verdict,
        verdict_reason: r.reason,
        verdict_at: new Date().toISOString(),
        quality_score: score,
        approved: !unsendable && score >= AUTO_INCLUDE_SCORE,
        excluded: unsendable,
      })
      .eq("id", lead.id)
      .eq("user_id", userId);

    // Invalid / disposable → Excluded Contacts (suppressions), if not already there.
    if (unsendable) {
      const { data: existing } = await supabase
        .from("suppressions")
        .select("email")
        .eq("user_id", userId)
        .eq("email", lead.email)
        .maybeSingle();
      if (!existing) {
        await supabase.from("suppressions").insert({
          user_id: userId,
          email: lead.email,
          reason: "Invalid / disposable email",
          campaign_id: null,
        });
      }
    }

    return r;
  });

// ── Borderline-lead review (the user decides on leads scored under 80) ──────

const DecideInput = z.object({
  leadIds: z.array(z.string().uuid()).min(1).max(2000),
  decision: z.enum(["add", "skip"]),
});

export type ReviewLead = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title: string | null;
  reoon_status: string | null;
  ai_verdict: string | null;
  verdict_reason: string | null;
  quality_score: number | null;
};

/** Leads that were judged but didn't auto-qualify (score < 80, not excluded). */
export const getReviewLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => ProgressInput.parse(d))
  .handler(async ({ data, context }): Promise<ReviewLead[]> => {
    const { supabase, userId } = context;
    // "Needs approval" = leads held back by verification (risky email): not yet
    // approved, not excluded. (AI qualify/scoring is gone — sendability = verification.)
    const { data: leads, error } = await supabase
      .from("leads")
      .select("id, email, first_name, last_name, company, title, reoon_status, ai_verdict, verdict_reason, quality_score")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .eq("approved", false)
      .eq("excluded", false)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (leads ?? []) as ReviewLead[];
  });

/** Add the chosen leads to the campaign, or skip them into Excluded Contacts. */
export const decideReviewLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => DecideInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    if (data.decision === "add") {
      const { error } = await supabase
        .from("leads")
        .update({ approved: true })
        .in("id", data.leadIds)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return { added: data.leadIds.length, skipped: 0 };
    }

    // skip → move into Excluded Contacts (suppressions) + exclude from sending
    const { data: leads, error: lerr } = await supabase
      .from("leads")
      .select("email, campaign_id")
      .in("id", data.leadIds)
      .eq("user_id", userId);
    if (lerr) throw new Error(lerr.message);

    const emails = (leads ?? []).map((l: any) => l.email);
    const { data: existing } = await supabase
      .from("suppressions")
      .select("email")
      .eq("user_id", userId)
      .in("email", emails);
    const have = new Set((existing ?? []).map((e: any) => e.email));
    const rows = (leads ?? [])
      .filter((l: any) => !have.has(l.email))
      .map((l: any) => ({
        user_id: userId,
        email: l.email,
        reason: "Skipped in lead review",
        campaign_id: l.campaign_id,
      }));
    if (rows.length) {
      const { error: serr } = await supabase.from("suppressions").insert(rows);
      if (serr) throw new Error(serr.message);
    }

    const { error } = await supabase
      .from("leads")
      .update({ excluded: true })
      .in("id", data.leadIds)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { added: 0, skipped: data.leadIds.length };
  });
