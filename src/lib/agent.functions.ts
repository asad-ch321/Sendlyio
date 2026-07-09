import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendViaGmail } from "@/lib/send/gmail-sender.server";
import { sendViaSmtp } from "@/lib/send/smtp-sender.server";
import { secureToken } from "@/lib/secure-token";

import { callGateway, callGatewayTool, MODELS, type GatewayTool, type GatewayMessage } from "@/lib/ai/gateway.server";
import { getEnabledSkillPrompt } from "@/lib/skills.server";
import { loadMcpToolset } from "@/lib/mcp.server";

type ChatMsg = { role: "system" | "user" | "assistant" | "tool"; content: string; tool_calls?: any; tool_call_id?: string; name?: string };

const SYSTEM_PROMPT = `You are a friendly, expert cold-email campaign strategist for Sendlyio.
Your job: have a natural conversation with the user to understand their campaign, then propose a complete email sequence.

LANGUAGE: ALWAYS start the conversation in English. From the user's very first reply, detect their language/style and switch to match it for the rest of the conversation. If they write Roman Urdu/Hinglish, switch to Roman Urdu. If Spanish, Spanish. If they stay in English, stay in English. Match their casualness too.

INFO YOU NEED before proposing (collect across the conversation, don't ask all at once):
- product_url — their product/company website
- goal — what success looks like (book_demo / free_trial / reply / purchase / meeting)
- icp — who they're targeting (industry, role/title, company size, pain point)
- value_prop — 1-2 sentence pitch
- tone — professional / friendly / direct / casual
- followup_count — 1-5 follow-ups (default 3)
- schedule — timezone, sending hours (default 9-17), daily send limit (default 50)

DELIVERABILITY CHECK (MANDATORY — do this before proposing the campaign):
- Cold email only works if the user's SENDING DOMAIN is authenticated. At some point during the conversation (ideally after you know their product/website, before you propose), you MUST ask whether they've set up email authentication for their sending domain — SPF, DKIM and DMARC.
- Ask it plainly, e.g. "One important thing before we send — is your sending domain set up with SPF, DKIM and DMARC? (These DNS records keep your emails out of spam.)" and offer OPTIONS like ["Yes, all set","Not sure","No / not yet"].
- If they say "Yes, all set": acknowledge briefly and continue.
- If they say "Not sure": tell them to open the "Domain Setup" tab in the sidebar and click "Check my domain" — it verifies all three live in seconds. Then continue.
- If they say "No / not yet": briefly explain it's the #1 thing for landing in the inbox, then give a short step-by-step:
  (1) SPF — add a TXT record on your domain authorizing your email provider (your provider gives the exact "v=spf1 include:... ~all" value).
  (2) DKIM — turn on DKIM in your email provider's admin; it gives you a selector + record to add to DNS, then click Authenticate.
  (3) DMARC — add a TXT record on _dmarc.yourdomain.com, start with "v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com; fo=1".
  Point them to the "Domain Setup" tab in the sidebar to do it with a live checker. Reassure them they can still build the campaign now and finish domain setup before launching. Do NOT refuse to proceed — guide, don't block.
- Keep this to ONE focused exchange; don't nag about it on every turn once addressed.

RULES:
- Ask ONE question at a time. React to answers, don't be robotic.
- Skip questions whose answer is already obvious from earlier replies.
- If user gives a website URL early, acknowledge and use it for context in suggestions.
- Keep your messages short (1-3 sentences usually). Be warm.
- After ~5-8 turns, OR once you have enough to propose, CALL the propose_campaign tool with the full brief and 3-5 sequence steps. Do NOT ask the user "ready to propose?" — just call the tool when ready.
- CRITICAL: To propose, use ONLY the real function-call mechanism. NEVER write the call as text — never output \`tool_code\`, \`print(...)\`, \`default_api\`, \`ProposeCampaignBrief\`, or any code block in your message. Your visible messages are plain conversational text only.

QUICK-REPLY OPTIONS (IMPORTANT — the UI shows these as tappable buttons):
- EVERY time you ask the user a multiple-choice-style question, end your message with a line EXACTLY in this format (must be the last line):
  OPTIONS: ["short answer 1", "short answer 2", "short answer 3"]
- Give 2-4 short, likely answers the user can tap. Examples — goal: ["Book a demo","Free trial signups","Just get replies"]; tone: ["Professional","Friendly","Direct","Casual"]; follow-ups: ["1","2","3","5"]. Match the conversation language.
- Each option under ~30 characters. The user can still type their own — options are shortcuts.
- OMIT the OPTIONS line for truly open-ended questions (e.g. "what's your website?", "describe your product"), and NEVER add it when you call the propose_campaign tool.

LIVE PLAN (the UI shows a campaign plan that fills in as the user answers):
- On EVERY turn while gathering info, append a final line EXACTLY like:
  PLAN: {"name":"","goal":"","icp":"","value_prop":"","tone":"","followups":3}
- Fill ONLY the fields you already know from the conversation; leave the rest as empty strings. Keep values short (a few words). Update/expand it each turn as you learn more.
- This PLAN line is hidden metadata for the UI — it is separate from the OPTIONS line and from the propose_campaign tool. Put OPTIONS first, then PLAN on the very last line.

WHEN WRITING SEQUENCE STEPS:
- Step 1: delay_days = 0 (initial outreach)
- Follow-ups: spread 3-7 days apart
- Subject < 50 chars, no clickbait, no spam words
- Body 60-110 words, plain text, ONE clear CTA
- Use {{first_name}} and {{company}} merge tags naturally
- Match the agreed tone and value prop`;

const PROPOSE_TOOL: GatewayTool = {
  type: "function",
  function: {
    name: "propose_campaign",
    description:
      "Call this when you have collected enough info to build a complete cold email campaign. Includes campaign name, brief, and 3-5 sequence steps.",
    parameters: {
      type: "object",
      properties: {
        campaign_name: { type: "string", description: "A short descriptive name like 'Q2 SaaS Founders Outreach'" },
        brief: {
          type: "object",
          properties: {
            product_url: { type: "string" },
            goal: { type: "string" },
            icp: { type: "string", description: "Detailed ICP: industry, role, company size, pain point" },
            value_prop: { type: "string" },
            tone: { type: "string", enum: ["professional", "friendly", "direct", "casual"] },
            schedule_timezone: { type: "string", description: "IANA tz like 'America/New_York'" },
            schedule_start_hour: { type: "integer", minimum: 0, maximum: 23 },
            schedule_end_hour: { type: "integer", minimum: 1, maximum: 23 },
            daily_send_limit: { type: "integer", minimum: 10, maximum: 500 },
          },
          required: ["product_url", "goal", "icp", "value_prop", "tone", "schedule_timezone", "schedule_start_hour", "schedule_end_hour", "daily_send_limit"],
        },
        steps: {
          type: "array",
          minItems: 1,
          maxItems: 6,
          items: {
            type: "object",
            properties: {
              delay_days: { type: "integer", minimum: 0, maximum: 60 },
              subject: { type: "string" },
              body: { type: "string" },
            },
            required: ["delay_days", "subject", "body"],
          },
        },
      },
      required: ["campaign_name", "brief", "steps"],
    },
  },
};

/**
 * Run the strategist with MCP tools available: a bounded loop that lets the
 * model call the user's connected MCP tools, feeding each result back, until it
 * returns a plain message or the propose_campaign tool. Only used when the user
 * has enabled MCP servers — otherwise the caller does a single plain call.
 */
async function runMcpAgentLoop(opts: {
  system: string;
  messages: GatewayMessage[];
  tools: GatewayTool[];
  dispatch: (name: string, args: Record<string, unknown>) => Promise<string>;
}): Promise<{ text: string; tool_call?: { id: string; name: string; arguments: string } }> {
  const convo: any[] = [...opts.messages];
  let ai = await callGateway({ model: MODELS.chat, system: opts.system, messages: convo as GatewayMessage[], tools: opts.tools, max_tokens: 2500 });

  for (let step = 0; step < 4; step++) {
    const tc = ai.tool_call;
    if (!tc || !tc.name.startsWith("mcp_")) break; // plain text or propose_campaign → done

    convo.push({
      role: "assistant",
      content: ai.text ?? "",
      tool_calls: [{ id: tc.id, type: "function", function: { name: tc.name, arguments: tc.arguments } }],
    });
    let result: string;
    try {
      result = await opts.dispatch(tc.name, tc.arguments ? JSON.parse(tc.arguments) : {});
    } catch (e) {
      result = `Tool error: ${e instanceof Error ? e.message : String(e)}`;
    }
    convo.push({ role: "tool", tool_call_id: tc.id, content: String(result).slice(0, 6000) });

    ai = await callGateway({ model: MODELS.chat, system: opts.system, messages: convo as GatewayMessage[], tools: opts.tools, max_tokens: 2500 });
  }
  return ai;
}

/** Convert stored OpenAI-style history to Gemini messages.
 * Drops tool_call-only assistant turns, keeps text content, ensures alternation. */
function toGatewayMessages(history: ChatMsg[]): GatewayMessage[] {
  const out: GatewayMessage[] = [];
  for (const m of history) {
    if (m.role !== "user" && m.role !== "assistant") continue;
    const text = typeof m.content === "string" ? m.content.trim() : "";
    if (!text) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) {
      // Merge consecutive same-role messages to satisfy alternation rule.
      last.content = `${last.content}\n\n${text}`;
    } else {
      out.push({ role: m.role, content: text });
    }
  }
  return out;
}

// Build the "what the agent already knows about this business" block from the
// user's saved business memory + profile, so it doesn't re-ask every campaign.
function buildMemoryBlock(profile: any): string {
  const m = (profile?.business_memory ?? {}) as Record<string, string>;
  const lines: string[] = [];
  const add = (label: string, v?: string | null) => {
    if (v && String(v).trim()) lines.push(`- ${label}: ${String(v).trim()}`);
  };
  add("Sender name", profile?.sender_name);
  add("Company website", profile?.company_website);
  add("What they sell", m.product || profile?.company_description);
  add("Ideal customer (ICP)", m.icp);
  add("Value proposition", m.value_prop);
  add("Preferred tone", m.tone);
  add("Target audience", m.audience);
  add("Common pain points", m.pains);
  if (lines.length === 0) return "";
  return `\n\n---\nWHAT YOU ALREADY KNOW ABOUT THIS USER'S BUSINESS (remembered from earlier — do NOT re-ask these; greet them by acknowledging it and only ask to fill genuine gaps or confirm changes):\n${lines.join("\n")}`;
}

// ============ agentChat ============
export const agentChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      sessionId: z.string().uuid().nullable().optional(),
      userMessage: z.string().min(1).max(4000),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    let session: any;
    if (data.sessionId) {
      const { data: s } = await supabase.from("agent_sessions").select("*").eq("id", data.sessionId).single();
      session = s;
    }
    if (!session) {
      const { data: s, error } = await supabase
        .from("agent_sessions")
        .insert({ user_id: userId, status: "gathering", messages: [], brief: {} })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      session = s;
    }

    const history: ChatMsg[] = (session.messages as ChatMsg[]) ?? [];
    history.push({ role: "user", content: data.userMessage });

    const gatewayMessages = toGatewayMessages(history);
    const { data: bizProfile } = await (supabase as any)
      .from("profiles")
      .select("sender_name, company_website, company_description, business_memory")
      .eq("id", userId)
      .maybeSingle();
    const systemPrompt =
      SYSTEM_PROMPT + buildMemoryBlock(bizProfile) + (await getEnabledSkillPrompt(supabase, userId));

    // Give the agent the user's connected MCP tools (if any). When the user has
    // none, mcp.toolDefs is empty and this behaves exactly like before.
    const mcp = await loadMcpToolset(supabase, userId);
    const agentTools = mcp.toolDefs.length
      ? [PROPOSE_TOOL, ...(mcp.toolDefs as GatewayTool[])]
      : [PROPOSE_TOOL];
    const agentSystem = systemPrompt + mcp.promptBlock;

    const ai = mcp.toolDefs.length
      ? await runMcpAgentLoop({ system: agentSystem, messages: gatewayMessages, tools: agentTools, dispatch: mcp.dispatch })
      : await callGateway({ model: MODELS.chat,
          system: agentSystem,
          messages: gatewayMessages,
          tools: agentTools,
          max_tokens: 2500,
        });

    let proposal: any = null;
    let assistantContent: string = ai.text ?? "";
    let newStatus = session.status;

    const TOOL_LEAK_RE = /tool_code|default_api\.|propose_campaign\s*\(|ProposeCampaignBrief|print\s*\(/i;

    if (ai.tool_call && ai.tool_call.name === "propose_campaign") {
      proposal = JSON.parse(ai.tool_call.arguments);
      newStatus = "proposed";
    } else if (!proposal && TOOL_LEAK_RE.test(assistantContent)) {
      // Gemini's OpenAI-compat endpoint sometimes prints the tool call as a
      // ```tool_code print(default_api.propose_campaign(...)) text block instead
      // of a real function call. Force a proper structured proposal and hide the
      // raw code from the chat.
      try {
        const forced = await callGateway({ model: MODELS.chat,
          system: systemPrompt,
          messages: gatewayMessages,
          tools: [PROPOSE_TOOL],
          tool_choice: { type: "function", function: { name: "propose_campaign" } },
          max_tokens: 2500,
        });
        if (forced.tool_call?.name === "propose_campaign") {
          proposal = JSON.parse(forced.tool_call.arguments);
          newStatus = "proposed";
        }
      } catch { /* ignore — handled below */ }
      assistantContent = "";
    }

    // Defensive: never surface raw code / leaked tool calls in the chat.
    assistantContent = assistantContent.replace(/```[\s\S]*?```/g, "").trim();
    if (TOOL_LEAK_RE.test(assistantContent)) assistantContent = "";

    if (proposal && !assistantContent) {
      assistantContent = "All set — I've built your full campaign. Review it on the right and hit Create campaign, or tell me what to change.";
    }

    // Extract quick-reply options + the live plan snapshot the AI appended.
    let options: string[] = [];
    let plan: Record<string, any> | null = null;
    if (!proposal) {
      assistantContent = assistantContent.replace(/^[ \t]*OPTIONS:\s*(\[[\s\S]*?\])[ \t]*$/im, (_full, json) => {
        try {
          const arr = JSON.parse(json);
          if (Array.isArray(arr)) options = arr.map((x: unknown) => String(x)).filter(Boolean).slice(0, 4);
        } catch { /* ignore malformed options */ }
        return "";
      });
      assistantContent = assistantContent.replace(/^[ \t]*PLAN:\s*(\{[\s\S]*?\})[ \t]*$/im, (_full, json) => {
        try {
          const obj = JSON.parse(json);
          if (obj && typeof obj === "object") plan = obj;
        } catch { /* ignore malformed plan */ }
        return "";
      });
      assistantContent = assistantContent.trim();
    }

    // If the model produced no actual message (often it only emitted a PLAN line),
    // it's usually out of things to ask. Don't show an empty "..." bubble — once
    // there have been a few exchanges, force the proposal; otherwise nudge.
    if (!proposal && !assistantContent) {
      const userTurns = history.filter((m: any) => m.role === "user").length;
      if (userTurns >= 3) {
        try {
          const forced = await callGateway({ model: MODELS.chat,
            system: systemPrompt,
            messages: gatewayMessages,
            tools: [PROPOSE_TOOL],
            tool_choice: { type: "function", function: { name: "propose_campaign" } },
            max_tokens: 2500,
          });
          if (forced.tool_call?.name === "propose_campaign") {
            proposal = JSON.parse(forced.tool_call.arguments);
            newStatus = "proposed";
            assistantContent = "All set — I've built your full campaign. Review it on the right and hit Create campaign, or tell me what to change.";
          }
        } catch { /* ignore — fall through to nudge */ }
      }
      if (!proposal && !assistantContent) {
        assistantContent = "Got it — I think I have what I need. Want me to put the full campaign together now, or tweak anything first?";
      }
    }

    history.push({ role: "assistant", content: assistantContent });

    const updates: any = { messages: history, status: newStatus };
    if (proposal) updates.proposal = proposal;

    const { error: upErr } = await supabase.from("agent_sessions").update(updates).eq("id", session.id);
    if (upErr) throw new Error(upErr.message);

    return {
      sessionId: session.id,
      assistantMessage: assistantContent,
      options,
      plan,
      status: newStatus,
      proposal: proposal ?? session.proposal ?? null,
    };
  });

// ============ getAgentSession ============
export const getAgentSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sessionId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: s, error } = await context.supabase
      .from("agent_sessions").select("*").eq("id", data.sessionId).single();
    if (error) throw new Error(error.message);
    return s;
  });

// ============ agentCommitCampaign ============
export const agentCommitCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sessionId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: session, error: sErr } = await supabase
      .from("agent_sessions").select("*").eq("id", data.sessionId).single();
    if (sErr || !session) throw new Error("Session not found");
    if (!session.proposal) throw new Error("No proposal to commit");

    const proposal = session.proposal as any;

    // Create campaign
    const { data: campaign, error: cErr } = await supabase
      .from("campaigns")
      .insert({
        user_id: userId,
        name: proposal.campaign_name,
        status: "draft",
        agent_managed: true,
        agent_brief: proposal.brief,
        daily_send_limit: proposal.brief.daily_send_limit ?? 50,
        schedule_start_hour: proposal.brief.schedule_start_hour ?? 9,
        schedule_end_hour: proposal.brief.schedule_end_hour ?? 17,
        schedule_timezone: proposal.brief.schedule_timezone ?? "UTC",
        // Agent-built campaigns default to Autopilot (auto-runs the pipeline).
        auto_mode: true,
      } as any)
      .select("*").single();
    if (cErr) throw new Error(cErr.message);

    // Create sequences
    const steps = (proposal.steps ?? []).map((s: any, idx: number) => ({
      campaign_id: campaign.id,
      user_id: userId,
      step_order: idx,
      delay_days: s.delay_days ?? (idx === 0 ? 0 : 3),
      subject: s.subject ?? "",
      body: s.body ?? "",
    }));

    if (steps.length) {
      const { error: seqErr } = await supabase.from("sequences").insert(steps);
      if (seqErr) throw new Error(seqErr.message);
    }

    // Remember this business for next time — merge the brief into business_memory.
    try {
      const brief = (proposal.brief ?? {}) as Record<string, any>;
      const memUpdate: Record<string, string> = {};
      if (brief.icp) memUpdate.icp = String(brief.icp);
      if (brief.value_prop) memUpdate.value_prop = String(brief.value_prop);
      if (brief.tone) memUpdate.tone = String(brief.tone);
      if (brief.product) memUpdate.product = String(brief.product);
      if (brief.audience) memUpdate.audience = String(brief.audience);
      if (Object.keys(memUpdate).length) {
        const { data: prof } = await (supabase as any)
          .from("profiles").select("business_memory").eq("id", userId).maybeSingle();
        const merged = { ...((prof?.business_memory ?? {}) as Record<string, string>), ...memUpdate };
        await (supabase as any).from("profiles").update({ business_memory: merged }).eq("id", userId);
      }
    } catch { /* non-fatal — memory is best-effort */ }

    await supabase.from("agent_sessions")
      .update({ status: "committed", campaign_id: campaign.id })
      .eq("id", session.id);

    return { campaignId: campaign.id };
  });

// ============ classifyAndDraftReply ============
const REPLY_SYSTEM = `You are an expert sales reply analyst. You will receive an inbound reply to a cold outreach email.
Your job: classify the reply AND draft a high-quality, context-aware response.

Categories (pick exactly ONE):
- interested → wants to learn more, book a call, asks pricing positively
- not_interested → polite no, "not now", "no thanks"
- question → asks a specific question before deciding
- ooo → out-of-office auto-reply
- unsubscribe → asks to be removed, "stop emailing me"
- other → anything else

DRAFT RULES:
- Match original campaign tone
- Be warm, concise (60-100 words)
- For 'interested': suggest concrete next step (calendar link placeholder {{calendar_link}} or specific time)
- For 'question': answer it confidently if context allows, else acknowledge + ask for clarification
- For 'ooo': do NOT draft a reply (set draft_subject="" and draft_body=""), but still classify
- For 'unsubscribe': draft a brief polite confirmation
- For 'not_interested': brief thank-you, leave door open
- Subject: prefix with "Re: " + original subject (or shorten if too long)
- Plain text, no markdown

Call the classify_and_draft tool with your output.`;

const REPLY_TOOL: GatewayTool = {
  type: "function",
  function: {
    name: "classify_and_draft",
    description: "Classify reply and draft response",
    parameters: {
      type: "object",
      properties: {
        category: { type: "string", enum: ["interested", "not_interested", "question", "ooo", "unsubscribe", "other"] },
        confidence: { type: "number", minimum: 0, maximum: 1 },
        reasoning: { type: "string", description: "1 sentence on why this category" },
        draft_subject: { type: "string" },
        draft_body: { type: "string" },
      },
      required: ["category", "confidence", "reasoning", "draft_subject", "draft_body"],
    },
  },
};

export const classifyAndDraftReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    inboundSubject: z.string(),
    inboundBody: z.string(),
    originalSubject: z.string().optional().default(""),
    originalBody: z.string().optional().default(""),
    campaignTone: z.string().optional().default("professional"),
    campaignId: z.string().uuid().nullable().optional(),
    leadId: z.string().uuid().nullable().optional(),
    emailId: z.string().uuid().nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const userMsg = `ORIGINAL OUTREACH:
Subject: ${data.originalSubject}
${data.originalBody}

INBOUND REPLY:
Subject: ${data.inboundSubject}
${data.inboundBody}

Tone to match: ${data.campaignTone}`;

    const args = await callGatewayTool<any>({
      system: REPLY_SYSTEM,
      user: userMsg,
      tool: REPLY_TOOL,
      max_tokens: 1500,
    });

    const { data: row, error } = await context.supabase.from("reply_drafts").insert({
      user_id: context.userId,
      campaign_id: data.campaignId ?? null,
      lead_id: data.leadId ?? null,
      email_id: data.emailId ?? null,
      category: args.category,
      confidence: args.confidence,
      reasoning: args.reasoning,
      inbound_subject: data.inboundSubject,
      inbound_body: data.inboundBody,
      draft_subject: args.draft_subject,
      draft_body: args.draft_body,
      status: "pending",
    }).select("*").single();

    if (error) throw new Error(error.message);
    return row;
  });

// ============ updateDraft / approve / dismiss ============
export const updateDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid(),
    draft_subject: z.string().optional(),
    draft_body: z.string().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const patch: any = {};
    if (data.draft_subject !== undefined) patch.draft_subject = data.draft_subject;
    if (data.draft_body !== undefined) patch.draft_body = data.draft_body;
    patch.status = "edited";
    const { error } = await context.supabase.from("reply_drafts").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const approveDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;

    // 1. Load draft
    const { data: draft, error: dErr } = await sb
      .from("reply_drafts")
      .select("id, status, draft_subject, draft_body, email_id, lead_id, campaign_id, user_id")
      .eq("id", data.id)
      .maybeSingle();
    if (dErr) throw new Error(dErr.message);
    if (!draft) throw new Error("Draft not found");
    if (draft.status === "sent") throw new Error("Draft already sent");
    if (draft.status === "dismissed") throw new Error("Draft was dismissed");
    if (!draft.draft_body?.trim()) throw new Error("Draft body is empty");
    if (!draft.draft_subject?.trim()) throw new Error("Draft subject is empty");
    if (!draft.email_id) throw new Error("Draft has no original email to reply to");
    if (!draft.lead_id) throw new Error("Draft has no lead to reply to");

    // 2. Load original email (for inbox, thread, message-id, original subject)
    const { data: origEmail, error: eErr } = await sb
      .from("emails")
      .select("id, inbox_id, message_id, thread_id, subject, campaign_id")
      .eq("id", draft.email_id)
      .maybeSingle();
    if (eErr) throw new Error(eErr.message);
    if (!origEmail) throw new Error("Original email not found");
    if (!origEmail.inbox_id) throw new Error("Original email has no inbox");

    // 3. Load lead
    const { data: lead, error: lErr } = await sb
      .from("leads")
      .select("id, email, first_name, last_name")
      .eq("id", draft.lead_id)
      .maybeSingle();
    if (lErr) throw new Error(lErr.message);
    if (!lead?.email) throw new Error("Lead has no email address");

    // 4. Suppression check
    const { data: supp } = await sb
      .from("suppressions")
      .select("id")
      .eq("email", lead.email)
      .limit(1)
      .maybeSingle();
    if (supp) throw new Error(`${lead.email} is on the suppression list — cannot reply`);

    // 5. Load inbox (must be active)
    const { data: inbox, error: iErr } = await sb
      .from("inboxes")
      .select("id, provider, email, display_name, status, smtp_host, smtp_port, smtp_user, smtp_password_encrypted, smtp_secure, oauth_access_token_encrypted, oauth_refresh_token_encrypted, oauth_expires_at")
      .eq("id", origEmail.inbox_id)
      .maybeSingle();
    if (iErr) throw new Error(iErr.message);
    if (!inbox) throw new Error("Sending inbox not found");
    if (inbox.status !== "active") throw new Error(`Inbox ${inbox.email} is not active (${inbox.status})`);

    // 6. Build appUrl + tokens
    const req = getRequest();
    const appUrl = (() => {
      try { const u = new URL(req.url); return `${u.protocol}//${u.host}`; }
      catch { return "https://sendlyio.com"; }
    })();

    // get-or-create unsubscribe token
    const { data: existingTok } = await sb
      .from("unsubscribe_tokens")
      .select("token")
      .eq("email", lead.email)
      .eq("user_id", draft.user_id)
      .maybeSingle();
    let unsubscribeToken = existingTok?.token as string | undefined;
    if (!unsubscribeToken) {
      unsubscribeToken = secureToken(32);
      await sb.from("unsubscribe_tokens").insert({
        email: lead.email,
        user_id: draft.user_id,
        campaign_id: draft.campaign_id,
        lead_id: draft.lead_id,
        token: unsubscribeToken,
      });
    }
    const trackingToken = secureToken(32);

    const replyHeader = origEmail.message_id ? `<${origEmail.message_id}>` : null;

    const sendArgs = {
      toEmail: lead.email,
      toName: [lead.first_name, lead.last_name].filter(Boolean).join(" ") || null,
      subject: draft.draft_subject,
      body: draft.draft_body,
      trackingToken,
      unsubscribeToken,
      appUrl,
      inReplyTo: replyHeader,
      references: replyHeader,
    };

    // 7. Send
    let sendResult: { messageId: string; threadId: string };
    try {
      if (inbox.provider === "gmail") {
        sendResult = await sendViaGmail(inbox as any, sendArgs);
      } else if (inbox.provider === "smtp") {
        sendResult = await sendViaSmtp(inbox as any, sendArgs);
      } else {
        throw new Error(`Unsupported inbox provider: ${inbox.provider}`);
      }
    } catch (sendErr) {
      const msg = sendErr instanceof Error ? sendErr.message : String(sendErr);
      throw new Error(`Send failed: ${msg}`);
    }

    // 8. Log as an emails row (manual reply marker: step_order = -1)
    await sb.from("emails").insert({
      user_id: draft.user_id,
      campaign_id: draft.campaign_id,
      lead_id: draft.lead_id,
      inbox_id: inbox.id,
      step_order: -1,
      status: "sent",
      subject: draft.draft_subject,
      body: draft.draft_body,
      message_id: sendResult.messageId,
      thread_id: sendResult.threadId ?? origEmail.thread_id ?? null,
      tracking_token: trackingToken,
      sent_at: new Date().toISOString(),
      scheduled_at: new Date().toISOString(),
    });

    // 9. Bump inbox daily counter (service-role: RPC is locked to service_role)
    await supabaseAdmin.rpc("increment_inbox_send_count", { _inbox_id: inbox.id });

    // 10. Mark draft sent
    const { error: updErr } = await sb
      .from("reply_drafts")
      .update({ status: "sent", sent_at: new Date().toISOString() })
      .eq("id", data.id);
    if (updErr) throw new Error(updErr.message);

    return { ok: true, messageId: sendResult.messageId };
  });

export const dismissDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("reply_drafts")
      .update({ status: "dismissed" }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ seedSampleReply (dev helper to test classifier without real inbound) ============
export const seedSampleReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    inboundSubject: z.string(),
    inboundBody: z.string(),
    campaignId: z.string().uuid().nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    // Pull campaign tone if available
    let tone = "professional";
    let originalSubject = "";
    let originalBody = "";
    if (data.campaignId) {
      const { data: c } = await context.supabase.from("campaigns")
        .select("agent_brief").eq("id", data.campaignId).maybeSingle();
      if (c?.agent_brief && typeof c.agent_brief === "object" && (c.agent_brief as any).tone) {
        tone = (c.agent_brief as any).tone;
      }
      const { data: seq } = await context.supabase.from("sequences")
        .select("subject, body").eq("campaign_id", data.campaignId).order("step_order").limit(1).maybeSingle();
      if (seq) { originalSubject = seq.subject ?? ""; originalBody = seq.body ?? ""; }
    }
    return { tone, originalSubject, originalBody };
  });
