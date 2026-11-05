import { breakdownHasData } from "@/lib/health/score";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CampaignInput = z.object({ campaignId: z.string().uuid() });
const UpdateInput = z.object({
  campaignId: z.string().uuid(),
  inboxIds: z.array(z.string().uuid()).max(50),
});

export type ReadyInbox = {
  id: string;
  email: string;
  display_name: string | null;
  provider: string;
  status: string;
  daily_limit: number;
  sent_today: number;
  health_score: number;
  /** False until the inbox has sent email recently — score is not measured yet. */
  health_measured: boolean;
  warmup_status: string | null;
  selected: boolean;
};

export type InboxReadinessResponse = {
  inboxes: ReadyInbox[];
  selectedIds: string[];
  approvedEmailCount: number;
  totalDailyCapacity: number;
  remainingDailyCapacity: number;
};

export const listInboxesForCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CampaignInput.parse(d))
  .handler(async ({ data, context }): Promise<InboxReadinessResponse> => {
    const { supabase, userId } = context;

    const [{ data: camp, error: campErr }, { data: inboxes, error: inboxErr }, { count: approvedCount }] =
      await Promise.all([
        supabase
          .from("campaigns")
          .select("inbox_ids")
          .eq("id", data.campaignId)
          .eq("user_id", userId)
          .single(),
        supabase
          .from("inboxes")
          .select(
            "id, email, display_name, provider, status, daily_limit, sent_today, health_score, health_breakdown, warmup_status",
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        supabase
          .from("emails")
          .select("id", { count: "exact", head: true })
          .eq("campaign_id", data.campaignId)
          .eq("user_id", userId)
          .eq("status", "approved"),
      ]);

    if (campErr || !camp) throw new Error("Campaign not found");
    if (inboxErr) throw new Error(inboxErr.message);

    // Only keep ids that still point at an existing inbox. A campaign can hold a
    // stale id after the inbox was deleted/reconnected; surfacing it would show the
    // campaign as "having a selected inbox" while nothing is actually usable.
    const existingIds = new Set((inboxes ?? []).map((i: { id: string }) => i.id));
    const selectedIds = ((camp.inbox_ids ?? []) as string[]).filter((id) => existingIds.has(id));
    const selectedSet = new Set(selectedIds);

    const rows: ReadyInbox[] = (inboxes ?? []).map((i) => ({
      id: i.id,
      email: i.email,
      display_name: i.display_name,
      provider: i.provider,
      status: i.status,
      daily_limit: i.daily_limit,
      sent_today: i.sent_today,
      health_score: i.health_score,
      health_measured: breakdownHasData(i.health_breakdown),
      warmup_status: i.warmup_status,
      selected: selectedSet.has(i.id),
    }));

    const selectedReady = rows.filter((r) => r.selected);
    const totalDailyCapacity = selectedReady.reduce((s, r) => s + r.daily_limit, 0);
    const remainingDailyCapacity = selectedReady.reduce(
      (s, r) => s + Math.max(r.daily_limit - r.sent_today, 0),
      0,
    );

    return {
      inboxes: rows,
      selectedIds,
      approvedEmailCount: approvedCount ?? 0,
      totalDailyCapacity,
      remainingDailyCapacity,
    };
  });

export const updateCampaignInboxes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => UpdateInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Verify all inboxes belong to user
    if (data.inboxIds.length > 0) {
      const { data: owned, error } = await supabase
        .from("inboxes")
        .select("id")
        .eq("user_id", userId)
        .in("id", data.inboxIds);
      if (error) throw new Error(error.message);
      if ((owned ?? []).length !== data.inboxIds.length) {
        throw new Error("One or more inboxes not found");
      }
    }

    const { error } = await supabase
      .from("campaigns")
      .update({ inbox_ids: data.inboxIds })
      .eq("id", data.campaignId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
