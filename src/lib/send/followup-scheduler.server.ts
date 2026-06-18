// Schedules the next sequence step for a lead after a send succeeds.
import type { SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_DELAYS: Record<number, number> = { 1: 3, 2: 5, 3: 7 };

type SentEmail = {
  id: string;
  user_id: string;
  campaign_id: string | null;
  lead_id: string | null;
  inbox_id: string | null;
  step_order: number;
  subject: string | null;
  message_id: string | null;
  thread_id: string | null;
};

function followupToken(): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

/**
 * Lazy follow-up scheduling. After a step sends, queue the NEXT planned step as
 * an empty row flagged `needs_generation` — the send worker writes its text
 * just-in-time when it's due (and only if the lead hasn't replied, since a reply
 * sets pending rows to "stopped" so the worker never picks them up).
 */
export async function scheduleNextStep(
  supabase: SupabaseClient,
  sent: SentEmail,
  sendResult: { messageId: string; threadId: string },
): Promise<void> {
  if (!sent.campaign_id || !sent.lead_id) return;
  const nextOrder = sent.step_order + 1;

  // Is there a planned step at nextOrder? (sequences = the campaign's follow-up plan)
  const { data: seq } = await supabase
    .from("sequences")
    .select("delay_days")
    .eq("campaign_id", sent.campaign_id)
    .eq("step_order", nextOrder)
    .maybeSingle();
  if (!seq) return; // no more follow-ups planned → sequence done

  // Don't create a duplicate follow-up if one already exists for this step.
  const { data: existing } = await supabase
    .from("emails")
    .select("id")
    .eq("campaign_id", sent.campaign_id)
    .eq("lead_id", sent.lead_id)
    .eq("step_order", nextOrder)
    .not("status", "in", "(stopped,failed)")
    .limit(1);
  if (existing && existing.length > 0) return;

  const delayDays = seq.delay_days != null ? seq.delay_days : (DEFAULT_DELAYS[nextOrder] ?? 3);
  const scheduledAt = new Date(Date.now() + delayDays * 24 * 60 * 60 * 1000);
  const subject = sent.subject ? `Re: ${sent.subject.replace(/^Re:\s*/i, "")}` : "Re:";

  await supabase.from("emails").insert({
    user_id: sent.user_id,
    campaign_id: sent.campaign_id,
    lead_id: sent.lead_id,
    status: "queued",
    step_order: nextOrder,
    scheduled_at: scheduledAt.toISOString(),
    inbox_id: sent.inbox_id, // same inbox for thread continuity
    subject,
    body: "",
    needs_generation: true,
    thread_id: sendResult.threadId,
    tracking_token: followupToken(),
    attempts: 0,
  } as any);
}

// Stop any pending follow-ups for a lead (called when a reply is detected).
export async function stopFollowupsForLead(
  supabase: SupabaseClient,
  args: { userId: string; campaignId: string; leadId: string },
): Promise<number> {
  const { data, error } = await supabase
    .from("emails")
    .update({ status: "stopped", error_message: "Lead replied" })
    .eq("user_id", args.userId)
    .eq("campaign_id", args.campaignId)
    .eq("lead_id", args.leadId)
    .in("status", ["queued", "draft", "approved"])
    .select("id");
  if (error) {
    console.error("stopFollowupsForLead failed", error);
    return 0;
  }
  return data?.length ?? 0;
}
