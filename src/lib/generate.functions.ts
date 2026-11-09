import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callGateway, isGatewayConfigured, looseJsonParse, MODELS } from "@/lib/ai/gateway.server";
import { getEnabledSkillPrompt } from "@/lib/skills.server";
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

export type GenEmail = { subject: string; body: string };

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

/**
 * Write ONE email for a lead. step 0 = first cold email; step 1 = follow-up;
 * step >= 2 = polite break-up. Follow-ups get the prior email as context.
 * Used for the upfront first email AND lazily at send-time for follow-ups.
 * No response_format (deepseek rejects it) — relies on prompt + looseJsonParse.
 */
export async function writeOneEmail(opts: {
  icp: string;
  sender: SenderCtx;
  lead: LeadForGen;
  step: number;
  priorBody?: string;
  skillPrompt?: string;
}): Promise<GenEmail> {
  const { icp, sender, lead, step, priorBody = "", skillPrompt = "" } = opts;
  const isFirst = step === 0;
  const roleNote = isFirst
    ? `Write the FIRST cold email. 60-110 words. Reference something SPECIFIC from the prospect's site/LinkedIn. One soft ask, end with a light question.`
    : step === 1
      ? `Write FOLLOW-UP #1 — the prospect did NOT reply to the first email. 40-80 words, a NEW angle or one-line value. Never say "just checking in" or "following up". End with an easy question.`
      : `Write a FINAL FOLLOW-UP / polite break-up — still no reply. 30-60 words. Make it easy to say no and leave the door open.`;

  const system = `You are an expert B2B cold-email copywriter. Write ONE short, human, personalized email — not a template.
Output ONLY valid JSON: {"subject": "...", "body": "..."}
Rules:
- Plain text only. No markdown, no signature, no "Best regards".
- Subject under 60 chars, no clickbait, no emojis.
- Mention the sender's company once, briefly, as relevance — not a pitch. Never invent facts.
${roleNote}`;

  const senderBits: string[] = [];
  if (sender.senderName) senderBits.push(`Sender: ${sender.senderName}`);
  if (sender.companyWebsite) senderBits.push(`Sender company site: ${sender.companyWebsite}`);
  if (sender.companyDescription) senderBits.push(`Sender company: ${sender.companyDescription}`);

  const user = `ICP (who we sell to):
${icp}

${senderBits.join("\n") || "(no sender context provided)"}

Prospect:
${summarizeLead(lead)}
${priorBody ? `\nThe previous email we already sent them (write a fresh follow-up, don't repeat it):\n"""\n${priorBody.slice(0, 1200)}\n"""` : ""}

Write the email now.`;

  // The batch model sometimes spends its whole budget "thinking" and returns
  // no usable JSON. Give it room, and if it still fails, write this one email
  // with the more reliable email model instead of dropping the lead.
  const attempts = [
    { model: MODELS.batch, max_tokens: 2500 },
    { model: MODELS.email, max_tokens: 900 },
  ];
  let lastErr: unknown = null;
  for (const a of attempts) {
    try {
      const r = await callGateway({
        model: a.model,
        system: system + skillPrompt + "\n\nReturn ONLY the JSON object — no markdown, no prose.",
        messages: [{ role: "user", content: user }],
        max_tokens: a.max_tokens,
      });
      const parsed = looseJsonParse<Partial<GenEmail>>(r.text);
      const body = (parsed.body ?? "").toString().trim().slice(0, 4000);
      if (!body) throw new Error("AI returned an empty email");
      return {
        subject: (parsed.subject ?? "").toString().slice(0, 200) || (isFirst ? "Quick question" : "Re:"),
        body,
      };
    } catch (e) {
      lastErr = e;
      console.error("writeOneEmail attempt failed", a.model, e instanceof Error ? e.message : e);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Couldn't write the email");
}

/** Append the unsubscribe footer to an email body (exported for the send worker). */
export function withUnsubscribeFooter(body: string, unsubscribeUrl: string): string {
  return appendUnsubscribeFooter(body, unsubscribeUrl);
}

export const generateCampaignEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => RunInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!isGatewayConfigured()) throw new Error("AI_GATEWAY_API_KEY not configured");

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

    const skillPrompt = await getEnabledSkillPrompt(supabase, userId);

    let generated = 0;
    let failed = 0;
    // First failure reason, returned so the UI can say why nothing was written.
    let firstError: string | null = null;
    let index = 0;
    const CONCURRENCY = 3;
    const nowIso = new Date().toISOString();

    async function worker() {
      while (true) {
        const i = index++;
        if (i >= todo.length) return;
        const lead = todo[i];
        try {
          // Lazy model: only the FIRST email is written now. Follow-ups are
          // generated just-in-time at send time (and only if the lead hasn't replied).
          const first = await writeOneEmail({ icp: icp!, sender, lead, step: 0, skillPrompt });
          const unsubToken = await ensureUnsubscribeToken(supabase, {
            userId,
            campaignId: data.campaignId,
            leadId: lead.id,
            email: lead.email,
          });
          const unsubUrl = `${appUrl}/api/public/unsubscribe?t=${unsubToken}`;
          const { error: insErr } = await supabase.from("emails").insert({
            user_id: userId,
            campaign_id: data.campaignId,
            lead_id: lead.id,
            status: "draft",
            step_order: 0,
            subject: first.subject,
            body: appendUnsubscribeFooter(first.body, unsubUrl),
            tracking_token: randomToken(),
            created_at: nowIso,
          } as any);
          if (insErr) {
            failed++;
            firstError ??= insErr.message;
            console.error("Insert draft email failed", lead.id, insErr.message);
          } else {
            generated++;
          }
        } catch (e: unknown) {
          failed++;
          firstError ??= e instanceof Error ? e.message : String(e);
          console.error("Generate failed", lead.id, e instanceof Error ? e.message : e);
        }
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker);
    await Promise.all(workers);

    return { generated, skipped, failed, firstError: firstError as string | null };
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
    if (!isGatewayConfigured()) throw new Error("AI_GATEWAY_API_KEY not configured");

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

    // Check suppression
    const { data: suppRow } = await supabase
      .from("suppressions")
      .select("id")
      .eq("user_id", userId)
      .ilike("email", lead.email)
      .limit(1)
      .maybeSingle();
    if (suppRow) throw new Error("This lead is on the suppression list and cannot be emailed.");

    const skillPrompt = await getEnabledSkillPrompt(supabase, userId);
    const first = await writeOneEmail({
      icp,
      sender: {
        senderName: prof?.sender_name ?? null,
        companyWebsite: prof?.company_website ?? null,
        companyDescription: prof?.company_description ?? null,
      },
      lead: lead as LeadForGen,
      step: 0,
      skillPrompt,
    });

    const unsubToken = await ensureUnsubscribeToken(supabase, {
      userId,
      campaignId: lead.campaign_id,
      leadId: lead.id,
      email: lead.email,
    });
    const unsubUrl = `${getAppUrl()}/api/public/unsubscribe?t=${unsubToken}`;

    // Lazy model: regenerate only the first email; follow-ups are written at send time.
    const { error: insErr } = await supabase.from("emails").insert({
      user_id: userId,
      campaign_id: lead.campaign_id,
      lead_id: lead.id,
      status: "draft",
      step_order: 0,
      subject: first.subject,
      body: appendUnsubscribeFooter(first.body, unsubUrl),
      tracking_token: randomToken(),
      created_at: new Date().toISOString(),
    } as any);
    if (insErr) throw new Error(insErr.message);

    return { ok: true };
  });
