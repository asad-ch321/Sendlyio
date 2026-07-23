import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { secureToken } from "@/lib/secure-token";

function randomToken(): string {
  return secureToken(32);
}

/**
 * Enforce the active-campaigns limit from the user's current plan.
 * Throws if activating this campaign would exceed the limit.
 * Idempotent: if `campaignId` itself is already active, no error.
 */
async function assertActiveCampaignAllowed(
  supabase: any,
  userId: string,
  campaignId: string,
): Promise<void> {
  // Default plan if no subscription row exists
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_id, status")
    .eq("user_id", userId)
    .maybeSingle();
  const planId = sub?.plan_id ?? "trial";

  const { data: plan } = await supabase
    .from("plans")
    .select("active_campaigns_limit, name")
    .eq("id", planId)
    .maybeSingle();

  // NULL = unlimited
  const limit = plan?.active_campaigns_limit;
  if (limit === null || limit === undefined) return;

  const { count } = await supabase
    .from("campaigns")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "active")
    .neq("id", campaignId);

  if ((count ?? 0) >= limit) {
    throw new Error(
      `Your ${plan?.name ?? "current"} plan allows ${limit} active campaign${limit === 1 ? "" : "s"}. Pause an existing campaign or upgrade to activate this one.`,
    );
  }
}

// Compute next datetime that falls within campaign's allowed window/days, in UTC.
function isAllowedSlot(
  d: Date,
  tz: string,
  startHour: number,
  endHour: number,
  days: number[],
): boolean {
  // Get day-of-week + hour in the target timezone.
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    hour: "numeric",
    hour12: false,
  });
  const parts = fmt.formatToParts(d);
  const wkMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const wk = wkMap[parts.find((p) => p.type === "weekday")?.value ?? "Sun"] ?? 0;
  const hr = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  if (!days.includes(wk)) return false;
  if (hr < startHour || hr >= endHour) return false;
  return true;
}

function advanceToNextSlot(
  from: Date,
  tz: string,
  startHour: number,
  endHour: number,
  days: number[],
): Date {
  const d = new Date(from);
  // Try minute-by-minute up to 14 days; cheap enough for scheduling.
  for (let i = 0; i < 14 * 24 * 60; i++) {
    if (isAllowedSlot(d, tz, startHour, endHour, days)) return d;
    d.setUTCMinutes(d.getUTCMinutes() + 1);
  }
  return d;
}

export const launchCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ campaignId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await assertActiveCampaignAllowed(supabase, userId, data.campaignId);

    const { data: campaign, error: cErr } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", data.campaignId)
      .eq("user_id", userId)
      .single();
    if (cErr || !campaign) throw new Error(cErr?.message ?? "Campaign not found");

    const inboxIds = (campaign.inbox_ids ?? []) as string[];
    if (inboxIds.length === 0) throw new Error("Add at least one inbox to the campaign");

    const { data: inboxes } = await supabase
      .from("inboxes")
      .select("id, daily_limit, health_score, status")
      .in("id", inboxIds)
      .eq("user_id", userId);

    // Self-heal stale references: an inbox the campaign points at may have been
    // deleted (and possibly reconnected under a new id). Prune the dead ids so the
    // campaign stops failing on a missing inbox, and give the user an actionable error.
    const foundIds = new Set((inboxes ?? []).map((i: { id: string }) => i.id));
    const staleIds = inboxIds.filter((id) => !foundIds.has(id));
    if (staleIds.length > 0) {
      const pruned = inboxIds.filter((id) => foundIds.has(id));
      await supabase
        .from("campaigns")
        .update({ inbox_ids: pruned })
        .eq("id", data.campaignId)
        .eq("user_id", userId);
    }

    const activeInboxes = (inboxes ?? []).filter((i) => i.status === "active");
    if (activeInboxes.length === 0) {
      throw new Error(
        staleIds.length > 0
          ? "The inbox selected for this campaign is no longer connected. Open Inbox readiness, select a connected inbox, then launch again."
          : "No active inboxes available",
      );
    }

    // Smart pacing: effective daily capacity across all inboxes weighted by health.
    const totalDaily = activeInboxes.reduce(
      (sum, i) => sum + Math.max(1, Math.floor((i.daily_limit ?? 50) * ((i.health_score ?? 100) / 100))),
      0,
    );
    const dailyCap = Math.min(campaign.daily_send_limit ?? totalDaily, totalDaily);

    // Pick approved emails not yet scheduled (status='draft' approved by approval gate).
    // Approval is stored on emails.status='approved'.
    // Only schedule the FIRST step (step_order=0). Follow-ups are scheduled
    // automatically after each step sends successfully.
    const { data: pending, error: eErr } = await supabase
      .from("emails")
      .select("id, lead_id")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .eq("status", "approved")
      .eq("step_order", 0)
      .is("scheduled_at", null);
    if (eErr) throw new Error(eErr.message);

    const tz = campaign.schedule_timezone ?? "UTC";
    const startHour = campaign.schedule_start_hour ?? 9;
    const endHour = campaign.schedule_end_hour ?? 17;
    const days = (campaign.schedule_days ?? [1, 2, 3, 4, 5]) as number[];
    const windowMinutes = Math.max(60, (endHour - startHour) * 60);

    let cursor = advanceToNextSlot(new Date(), tz, startHour, endHour, days);
    let inboxIdx = 0;
    let scheduledToday = 0;
    let dayKey = cursor.toISOString().slice(0, 10);

    const updates: Array<{ id: string; scheduled_at: string; inbox_id: string; tracking_token: string }> = [];

    for (const email of pending ?? []) {
      // If hit daily cap, jump to next allowed day.
      if (scheduledToday >= dailyCap) {
        cursor = advanceToNextSlot(
          new Date(cursor.getTime() + 16 * 60 * 60 * 1000),
          tz, startHour, endHour, days,
        );
        scheduledToday = 0;
        dayKey = cursor.toISOString().slice(0, 10);
      }

      // Inbox round-robin
      const inbox = activeInboxes[inboxIdx % activeInboxes.length];
      inboxIdx++;

      // Gap between sends with ±20% jitter
      const gapMin = Math.max(1, Math.floor(windowMinutes / Math.max(1, dailyCap)));
      const jitter = (Math.random() * 0.4 - 0.2) * gapMin;
      const sendAt = new Date(cursor);
      updates.push({
        id: email.id,
        scheduled_at: sendAt.toISOString(),
        inbox_id: inbox.id,
        tracking_token: randomToken(),
      });

      cursor = new Date(cursor.getTime() + (gapMin + jitter) * 60_000);
      scheduledToday++;

      // If cursor left the window, advance.
      if (!isAllowedSlot(cursor, tz, startHour, endHour, days)) {
        cursor = advanceToNextSlot(cursor, tz, startHour, endHour, days);
        const newDay = cursor.toISOString().slice(0, 10);
        if (newDay !== dayKey) {
          scheduledToday = 0;
          dayKey = newDay;
        }
      }
    }

    // Apply updates in batches; supabase has no bulk update by id, so use upsert.
    for (const u of updates) {
      await supabase
        .from("emails")
        .update({
          scheduled_at: u.scheduled_at,
          inbox_id: u.inbox_id,
          tracking_token: u.tracking_token,
          status: "queued",
        })
        .eq("id", u.id);
    }

    await supabase
      .from("campaigns")
      .update({ status: "active" })
      .eq("id", data.campaignId);

    return { scheduled: updates.length };
  });

export const pauseCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ campaignId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("campaigns")
      .update({ status: "paused" })
      .eq("id", data.campaignId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const resumeCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ campaignId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertActiveCampaignAllowed(context.supabase, context.userId, data.campaignId);
    const { error } = await context.supabase
      .from("campaigns")
      .update({ status: "active" })
      .eq("id", data.campaignId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const getCampaignSendStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ campaignId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const counts: Record<string, number> = { queued: 0, sent: 0, failed: 0, approved: 0, stopped: 0 };
    for (const status of ["queued", "sent", "failed", "approved", "stopped"] as const) {
      const { count } = await supabase
        .from("emails")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", data.campaignId)
        .eq("user_id", userId)
        .eq("status", status);
      counts[status] = count ?? 0;
    }
    const { count: replied } = await supabase
      .from("inbound_replies")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId);
    const { data: next } = await supabase
      .from("emails")
      .select("scheduled_at")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .eq("status", "queued")
      .order("scheduled_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    return { ...counts, replied: replied ?? 0, nextSendAt: next?.scheduled_at ?? null };
  });
