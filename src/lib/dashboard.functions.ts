import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { breakdownHasData } from "@/lib/health/score";

export const getDashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const since30 = new Date();
    since30.setDate(since30.getDate() - 30);
    const sinceIso = since30.toISOString();

    const [
      { count: emailsSent },
      { count: replies },
      { count: activeInboxes },
      { count: totalLeads },
      { count: activeCampaigns },
      { data: recentEmails },
      { data: inboxHealthRows },
    ] = await Promise.all([
      supabase.from("emails").select("id", { count: "exact", head: true })
        .eq("user_id", userId).not("sent_at", "is", null).gte("sent_at", sinceIso),
      supabase.from("emails").select("id", { count: "exact", head: true })
        .eq("user_id", userId).not("replied_at", "is", null).gte("sent_at", sinceIso),
      supabase.from("inboxes").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("status", "active"),
      supabase.from("leads").select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      supabase.from("campaigns").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("status", "active"),
      supabase.from("emails").select("id, subject, status, sent_at, opened_at, replied_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(5),
      supabase.from("inboxes").select("health_score, health_breakdown, status")
        .eq("user_id", userId).neq("status", "disconnected"),
    ]);

    const sent = emailsSent ?? 0;
    const replyRate = sent > 0 ? Math.round(((replies ?? 0) / sent) * 100) : 0;

    const healthRows = inboxHealthRows ?? [];
    // Only inboxes that have actually sent recently have a measured score.
    const measured = healthRows.filter((i) => breakdownHasData(i.health_breakdown));
    const avgHealthScore: number | null = measured.length
      ? Math.round(measured.reduce((s, i) => s + (i.health_score ?? 100), 0) / measured.length)
      : null;
    const atRiskInboxes = healthRows.filter(
      (i) => i.status === "paused" || (breakdownHasData(i.health_breakdown) && (i.health_score ?? 100) < 50),
    ).length;

    return {
      emailsSent: sent,
      replyRate,
      replies: replies ?? 0,
      activeInboxes: activeInboxes ?? 0,
      totalLeads: totalLeads ?? 0,
      activeCampaigns: activeCampaigns ?? 0,
      recentEmails: recentEmails ?? [],
      avgHealthScore,
      atRiskInboxes,
    };
  });

// ============ getAnalytics ============
import { z } from "zod";

export const getAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      rangeDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
      campaignId: z.string().uuid().nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const since = new Date(Date.now() - data.rangeDays * 86400000);
    const sinceIso = since.toISOString();

    // Base filter helper
    const applyCampaign = <T extends { eq: (...a: any[]) => any }>(q: T) =>
      data.campaignId ? q.eq("campaign_id", data.campaignId) : q;

    // Paginate emails in window to compute aggregates (RLS scopes by user)
    type EmailRow = {
      id: string;
      campaign_id: string | null;
      inbox_id: string | null;
      step_order: number;
      sent_at: string | null;
      opened_at: string | null;
      replied_at: string | null;
      bounced_at: string | null;
      created_at: string;
    };
    const emails: EmailRow[] = [];
    const PAGE = 1000;
    let from = 0;
    // hard ceiling 20k rows / call
    for (let i = 0; i < 20; i++) {
      let q = supabase
        .from("emails")
        .select("id, campaign_id, inbox_id, step_order, sent_at, opened_at, replied_at, bounced_at, created_at")
        .eq("user_id", userId)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: true })
        .range(from, from + PAGE - 1);
      q = applyCampaign(q as any);
      const { data: rows, error } = await q;
      if (error) throw new Error(error.message);
      const batch = (rows ?? []) as EmailRow[];
      emails.push(...batch);
      if (batch.length < PAGE) break;
      from += PAGE;
    }

    // Totals
    const sent = emails.filter((e) => e.sent_at).length;
    const opened = emails.filter((e) => e.opened_at).length;
    const replied = emails.filter((e) => e.replied_at).length;
    const bounced = emails.filter((e) => e.bounced_at).length;

    // Daily series
    const buckets: Record<string, { date: string; sent: number; opened: number; replied: number }> = {};
    for (let i = data.rangeDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      buckets[key] = { date: key.slice(5), sent: 0, opened: 0, replied: 0 };
    }
    for (const e of emails) {
      if (e.sent_at) { const k = e.sent_at.slice(0, 10); if (buckets[k]) buckets[k].sent++; }
      if (e.opened_at) { const k = e.opened_at.slice(0, 10); if (buckets[k]) buckets[k].opened++; }
      if (e.replied_at) { const k = e.replied_at.slice(0, 10); if (buckets[k]) buckets[k].replied++; }
    }
    const dailySeries = Object.values(buckets);

    // Campaign labels
    const { data: cps } = await supabase
      .from("campaigns")
      .select("id, name")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    const campaignName = new Map((cps ?? []).map((c) => [c.id as string, c.name as string]));

    // Top campaigns
    const cMap = new Map<string | null, { name: string; sent: number; opened: number; replied: number }>();
    for (const e of emails) {
      const id = e.campaign_id;
      const name = id ? campaignName.get(id) ?? "Unknown" : "No campaign";
      const cur = cMap.get(id) ?? { name, sent: 0, opened: 0, replied: 0 };
      if (e.sent_at) cur.sent++;
      if (e.opened_at) cur.opened++;
      if (e.replied_at) cur.replied++;
      cMap.set(id, cur);
    }
    const topCampaigns = Array.from(cMap.values())
      .sort((a, b) => b.sent - a.sent)
      .slice(0, 8);

    // Per-step
    const sMap = new Map<number, { step: number; sent: number; opened: number; replied: number }>();
    for (const e of emails) {
      const step = e.step_order ?? 0;
      const cur = sMap.get(step) ?? { step, sent: 0, opened: 0, replied: 0 };
      if (e.sent_at) cur.sent++;
      if (e.opened_at) cur.opened++;
      if (e.replied_at) cur.replied++;
      sMap.set(step, cur);
    }
    const perStep = Array.from(sMap.values()).sort((a, b) => a.step - b.step);

    // Per-inbox
    const { data: ibs } = await supabase
      .from("inboxes")
      .select("id, email")
      .eq("user_id", userId);
    const inboxLabel = new Map((ibs ?? []).map((i) => [i.id as string, i.email as string]));
    const iMap = new Map<string | null, { inbox: string; sent: number; bounced: number; replied: number }>();
    for (const e of emails) {
      const id = e.inbox_id;
      const label = id ? inboxLabel.get(id) ?? "Unknown" : "Unassigned";
      const cur = iMap.get(id) ?? { inbox: label, sent: 0, bounced: 0, replied: 0 };
      if (e.sent_at) cur.sent++;
      if (e.bounced_at) cur.bounced++;
      if (e.replied_at) cur.replied++;
      iMap.set(id, cur);
    }
    const perInbox = Array.from(iMap.values()).sort((a, b) => b.sent - a.sent);

    // Reply categories from reply_drafts
    let draftsQ = supabase
      .from("reply_drafts")
      .select("category")
      .eq("user_id", userId)
      .gte("created_at", sinceIso);
    if (data.campaignId) draftsQ = draftsQ.eq("campaign_id", data.campaignId);
    const { data: drafts } = await draftsQ;
    const catMap: Record<string, number> = {};
    for (const d of drafts ?? []) {
      const c = (d as any).category ?? "other";
      catMap[c] = (catMap[c] ?? 0) + 1;
    }
    const replyCategories = Object.entries(catMap).map(([category, count]) => ({ category, count }));
    const positiveReplies = catMap["interested"] ?? 0;
    const totalDrafts = (drafts ?? []).length;

    return {
      totals: {
        sent,
        opened,
        replied,
        bounced,
        openRate: sent ? (opened / sent) * 100 : 0,
        replyRate: sent ? (replied / sent) * 100 : 0,
        bounceRate: sent ? (bounced / sent) * 100 : 0,
      },
      dailySeries,
      topCampaigns,
      perStep,
      perInbox,
      replyCategories,
      positiveReplies,
      totalDrafts,
      campaigns: (cps ?? []).map((c) => ({ id: c.id as string, name: c.name as string })),
    };
  });
