import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyCronAuth } from "@/lib/cron-auth.server";
import type { Json } from "@/integrations/supabase/types";
import { computeHealth, type AuthInput, type HealthWindow, type MaturityInput } from "@/lib/health/score";
import { cleanDomain, isProviderManagedDomain, lookupDomainAuth } from "@/lib/domain-auth.server";

// SPF/DKIM/DMARC for each sending domain, looked up once per run.
async function authForDomain(domain: string, cache: Map<string, Promise<AuthInput>>): Promise<AuthInput> {
  const d = cleanDomain(domain);
  if (!d) return null;
  if (isProviderManagedDomain(d)) return { providerManaged: true, spf: true, dkim: true, dmarc: true };
  let p = cache.get(d);
  if (!p) {
    p = lookupDomainAuth(d)
      .then((r): AuthInput => ({ providerManaged: false, spf: r.spf.ok, dkim: r.dkim.ok, dmarc: r.dmarc.ok }))
      .catch(() => null);
    cache.set(d, p);
  }
  return p;
}

// Daily mailbox health computation + auto-pause on threshold breach.
// Cron: 03:00 UTC daily.
//
// Health is a composite score (deliverability + domain authentication +
// engagement + maturity) — see src/lib/health/score.ts. Counts are gathered set-based in a
// couple of queries (no per-inbox N+1) and events are attributed by the date
// they *happened* (a bounce counts on its bounce date, not its send date), so
// late-arriving bounces are no longer missed.

const BOUNCE_PAUSE_THRESHOLD = 0.08; // 8% bounce rate over rolling window
const SPAM_PAUSE_THRESHOLD = 0.003; // 0.3% spam complaints
const ROLLING_DAYS = 7; // rolling window smooths late bounces / small samples
const MIN_SENT_FOR_PAUSE = 20; // need a minimum sample size before auto-pausing

interface Windows {
  today: HealthWindow;
  rolling: HealthWindow;
}

const emptyWindow = (): HealthWindow => ({ sent: 0, bounced: 0, spam: 0, opened: 0, replied: 0 });
const emptyWindows = (): Windows => ({ today: emptyWindow(), rolling: emptyWindow() });

export const Route = createFileRoute("/api/public/hooks/mailbox-health")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = verifyCronAuth(request);
        if (unauthorized) return unauthorized;

        const nowMs = Date.now();
        const todayStr = new Date(nowMs).toISOString().slice(0, 10);
        const since24 = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
        const rollingSince = new Date(nowMs - ROLLING_DAYS * 24 * 60 * 60 * 1000).toISOString();

        const { data: inboxes, error } = await supabaseAdmin
          .from("inboxes")
          .select(
            "id, user_id, email, status, daily_limit, connected_at, created_at, warmup_enabled, warmup_status, warmup_reputation_score, warmup_current_volume, warmup_daily_target",
          );
        if (error) {
          console.error("mailbox-health: list failed", error);
          return Response.json({ error: error.message }, { status: 500 });
        }
        if (!inboxes?.length) return Response.json({ processed: 0, paused: 0 });

        // One pass over all emails touched in the rolling window (sent, bounced,
        // replied or opened) — attribute each event to its inbox and window.
        const { data: emails } = await supabaseAdmin
          .from("emails")
          .select("inbox_id, sent_at, bounced_at, replied_at, opened_at")
          .or(
            `sent_at.gte.${rollingSince},bounced_at.gte.${rollingSince},replied_at.gte.${rollingSince},opened_at.gte.${rollingSince}`,
          );

        const windows = new Map<string, Windows>();
        const bump = (
          inboxId: string | null,
          field: keyof HealthWindow,
          ts: string | null,
        ) => {
          if (!inboxId || !ts) return;
          if (ts < rollingSince) return;
          let w = windows.get(inboxId);
          if (!w) windows.set(inboxId, (w = emptyWindows()));
          w.rolling[field]++;
          if (ts >= since24) w.today[field]++;
        };
        for (const e of emails ?? []) {
          bump(e.inbox_id, "sent", e.sent_at);
          bump(e.inbox_id, "bounced", e.bounced_at);
          bump(e.inbox_id, "replied", e.replied_at);
          bump(e.inbox_id, "opened", e.opened_at);
        }

        // Spam complaints, attributed to the inbox that sent the complained-about
        // email (email_events only carries email_id, so resolve inbox_id).
        const { data: complaints } = await supabaseAdmin
          .from("email_events")
          .select("email_id, created_at")
          .eq("event_type", "complaint")
          .gte("created_at", rollingSince);
        const complaintEmailIds = [...new Set((complaints ?? []).map((c) => c.email_id).filter(Boolean))];
        const emailToInbox = new Map<string, string>();
        if (complaintEmailIds.length) {
          const { data: rows } = await supabaseAdmin
            .from("emails")
            .select("id, inbox_id")
            .in("id", complaintEmailIds as string[]);
          for (const r of rows ?? []) if (r.inbox_id) emailToInbox.set(r.id, r.inbox_id);
        }
        for (const c of complaints ?? []) {
          bump(emailToInbox.get(c.email_id ?? "") ?? null, "spam", c.created_at);
        }

        let processed = 0;
        let paused = 0;
        const authCache = new Map<string, Promise<AuthInput>>();

        for (const ibx of inboxes) {
          try {
            const w = windows.get(ibx.id) ?? emptyWindows();
            const maturity: MaturityInput = {
              connectedAt: ibx.connected_at ?? ibx.created_at,
              warmupEnabled: !!ibx.warmup_enabled,
              warmupStatus: ibx.warmup_status,
              warmupReputationScore: ibx.warmup_reputation_score,
              warmupCurrentVolume: ibx.warmup_current_volume,
              warmupDailyTarget: ibx.warmup_daily_target,
            };
            const auth = await authForDomain(ibx.email ?? "", authCache);
            const { score, breakdown } = computeHealth(w.rolling, maturity, auth);
            const breakdownJson = JSON.parse(JSON.stringify(breakdown)) as Json;

            const t = w.today;
            const bounceRate = t.sent > 0 ? t.bounced / t.sent : 0;
            const replyRate = t.sent > 0 ? t.replied / t.sent : 0;
            const spamRate = t.sent > 0 ? t.spam / t.sent : 0;
            const effectiveDailyLimit = Math.max(
              1,
              Math.round((ibx.daily_limit ?? 50) * (score / 100)),
            );

            await supabaseAdmin.from("mailbox_health_log").upsert(
              {
                inbox_id: ibx.id,
                user_id: ibx.user_id,
                date: todayStr,
                sent_count: t.sent,
                delivered_count: t.sent - t.bounced,
                bounced_count: t.bounced,
                replied_count: t.replied,
                opened_count: t.opened,
                spam_count: t.spam,
                bounce_rate: Number(bounceRate.toFixed(4)),
                reply_rate: Number(replyRate.toFixed(4)),
                spam_rate: Number(spamRate.toFixed(4)),
                health_score: score,
                effective_daily_limit: effectiveDailyLimit,
              },
              { onConflict: "inbox_id,date" },
            );

            // Auto-pause on the rolling window (7d) once the sample is big enough.
            const r = w.rolling;
            const rollingBounceRate = r.sent > 0 ? r.bounced / r.sent : 0;
            const rollingSpamRate = r.sent > 0 ? r.spam / r.sent : 0;
            const shouldPause =
              ibx.status === "active" &&
              r.sent >= MIN_SENT_FOR_PAUSE &&
              (rollingBounceRate > BOUNCE_PAUSE_THRESHOLD || rollingSpamRate > SPAM_PAUSE_THRESHOLD);

            if (shouldPause) {
              const reason =
                rollingBounceRate > BOUNCE_PAUSE_THRESHOLD
                  ? `Auto-paused: bounce rate ${(rollingBounceRate * 100).toFixed(1)}% over ${ROLLING_DAYS}d`
                  : `Auto-paused: spam rate ${(rollingSpamRate * 100).toFixed(2)}% over ${ROLLING_DAYS}d`;
              await supabaseAdmin
                .from("inboxes")
                .update({ status: "paused", last_error: reason, health_score: score, health_breakdown: breakdownJson })
                .eq("id", ibx.id);
              paused++;
            } else {
              await supabaseAdmin
                .from("inboxes")
                .update({ health_score: score, health_breakdown: breakdownJson })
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
