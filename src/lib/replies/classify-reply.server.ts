// Server-side classifier + drafter for inbound replies. Used by the cron path
// (check-replies) where we don't have a user session — runs with supabaseAdmin.
import type { SupabaseClient } from "@supabase/supabase-js";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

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

const REPLY_TOOLS = [
  {
    type: "function",
    function: {
      name: "classify_and_draft",
      description: "Classify reply and draft response",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["interested", "not_interested", "question", "ooo", "unsubscribe", "other"],
          },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          reasoning: { type: "string" },
          draft_subject: { type: "string" },
          draft_body: { type: "string" },
        },
        required: ["category", "confidence", "reasoning", "draft_subject", "draft_body"],
      },
    },
  },
];

export type ClassifyArgs = {
  userId: string;
  inboundReplyId: string;
  inboundSubject: string;
  inboundBody: string;
  originalSubject?: string | null;
  originalBody?: string | null;
  campaignTone?: string | null;
  campaignId?: string | null;
  leadId?: string | null;
  emailId?: string | null;
};

export async function classifyAndDraftInbound(
  supabase: SupabaseClient,
  args: ClassifyArgs,
): Promise<{ category: string; confidence: number } | null> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) {
    console.error("classifyAndDraftInbound: LOVABLE_API_KEY missing");
    return null;
  }

  const userMsg = `ORIGINAL OUTREACH:
Subject: ${args.originalSubject ?? ""}
${args.originalBody ?? ""}

INBOUND REPLY:
Subject: ${args.inboundSubject}
${args.inboundBody}

Tone to match: ${args.campaignTone ?? "professional"}`;

  let res: Response;
  try {
    res = await fetch(GATEWAY, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: REPLY_SYSTEM },
          { role: "user", content: userMsg },
        ],
        tools: REPLY_TOOLS,
        tool_choice: { type: "function", function: { name: "classify_and_draft" } },
      }),
    });
  } catch (e: any) {
    console.error("classifyAndDraftInbound: gateway fetch failed", e?.message ?? e);
    return null;
  }

  if (!res.ok) {
    console.error(`classifyAndDraftInbound: gateway ${res.status}`);
    return null;
  }

  const json = (await res.json()) as any;
  const tc = json.choices?.[0]?.message?.tool_calls?.[0];
  if (!tc) {
    console.error("classifyAndDraftInbound: no tool_call returned");
    return null;
  }

  let parsed: any;
  try {
    parsed = JSON.parse(tc.function.arguments);
  } catch {
    console.error("classifyAndDraftInbound: invalid tool arguments JSON");
    return null;
  }

  // Update the inbound_replies row with classification.
  await supabase
    .from("inbound_replies")
    .update({
      classification: parsed.category,
      classification_reason: parsed.reasoning,
      classified_at: new Date().toISOString(),
    })
    .eq("id", args.inboundReplyId);

  // Only create a draft row for categories that warrant a human reply.
  const draftWorthy = ["interested", "question", "not_interested", "unsubscribe"].includes(
    parsed.category,
  );
  if (draftWorthy && parsed.draft_body && parsed.draft_subject) {
    await supabase.from("reply_drafts").insert({
      user_id: args.userId,
      campaign_id: args.campaignId ?? null,
      lead_id: args.leadId ?? null,
      email_id: args.emailId ?? null,
      category: parsed.category,
      confidence: parsed.confidence,
      reasoning: parsed.reasoning,
      inbound_subject: args.inboundSubject,
      inbound_body: args.inboundBody,
      draft_subject: parsed.draft_subject,
      draft_body: parsed.draft_body,
      status: "pending",
    });
    try {
      const { notifyUser } = await import("@/lib/notifications.server");
      await notifyUser(args.userId, {
        type: "reply",
        title: `New ${parsed.category} reply`,
        body: args.inboundSubject ?? null,
        link: "/replies",
        severity: parsed.category === "interested" ? "success" : "info",
      });
    } catch (e) { console.error("notify reply failed", e); }
  }

  return { category: parsed.category, confidence: parsed.confidence };
}
