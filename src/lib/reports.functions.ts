import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildCampaignReportPdf } from "./reports/pdf-generator.server";

export const generateCampaignReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      campaignId: z.string().uuid(),
      rangeDays: z.number().int().min(1).max(365).default(30),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: campaign, error: cErr } = await supabase
      .from("campaigns")
      .select("id, name")
      .eq("id", data.campaignId)
      .eq("user_id", userId)
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!campaign) throw new Error("Campaign not found");

    const since = new Date(Date.now() - data.rangeDays * 24 * 60 * 60 * 1000).toISOString();

    const { data: emails, error: eErr } = await supabase
      .from("emails")
      .select("id, status, sent_at, opened_at, clicked_at, replied_at, bounced_at, open_count, click_count")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .gte("created_at", since);
    if (eErr) throw new Error(eErr.message);

    const sent = (emails ?? []).filter((e) => e.sent_at).length;
    const opened = (emails ?? []).filter((e) => e.opened_at).length;
    const clicked = (emails ?? []).filter((e) => e.clicked_at).length;
    const replied = (emails ?? []).filter((e) => e.replied_at).length;
    const bounced = (emails ?? []).filter((e) => e.bounced_at).length;
    const delivered = sent - bounced;

    const { count: unsubCount } = await supabase
      .from("email_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("event_type", "unsubscribe")
      .gte("created_at", since);

    const { count: spamCount } = await supabase
      .from("email_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("event_type", "complaint")
      .gte("created_at", since);

    const { data: replies } = await supabase
      .from("inbound_replies")
      .select("from_email, snippet, received_at")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .order("received_at", { ascending: false })
      .limit(5);

    const bounceRate = sent > 0 ? bounced / sent : 0;
    const spamRate = sent > 0 ? (spamCount ?? 0) / sent : 0;
    const healthScore = Math.max(0, Math.round(100 - bounceRate * 400 - spamRate * 5000));

    const pdfBytes = await buildCampaignReportPdf({
      campaignName: campaign.name,
      generatedAt: new Date().toISOString(),
      rangeLabel: `Last ${data.rangeDays} days`,
      totals: {
        sent,
        delivered,
        opened,
        clicked,
        replied,
        bounced,
        unsubscribed: unsubCount ?? 0,
      },
      rates: {
        openRate: sent > 0 ? (opened / sent) * 100 : 0,
        replyRate: sent > 0 ? (replied / sent) * 100 : 0,
        bounceRate: bounceRate * 100,
        clickRate: sent > 0 ? (clicked / sent) * 100 : 0,
      },
      topReplies: (replies ?? []).map((r) => ({
        from: r.from_email ?? "unknown",
        snippet: r.snippet ?? "",
        receivedAt: r.received_at,
      })),
      deliverability: {
        bounceRate,
        spamRate,
        healthScore,
        note:
          bounceRate > 0.05
            ? "Bounce rate is elevated. Verify your list before next launch."
            : spamRate > 0.001
              ? "Spam complaints detected. Review copy and send volume."
              : "Sending reputation looks healthy.",
      },
    });

    const filename = `${data.campaignId}/${Date.now()}.pdf`;
    const { error: upErr } = await supabaseAdmin.storage
      .from("campaign-reports")
      .upload(filename, pdfBytes, { contentType: "application/pdf", upsert: false });
    if (upErr) throw new Error(`Upload failed: ${upErr.message}`);

    const stats = {
      sent, delivered, opened, clicked, replied, bounced,
      unsubscribed: unsubCount ?? 0,
      rangeDays: data.rangeDays,
    };

    const { data: reportRow, error: rErr } = await supabaseAdmin
      .from("campaign_reports")
      .insert({
        user_id: userId,
        campaign_id: data.campaignId,
        storage_path: filename,
        stats,
      })
      .select("id, generated_at, stats, storage_path")
      .single();
    if (rErr) throw new Error(rErr.message);

    return { report: reportRow };
  });

export const listCampaignReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ campaignId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: reports, error } = await supabase
      .from("campaign_reports")
      .select("id, generated_at, stats, storage_path")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .order("generated_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return reports ?? [];
  });

export const getCampaignReportUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ reportId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("campaign_reports")
      .select("storage_path")
      .eq("id", data.reportId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Report not found");
    const { data: signed, error: sErr } = await supabaseAdmin.storage
      .from("campaign-reports")
      .createSignedUrl(row.storage_path, 300);
    if (sErr) throw new Error(sErr.message);
    return { url: signed.signedUrl };
  });
