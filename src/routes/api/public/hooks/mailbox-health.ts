import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyCronAuth } from "@/lib/cron-auth.server";

// Daily mailbox health computation + auto-pause on threshold breach.
// Cron: 03:00 UTC daily.

const BOUNCE_PAUSE_THRESHOLD = 0.08;   // 8% bounce rate over rolling window
const SPAM_PAUSE_THRESHOLD = 0.003;    // 0.3% spam complaints
const ROLLING_DAYS = 3;
const MIN_SENT_FOR_PAUSE = 20;         // need a minimum sample size

export const Route = createFileRoute("/api/public/hooks/mailbox-health")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = verifyCronAuth(request);
        if (unauthorized) return unauthorized;
        const today = new Date();
        const todayStr = today.toISOString().slice(0, 10);
        const since = new Date(today.getTime() - 24 * 60 * 60 * 1000).toISOString();
        const rollingSince = new Date(today.getTime() - ROLLING_DAYS * 24 * 60 * 60 * 1000).toISOString();

        const { data: inboxes, error } = await supabaseAdmin
          .from("inboxes")
          .select("id, user_id, email, status, last_error");
        if (error) {
          console.error("mailbox-health: list failed", error);
          return Response.json({ error: error.message }, { status: 500 });
        }

        let processed = 0;
        let paused = 0;

        for (const ibx of inboxes ?? []) {
          try {
            // Last 24h aggregate
            const { data: emails } = await supabaseAdmin
              .from("emails")
              .select("id, status, sent_at, bounced_at, replied_at")
              .eq("inbox_id", ibx.id)
              .gte("sent_at", since);

            const sent = (emails ?? []).filter((e) => e.sent_at).length;
            const bounced = (emails ?? []).filter((e) => e.bounced_at).length;
            const replied = (emails ?? []).filter((e) => e.replied_at).length;
            const delivered = sent - bounced;

            // Spam complaints from email_events
            const { count: spamCount } = await supabaseAdmin
              .from("email_events")
              .select("id", { count: "exact", head: true })
              .eq("user_id", ibx.user_id)
              .eq("event_type", "complaint")
              .gte("created_at", since);

            const bounceRate = sent > 0 ? bounced / sent : 0;
            const replyRate = sent > 0 ? replied / sent : 0;
            const spamRate = sent > 0 ? (spamCount ?? 0) / sent : 0;
            const healthScore = Math.max(
              0,
              Math.round(100 - bounceRate * 400 - spamRate * 5000),
            );

            await supabaseAdmin.from("mailbox_health_log").upsert(
              {
                inbox_id: ibx.id,
                user_id: ibx.user_id,
                date: todayStr,
                sent_count: sent,
                delivered_count: delivered,
                bounced_count: bounced,
                replied_count: replied,
                spam_count: spamCount ?? 0,
                bounce_rate: Number(bounceRate.toFixed(4)),
                reply_rate: Number(replyRate.toFixed(4)),
                spam_rate: Number(spamRate.toFixed(4)),
                health_score: healthScore,
                effective_daily_limit: 50,
              },
              { onConflict: "inbox_id,date" },
            );

            // Rolling-window pause check
            const { data: rolling } = await supabaseAdmin
              .from("mailbox_health_log")
              .select("sent_count, bounced_count, spam_count")
              .eq("inbox_id", ibx.id)
              .gte("date", rollingSince.slice(0, 10));

            const totSent = (rolling ?? []).reduce((s, r) => s + (r.sent_count ?? 0), 0);
            const totBounced = (rolling ?? []).reduce((s, r) => s + (r.bounced_count ?? 0), 0);
            const totSpam = (rolling ?? []).reduce((s, r) => s + (r.spam_count ?? 0), 0);
            const rollingBounceRate = totSent > 0 ? totBounced / totSent : 0;
            const rollingSpamRate = totSent > 0 ? totSpam / totSent : 0;

            if (
              ibx.status === "active" &&
              totSent >= MIN_SENT_FOR_PAUSE &&
              (rollingBounceRate > BOUNCE_PAUSE_THRESHOLD || rollingSpamRate > SPAM_PAUSE_THRESHOLD)
            ) {
              const reason =
                rollingBounceRate > BOUNCE_PAUSE_THRESHOLD
                  ? `Auto-paused: bounce rate ${(rollingBounceRate * 100).toFixed(1)}% over ${ROLLING_DAYS}d`
                  : `Auto-paused: spam rate ${(rollingSpamRate * 100).toFixed(2)}% over ${ROLLING_DAYS}d`;
              await supabaseAdmin
                .from("inboxes")
                .update({ status: "paused", last_error: reason, health_score: healthScore })
                .eq("id", ibx.id);
              paused++;
            } else {
              await supabaseAdmin
                .from("inboxes")
                .update({ health_score: healthScore })
                .eq("id", ibx.id);
            }

            processed++;
          } catch (e: any) {
            console.error(`mailbox-health: inbox ${ibx.id} failed`, e?.message ?? e);
          }
        }

        return Response.json({ processed, paused });
      },
    },
  },
});
