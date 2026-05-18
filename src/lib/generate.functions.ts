import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";

const RunInput = z.object({ campaignId: z.string().uuid() });
const RegenInput = z.object({ leadId: z.string().uuid() });

function randomToken(): string {
  return (
    crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "")
  );
}

function getAppUrl(): string {
  return (
    process.env.APP_URL ??
    process.env.PUBLIC_APP_URL ??
    "https://sendlyio.com"
  );
}

async function ensureUnsubscribeToken(
  supabase: SupabaseClient,
  args: { userId: string; campaignId: string; leadId: string; email: string },
): Promise<string> {
  const { data: existing } = await supabase
    .from("unsubscribe_tokens")
    .select("token")
    .eq("user_id", args.userId)
    .ilike("email", args.email)
    .limit(1)
    .maybeSingle();
  if (existing?.token) return existing.token;

  const token = randomToken();
  const { error } = await supabase.from("unsubscribe_tokens").insert({
    token,
    user_id: args.userId,
    lead_id: args.leadId,
    campaign_id: args.campaignId,
    email: args.email.toLowerCase(),
  });
  if (error) {
    // Race: another insert created a token in parallel — fetch it
    const { data: retry } = await supabase
      .from("unsubscribe_tokens")
      .select("token")
      .eq("user_id", args.userId)
      .ilike("email", args.email)
      .limit(1)
      .maybeSingle();
    if (retry?.token) return retry.token;
    throw new Error(error.message);
  }
  return token;
}

function appendUnsubscribeFooter(body: string, unsubscribeUrl: string): string {
  const footer = `\n\n---\nNot interested? Unsubscribe: ${unsubscribeUrl}`;
  return body.trimEnd() + footer;
}

export type GenerationProgress = {
  approved_leads: number;
  leads_with_drafts: number;
  leads_pending: number;
  total_drafts: number;
  has_icp: boolean;
};

type LeadForGen = {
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

type SenderCtx = {
  senderName: string | null;
  companyWebsite: string | null;
  companyDescription: string | null;
};

type EmailTriple = {
  first: { subject: string; body: string };
  followup1: { subject: string; body: string };
  followup2: { subject: string; body: string };
};

function summarizeLead(lead: LeadForGen): string {
  const lines: string[] = [];
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ") || "(unknown)";
  lines.push(`Name: ${name}`);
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
  if (en.website_md) lines.push(`\nWebsite content:\n${en.website_md.slice(0, 2000)}`);
  if (en.linkedin_title) lines.push(`\nLinkedIn title: ${en.linkedin_title}`);
  if (en.linkedin_md) lines.push(`\nLinkedIn content:\n${en.linkedin_md.slice(0, 1500)}`);

  return lines.join("\n");
}

async function generateEmailsForLead(
  apiKey: string,
  icp: string,
  sender: SenderCtx,
  lead: LeadForGen,
): Promise<EmailTriple> {
  const system = `You are an expert B2B cold-email copywriter. Write SHORT, personalized outreach that sounds like a human, not a template.

Output ONLY valid JSON with this exact shape:
{
  "first": {"subject": "...", "body": "..."},
  "followup1": {"subject": "...", "body": "..."},
  "followup2": {"subject": "...", "body": "..."}
}

Rules for every email:
- Plain text only. No markdown, no HTML, no signatures, no "Best regards".
- Subjects under 60 chars, lowercase-friendly, no clickbait, no emojis.
- Bodies: 60-110 words MAX. Short sentences. One clear ask.
- Reference something SPECIFIC from the lead's website/LinkedIn (a product, role, recent post, customer base). Never invent facts.
- Mention the sender's company once, briefly, as relevance — not a pitch.
- End with one soft question, not a hard sell.

Followup1 (sent ~3 days after first if no reply):
- Even shorter (40-80 words). Bump the thread with new angle or one-line value.
- Do NOT start with "Following up" or "Just checking in".

Followup2 (sent ~5 days after followup1):
- 30-60 words. Polite breakup / final ask. Make it easy to say no.`;

  const senderBits: string[] = [];
  if (sender.senderName) senderBits.push(`Sender: ${sender.senderName}`);
  if (sender.companyWebsite) senderBits.push(`Sender company site: ${sender.companyWebsite}`);
  if (sender.companyDescription) senderBits.push(`Sender company: ${sender.companyDescription}`);

  const user = `ICP (who we sell to):
${icp}

${senderBits.join("\n") || "(no sender context provided)"}

Prospect:
${summarizeLead(lead)}

Write 3 emails for this specific prospect.`;

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (res.status === 429) throw new Error("AI rate limit reached. Try again in a moment.");
  if (res.status === 402) throw new Error("AI credits exhausted. Add credits in Settings → Workspace → Usage.");
  if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

  const json = await res.json();
  const content = json.choices?.[0]?.message?.content ?? "{}";
  let parsed: Partial<EmailTriple> = {};
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("AI returned invalid JSON");
  }

  const slot = (s: { subject?: string; body?: string } | undefined, fallbackSubj: string) => ({
    subject: (s?.subject ?? "").toString().slice(0, 200) || fallbackSubj,
    body: (s?.body ?? "").toString().slice(0, 4000),
  });

  return {
    first: slot(parsed.first, "Quick question"),
    followup1: slot(parsed.followup1, "Following up"),
    followup2: slot(parsed.followup2, "Last note"),
  };
}

export const generateCampaignEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => RunInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

    const [{ data: camp, error: campErr }, { data: prof }] = await Promise.all([
      supabase
        .from("campaigns")
        .select("id, agent_brief")
        .eq("id", data.campaignId)
        .eq("user_id", userId)
        .single(),
      supabase
        .from("profiles")
        .select("sender_name, company_website, company_description")
        .eq("id", userId)
        .maybeSingle(),
    ]);
    if (campErr || !camp) throw new Error("Campaign not found");

    const brief = (camp.agent_brief ?? {}) as { icp?: string };
    const icp = brief.icp?.trim();
    if (!icp || icp.length < 10) {
      throw new Error("No ICP saved. Run AI lead qualification first to set the ICP.");
    }

    const sender: SenderCtx = {
      senderName: prof?.sender_name ?? null,
      companyWebsite: prof?.company_website ?? null,
      companyDescription: prof?.company_description ?? null,
    };

    const { data: approvedLeads, error: leadsErr } = await supabase
      .from("leads")
      .select("id, email, first_name, last_name, company, title, website, linkedin, enrichment")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .eq("approved", true);
    if (leadsErr) throw new Error(leadsErr.message);

    if (!approvedLeads || approvedLeads.length === 0) {
      return { generated: 0, skipped: 0, failed: 0 };
    }

    const [{ data: existing }, { data: suppressed }] = await Promise.all([
      supabase
        .from("emails")
        .select("lead_id")
        .eq("campaign_id", data.campaignId)
        .eq("user_id", userId)
        .in("status", ["draft", "approved", "queued", "sent"]),
      supabase
        .from("suppressions")
        .select("email")
        .eq("user_id", userId),
    ]);
    const skipSet = new Set((existing ?? []).map((e) => e.lead_id).filter(Boolean) as string[]);
    const suppressedSet = new Set(
      (suppressed ?? []).map((s) => s.email.toLowerCase()),
    );

    const todo = approvedLeads.filter(
      (l) => !skipSet.has(l.id) && !suppressedSet.has(l.email.toLowerCase()),
    ) as LeadForGen[];
    const skipped = approvedLeads.length - todo.length;
    const appUrl = getAppUrl();

    if (todo.length === 0) {
      return { generated: 0, skipped, failed: 0 };
    }

    let generated = 0;
    let failed = 0;
    let index = 0;
    const CONCURRENCY = 3;
    const nowIso = new Date().toISOString();

    async function worker() {
      while (true) {
        const i = index++;
        if (i >= todo.length) return;
        const lead = todo[i];
        try {
          const triple = await generateEmailsForLead(apiKey!, icp!, sender, lead);
          const unsubToken = await ensureUnsubscribeToken(supabase, {
            userId,
            campaignId: data.campaignId,
            leadId: lead.id,
            email: lead.email,
          });
          const unsubUrl = `${appUrl}/api/public/unsubscribe?t=${unsubToken}`;
          const rows = [triple.first, triple.followup1, triple.followup2].map((r, idx) => ({
            user_id: userId,
            campaign_id: data.campaignId,
            lead_id: lead.id,
            status: "draft",
            step_order: idx,
            subject: r.subject,
            body: appendUnsubscribeFooter(r.body, unsubUrl),
            tracking_token: randomToken(),
            created_at: nowIso,
          }));
          const { error: insErr } = await supabase.from("emails").insert(rows);
          if (insErr) {
            failed++;
            console.error("Insert draft emails failed", lead.id, insErr.message);
          } else {
            generated++;
          }
        } catch (e: unknown) {
          failed++;
          console.error("Generate failed", lead.id, e instanceof Error ? e.message : e);
        }
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker);
    await Promise.all(workers);

    return { generated, skipped, failed };
  });

export const getGenerationProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => RunInput.parse(d))
  .handler(async ({ data, context }): Promise<GenerationProgress> => {
    const { supabase, userId } = context;

    const [{ data: leads }, { data: drafts }, { data: camp }] = await Promise.all([
      supabase
        .from("leads")
        .select("id")
        .eq("campaign_id", data.campaignId)
        .eq("user_id", userId)
        .eq("approved", true),
      supabase
        .from("emails")
        .select("lead_id, status")
        .eq("campaign_id", data.campaignId)
        .eq("user_id", userId)
        .in("status", ["draft", "queued", "sent"]),
      supabase
        .from("campaigns")
        .select("agent_brief")
        .eq("id", data.campaignId)
        .eq("user_id", userId)
        .single(),
    ]);

    const approvedIds = new Set((leads ?? []).map((l) => l.id));
    const draftLeadIds = new Set(
      (drafts ?? []).map((d) => d.lead_id).filter((id): id is string => Boolean(id)),
    );
    const leadsWithDrafts = [...draftLeadIds].filter((id) => approvedIds.has(id)).length;
    const approved = approvedIds.size;

    const brief = (camp?.agent_brief ?? {}) as { icp?: string };
    return {
      approved_leads: approved,
      leads_with_drafts: leadsWithDrafts,
      leads_pending: Math.max(approved - leadsWithDrafts, 0),
      total_drafts: drafts?.length ?? 0,
      has_icp: Boolean(brief.icp && brief.icp.trim().length >= 10),
    };
  });

export const regenerateLeadEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => RegenInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

    const { data: lead, error } = await supabase
      .from("leads")
      .select("id, campaign_id, email, first_name, last_name, company, title, website, linkedin, enrichment")
      .eq("id", data.leadId)
      .eq("user_id", userId)
      .single();
    if (error || !lead) throw new Error("Lead not found");
    if (!lead.campaign_id) throw new Error("Lead has no campaign");

    const [{ data: camp }, { data: prof }] = await Promise.all([
      supabase.from("campaigns").select("agent_brief").eq("id", lead.campaign_id).eq("user_id", userId).single(),
      supabase.from("profiles").select("sender_name, company_website, company_description").eq("id", userId).maybeSingle(),
    ]);
    const brief = (camp?.agent_brief ?? {}) as { icp?: string };
    const icp = brief.icp?.trim();
    if (!icp || icp.length < 10) throw new Error("No ICP saved for this campaign.");

    await supabase
      .from("emails")
      .delete()
      .eq("lead_id", lead.id)
      .eq("user_id", userId)
      .in("status", ["draft", "rejected"]);

    const triple = await generateEmailsForLead(
      apiKey,
      icp,
      {
        senderName: prof?.sender_name ?? null,
        companyWebsite: prof?.company_website ?? null,
        companyDescription: prof?.company_description ?? null,
      },
      lead as LeadForGen,
    );

    // Check suppression
    const { data: suppRow } = await supabase
      .from("suppressions")
      .select("id")
      .eq("user_id", userId)
      .ilike("email", lead.email)
      .limit(1)
      .maybeSingle();
    if (suppRow) throw new Error("This lead is on the suppression list and cannot be emailed.");

    const unsubToken = await ensureUnsubscribeToken(supabase, {
      userId,
      campaignId: lead.campaign_id,
      leadId: lead.id,
      email: lead.email,
    });
    const unsubUrl = `${getAppUrl()}/api/public/unsubscribe?t=${unsubToken}`;

    const nowIso = new Date().toISOString();
    const rows = [triple.first, triple.followup1, triple.followup2].map((e, idx) => ({
      user_id: userId,
      campaign_id: lead.campaign_id,
      lead_id: lead.id,
      status: "draft",
      step_order: idx,
      subject: e.subject,
      body: appendUnsubscribeFooter(e.body, unsubUrl),
      tracking_token: randomToken(),
      created_at: nowIso,
    }));
    const { error: insErr } = await supabase.from("emails").insert(rows);
    if (insErr) throw new Error(insErr.message);

    return { ok: true };
  });
