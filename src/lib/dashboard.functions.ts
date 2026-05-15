import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getDashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const since30 = new Date();
    since30.setDate(since30.getDate() - 30);
    const sinceIso = since30.toISOString();

    const [
      { count: emailsSent },
      { count: opens },
      { count: replies },
      { count: activeInboxes },
      { count: totalLeads },
      { count: activeCampaigns },
      { data: recentEmails },
    ] = await Promise.all([
      supabase.from("emails").select("id", { count: "exact", head: true })
        .eq("user_id", userId).not("sent_at", "is", null).gte("sent_at", sinceIso),
      supabase.from("emails").select("id", { count: "exact", head: true })
        .eq("user_id", userId).not("opened_at", "is", null).gte("sent_at", sinceIso),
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
    ]);

    const sent = emailsSent ?? 0;
    const openRate = sent > 0 ? Math.round(((opens ?? 0) / sent) * 100) : 0;
    const replyRate = sent > 0 ? Math.round(((replies ?? 0) / sent) * 100) : 0;

    return {
      emailsSent: sent,
      openRate,
      replyRate,
      replies: replies ?? 0,
      activeInboxes: activeInboxes ?? 0,
      totalLeads: totalLeads ?? 0,
      activeCampaigns: activeCampaigns ?? 0,
      recentEmails: recentEmails ?? [],
    };
  });
