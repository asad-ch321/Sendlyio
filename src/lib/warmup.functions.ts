import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const toggleWarmup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ inboxId: z.string().uuid(), enabled: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("inboxes")
      .update({
        warmup_enabled: data.enabled,
        warmup_status: data.enabled ? "active" : "inactive",
        warmup_started_at: data.enabled ? new Date().toISOString() : null,
      })
      .eq("id", data.inboxId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const updateWarmupSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      inboxId: z.string().uuid(),
      daily_target: z.number().int().min(5).max(200),
      current_volume: z.number().int().min(1).max(200),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("inboxes")
      .update({
        warmup_daily_target: data.daily_target,
        warmup_current_volume: data.current_volume,
      })
      .eq("id", data.inboxId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const getWarmupOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inboxId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: inbox, error: ibxErr } = await supabase
      .from("inboxes")
      .select(
        "id, email, display_name, warmup_enabled, warmup_status, warmup_started_at, warmup_daily_target, warmup_current_volume, warmup_reputation_score, warmup_last_sync_at, health_score",
      )
      .eq("id", data.inboxId)
      .eq("user_id", userId)
      .maybeSingle();
    if (ibxErr) throw new Error(ibxErr.message);
    if (!inbox) throw new Error("Inbox not found");

    const { data: stats, error: statErr } = await supabase
      .from("warmup_stats")
      .select("date, sent, received, landed_inbox, landed_spam, saved_from_spam, reputation_score")
      .eq("inbox_id", data.inboxId)
      .order("date", { ascending: false })
      .limit(30);
    if (statErr) throw new Error(statErr.message);

    return { inbox, stats: (stats ?? []).reverse() };
  });
