import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyCronAuth } from "@/lib/cron-auth.server";

// Cron: 0 2 * * *  (daily 02:00 UTC)
// - Compute rolling 7-day reputation per warmup-enabled inbox
// - Ramp current_volume up if reputation healthy; back off if poor
// - Conservative defaults: start 5, +3/day, cap = warmup_daily_target

const RAMP_STEP = 3;
const BACKOFF_STEP = 5;
const RAMP_MIN_REPUTATION = 80;
const BACKOFF_MAX_REPUTATION = 50;
const MIN_VOLUME = 5;

export const Route = createFileRoute("/api/public/hooks/warmup-daily")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = verifyCronAuth(request);
        if (unauthorized) return unauthorized;
        const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

        const { data: inboxes, error } = await supabaseAdmin
          .from("inboxes")
          .select("id, user_id, warmup_current_volume, warmup_daily_target, warmup_enabled, warmup_status")
          .eq("warmup_enabled", true);
        if (error) return Response.json({ error: error.message }, { status: 500 });

        let updated = 0;

        for (const ibx of inboxes ?? []) {
          try {
            const { data: stats } = await supabaseAdmin
              .from("warmup_stats")
              .select("received, landed_inbox, landed_spam, saved_from_spam")
              .eq("inbox_id", ibx.id)
              .gte("date", since);

            const totalReceived = (stats ?? []).reduce((s, r) => s + (r.received ?? 0), 0);
            const totalInbox = (stats ?? []).reduce((s, r) => s + (r.landed_inbox ?? 0), 0);
            const totalSaved = (stats ?? []).reduce((s, r) => s + (r.saved_from_spam ?? 0), 0);

            // Reputation = (landed_inbox + 0.5 * saved_from_spam) / received * 100
            // Saved-from-spam counts half (we rescued, but ISP still flagged it).
            let reputation: number | null = null;
            if (totalReceived > 0) {
              reputation = Math.max(
                0,
                Math.min(100, Math.round(((totalInbox + 0.5 * totalSaved) / totalReceived) * 100)),
              );
            }

            const currentVol = ibx.warmup_current_volume ?? MIN_VOLUME;
            const targetVol = ibx.warmup_daily_target ?? 40;
            let newVol = currentVol;
            if (reputation !== null) {
              if (reputation >= RAMP_MIN_REPUTATION && currentVol < targetVol) {
                newVol = Math.min(targetVol, currentVol + RAMP_STEP);
              } else if (reputation < BACKOFF_MAX_REPUTATION) {
                newVol = Math.max(MIN_VOLUME, currentVol - BACKOFF_STEP);
              }
            } else if (currentVol < targetVol) {
              // No data yet (e.g. brand new) — ramp slowly anyway
              newVol = Math.min(targetVol, currentVol + 1);
            }

            await supabaseAdmin
              .from("inboxes")
              .update({
                warmup_current_volume: newVol,
                warmup_reputation_score: reputation,
                warmup_last_sync_at: new Date().toISOString(),
              })
              .eq("id", ibx.id);

            // Also persist reputation on today's stat row
            if (reputation !== null) {
              const today = new Date().toISOString().slice(0, 10);
              const { data: existing } = await supabaseAdmin
                .from("warmup_stats")
                .select("id")
                .eq("inbox_id", ibx.id)
                .eq("date", today)
                .maybeSingle();
              if (existing) {
                await supabaseAdmin
                  .from("warmup_stats")
                  .update({ reputation_score: reputation })
                  .eq("id", existing.id);
              } else {
                await supabaseAdmin.from("warmup_stats").insert({
                  inbox_id: ibx.id,
                  user_id: ibx.user_id,
                  date: today,
                  reputation_score: reputation,
                });
              }
            }

            updated++;
          } catch (e: any) {
            console.error(`warmup-daily inbox ${ibx.id} failed`, e?.message ?? e);
          }
        }

        return Response.json({ ok: true, updated });
      },
    },
  },
});
