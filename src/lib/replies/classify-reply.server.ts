// Server-side classifier + drafter for inbound replies. Used by the cron path
// (check-replies) where we don't have a user session — runs with supabaseAdmin.
import type { SupabaseClient } from "@supabase/supabase-js";
import { callGatewayTool, MODELS, type GatewayTool } from "@/lib/ai/gateway.server";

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
};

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
  if (!process.env.AI_GATEWAY_API_KEY) {
    console.error("classifyAndDraftInbound: AI_GATEWAY_API_KEY missing");
    return null;
  }

  const userMsg = `ORIGINAL OUTREACH:
Subject: ${args.originalSubject ?? ""}
${args.originalBody ?? ""}

INBOUND REPLY:
Subject: ${args.inboundSubject}
${args.inboundBody}

Tone to match: ${args.campaignTone ?? "professional"}`;

  let parsed: any;
  try {
    parsed = await callGatewayTool({
      model: MODELS.batch,
      system: REPLY_SYSTEM,
      user: userMsg,
      tool: REPLY_TOOL,
      max_tokens: 1500,
    });
  } catch (e: any) {
    console.error("classifyAndDraftInbound: AI gateway failed", e?.message ?? e);
    return null;
  }

  await supabase
    .from("inbound_replies")
    .update({
      classification: parsed.category,
      classification_reason: parsed.reasoning,
      classified_at: new Date().toISOString(),
    })
    .eq("id", args.inboundReplyId);

  // Lead temperature from the reply: interested/question → hot, not_interested → lost,
  // unsubscribe → Excluded Contacts. (ooo/other leave it unchanged.)
  if (args.leadId) {
    const db = supabase as any;
    if (parsed.category === "interested" || parsed.category === "question") {
      await db.from("leads").update({ temperature: "hot" }).eq("id", args.leadId);
    } else if (parsed.category === "not_interested") {
      await db.from("leads").update({ temperature: "lost" }).eq("id", args.leadId);
    } else if (parsed.category === "unsubscribe") {
      await db.from("leads").update({ excluded: true }).eq("id", args.leadId);
      // mirror the lead's email into Excluded Contacts (suppressions), deduped
      const { data: leadRow } = await db.from("leads").select("email").eq("id", args.leadId).maybeSingle();
      const email = leadRow?.email as string | undefined;
      if (email) {
        const { data: ex } = await db.from("suppressions").select("id").eq("user_id", args.userId).eq("email", email).maybeSingle();
        if (!ex) {
          await db.from("suppressions").insert({
            user_id: args.userId, email, reason: "Unsubscribed (reply)", campaign_id: args.campaignId ?? null,
          });
        }
      }
    }
  }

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
    } catch (e) {
      console.error("notify reply failed", e);
    }
  }

  // Push the lead to HubSpot CRM if the user syncs this reply category.
  // Best-effort; syncReplyToHubspot itself no-ops when HubSpot isn't connected
  // or the category isn't in the user's sync list.
  if (args.leadId && ["interested", "question", "not_interested"].includes(parsed.category)) {
    try {
      const db = supabase as any;
      const { data: lead } = await db
        .from("leads")
        .select("email, first_name, last_name, company, title")
        .eq("id", args.leadId)
        .maybeSingle();
      if (lead?.email) {
        const { syncReplyToHubspot } = await import("@/lib/hubspot.server");
        await syncReplyToHubspot(args.userId, {
          email: lead.email,
          firstName: lead.first_name,
          lastName: lead.last_name,
          company: lead.company,
          title: lead.title,
          category: parsed.category,
          inboundSubject: args.inboundSubject,
          inboundBody: args.inboundBody,
        });
      }
    } catch (e) {
      console.error("hubspot sync failed", e);
    }
  }

  return { category: parsed.category, confidence: parsed.confidence };
}
