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

export async function scheduleNextStep(
  supabase: SupabaseClient,
  sent: SentEmail,
  sendResult: { messageId: string; threadId: string },
): Promise<void> {
  if (!sent.campaign_id || !sent.lead_id) return;
  const nextOrder = sent.step_order + 1;

  // Find next-step email row for this lead (created by generation pass).
  const { data: nextRows } = await supabase
    .from("emails")
    .select("id, status, subject, body")
    .eq("campaign_id", sent.campaign_id)
    .eq("lead_id", sent.lead_id)
    .eq("step_order", nextOrder)
    .limit(1);

  const next = nextRows?.[0];
  if (!next) return;

  // Only schedule if currently in a not-yet-scheduled state.
  if (!["draft", "approved"].includes(next.status as string)) return;

  // Look up delay from sequences table; fallback to defaults.
  let delayDays = DEFAULT_DELAYS[nextOrder] ?? 3;
  const { data: seq } = await supabase
    .from("sequences")
    .select("delay_days")
    .eq("campaign_id", sent.campaign_id)
    .eq("step_order", nextOrder)
    .maybeSingle();
  if (seq?.delay_days != null) delayDays = seq.delay_days;

  const scheduledAt = new Date(Date.now() + delayDays * 24 * 60 * 60 * 1000);

  const subject =
    next.subject && next.subject.trim().length > 0
      ? next.subject
      : sent.subject
        ? `Re: ${sent.subject.replace(/^Re:\s*/i, "")}`
        : "Re:";

  await supabase
    .from("emails")
    .update({
      status: "queued",
      scheduled_at: scheduledAt.toISOString(),
      inbox_id: sent.inbox_id, // same inbox for thread continuity
      subject,
      thread_id: sendResult.threadId,
      message_id: null, // will be filled on send
      attempts: 0,
      error_message: null,
    })
    .eq("id", next.id);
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
