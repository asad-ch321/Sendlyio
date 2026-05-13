import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getAdapter, isProviderConfigured, ALL_PROVIDERS } from "./warmup";
import type { WarmupProvider } from "./warmup/types";
import { WarmupNotConfiguredError } from "./warmup/types";

const ProviderEnum = z.enum(["mailreach", "warmup_inbox", "smartlead"]);

// ---------- helpers ----------

function generateMockStats(days: number, base = 20) {
  const out: Array<{
    date: string; sent: number; received: number;
    landed_inbox: number; landed_spam: number; saved_from_spam: number;
    reputation_score: number;
  }> = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const sent = Math.min(base + (days - i) * 2 + Math.floor(Math.random() * 5), 40);
    const received = Math.floor(sent * (0.85 + Math.random() * 0.1));
    const landed_spam = Math.floor(sent * (0.15 - (days - i) * 0.003));
    const landed_inbox = Math.max(received - landed_spam, 0);
    const saved_from_spam = Math.floor(landed_spam * 0.6);
    out.push({
      date: d.toISOString().slice(0, 10),
      sent, received, landed_inbox,
      landed_spam: Math.max(landed_spam, 0),
      saved_from_spam,
      reputation_score: Math.min(60 + (days - i) * 1.2 + Math.floor(Math.random() * 5), 95),
    });
  }
  return out;
}

// ---------- list providers (for settings UI) ----------

export const listWarmupProviders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    return ALL_PROVIDERS.map((id) => ({
      id,
      displayName: getAdapter(id).displayName,
      configured: isProviderConfigured(id),
    }));
  });

// ---------- enable warmup ----------

export const enableWarmup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ inboxId: z.string().uuid(), provider: ProviderEnum, dailyTarget: z.number().int().min(5).max(200).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: inbox, error: e1 } = await supabase
      .from("inboxes").select("*").eq("id", data.inboxId).eq("user_id", userId).single();
    if (e1 || !inbox) throw new Error("Inbox not found");

    let externalId = `mock-${data.inboxId.slice(0, 8)}`;
    if (isProviderConfigured(data.provider)) {
      try {
        const adapter = getAdapter(data.provider);
        const result = await adapter.enrollInbox({
          email: inbox.email,
          dailyTarget: data.dailyTarget ?? 40,
        });
        externalId = result.externalId;
      } catch (err) {
        if (!(err instanceof WarmupNotConfiguredError)) throw err;
      }
    }

    const { error: e2 } = await supabase.from("inboxes").update({
      warmup_provider: data.provider,
      warmup_external_id: externalId,
      warmup_status: "warming",
      warmup_started_at: new Date().toISOString(),
      warmup_daily_target: data.dailyTarget ?? 40,
      warmup_current_volume: 5,
    }).eq("id", data.inboxId);
    if (e2) throw new Error(e2.message);
    return { success: true, mock: !isProviderConfigured(data.provider) };
  });

// ---------- pause / resume / disable ----------

const InboxIdInput = (d: unknown) => z.object({ inboxId: z.string().uuid() }).parse(d);

export const pauseWarmup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(InboxIdInput)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("inboxes")
      .update({ warmup_status: "paused" })
      .eq("id", data.inboxId).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const resumeWarmup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(InboxIdInput)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("inboxes")
      .update({ warmup_status: "warming" })
      .eq("id", data.inboxId).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const disableWarmup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(InboxIdInput)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("inboxes").update({
      warmup_status: "inactive",
      warmup_provider: null,
      warmup_external_id: null,
      warmup_started_at: null,
    }).eq("id", data.inboxId).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

// ---------- update settings ----------

export const updateWarmupSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ inboxId: z.string().uuid(), dailyTarget: z.number().int().min(5).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("inboxes")
      .update({ warmup_daily_target: data.dailyTarget })
      .eq("id", data.inboxId).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

// ---------- overview (all inboxes) ----------

export const getWarmupOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: inboxes, error } = await supabase
      .from("inboxes")
      .select("id, email, display_name, provider, warmup_provider, warmup_status, warmup_daily_target, warmup_current_volume, warmup_reputation_score, warmup_started_at, sent_today")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const list = inboxes ?? [];
    const totalWarming = list.filter((i: any) => i.warmup_status === "warming").length;
    const avgScore = list.length
      ? Math.round(list.reduce((s: number, i: any) => s + (i.warmup_reputation_score ?? 0), 0) / list.length)
      : 0;
    return { inboxes: list, totalWarming, avgScore, total: list.length };
  });

// ---------- inbox detail (chart data) ----------

export const getInboxWarmupDetails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inboxId: z.string().uuid(), days: z.number().int().min(7).max(90).default(30) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: inbox, error: e1 } = await supabase
      .from("inboxes").select("*").eq("id", data.inboxId).eq("user_id", userId).single();
    if (e1 || !inbox) throw new Error("Inbox not found");

    const since = new Date();
    since.setDate(since.getDate() - data.days);
    const { data: stats, error: e2 } = await supabase
      .from("warmup_stats")
      .select("*")
      .eq("inbox_id", data.inboxId)
      .gte("date", since.toISOString().slice(0, 10))
      .order("date", { ascending: true });
    if (e2) throw new Error(e2.message);

    // If no real stats yet, return mock chart data so UI can preview.
    const chartData = (stats && stats.length > 0) ? stats : generateMockStats(data.days);
    const isMock = !stats || stats.length === 0;
    return { inbox, chartData, isMock };
  });
