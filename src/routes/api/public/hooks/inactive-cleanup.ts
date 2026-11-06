import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyCronAuth } from "@/lib/cron-auth.server";
import { notifyUser } from "@/lib/notifications.server";

// Daily data-retention job for trial/free users (paid users and admins are
// excluded in the inactivity_candidates() SQL function).
//  - 7 days without activity  → warn once (email + in-app notification)
//  - 14 days without activity → delete their campaign data, keep the account
// Any new activity after a warning resets it, so the 14-day clock starts over.
// Cron: 05:00 UTC daily.

const WARN_AFTER_DAYS = 7;
const CLEAN_AFTER_DAYS = 14;
// Never clean sooner than this after the warning, so the user always gets real notice.
const MIN_NOTICE_DAYS = 6;

const DAY_MS = 24 * 60 * 60 * 1000;

type Candidate = {
  user_id: string;
  email: string | null;
  last_activity: string | null;
  warned_at: string | null;
};

export const Route = createFileRoute("/api/public/hooks/inactive-cleanup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = verifyCronAuth(request);
        if (unauthorized) return unauthorized;

        const { data, error } = await (supabaseAdmin.rpc as any)("inactivity_candidates");
        if (error) {
          console.error("inactive-cleanup: candidates failed", error.message);
          return Response.json({ error: error.message }, { status: 500 });
        }

        const now = Date.now();
        let warned = 0;
        let reset = 0;
        let cleaned = 0;

        for (const c of (data ?? []) as Candidate[]) {
          try {
            const lastMs = c.last_activity ? new Date(c.last_activity).getTime() : 0;
            const warnedMs = c.warned_at ? new Date(c.warned_at).getTime() : null;
            const idleDays = (now - lastMs) / DAY_MS;

            // Active again since the warning → cancel it.
            if (warnedMs !== null && lastMs > warnedMs) {
              await supabaseAdmin.from("profiles").update({ inactivity_warned_at: null } as any).eq("id", c.user_id);
              reset++;
              continue;
            }

            if (warnedMs === null) {
              if (idleDays < WARN_AFTER_DAYS) continue;
              const cleanDate = new Date(now + (CLEAN_AFTER_DAYS - WARN_AFTER_DAYS) * DAY_MS);
              await notifyUser(c.user_id, {
                type: "data_retention",
                severity: "warning",
                title: "Your Sendlyio data will be cleaned soon",
                body: `You haven't used Sendlyio for ${WARN_AFTER_DAYS} days. On free and trial accounts, campaigns, leads and email history are deleted after ${CLEAN_AFTER_DAYS} days of inactivity — around ${cleanDate.toDateString()}. Log in or open a campaign to keep your data. Your account and connected inboxes stay either way.`,
                link: "/dashboard",
              });
              await supabaseAdmin
                .from("profiles")
                .update({ inactivity_warned_at: new Date(now).toISOString() } as any)
                .eq("id", c.user_id);
              warned++;
              continue;
            }

            const noticeDays = (now - warnedMs) / DAY_MS;
            if (idleDays < CLEAN_AFTER_DAYS || noticeDays < MIN_NOTICE_DAYS) continue;

            // Remove stored report files before their rows go.
            const { data: reports } = await supabaseAdmin
              .from("campaign_reports")
              .select("storage_path")
              .eq("user_id", c.user_id);
            const paths = (reports ?? []).map((r: { storage_path: string }) => r.storage_path).filter(Boolean);
            if (paths.length) await supabaseAdmin.storage.from("campaign-reports").remove(paths);

            const { error: purgeErr } = await (supabaseAdmin.rpc as any)("purge_inactive_user_data", {
              p_user: c.user_id,
            });
            if (purgeErr) throw new Error(purgeErr.message);

            await notifyUser(c.user_id, {
              type: "data_retention",
              severity: "info",
              title: "Your inactive Sendlyio data was cleaned",
              body: `Your account was inactive for ${CLEAN_AFTER_DAYS} days, so its campaigns, leads and email history were deleted. Your account, connected inboxes and settings are still here — log in anytime to start a new campaign.`,
              link: "/dashboard",
            });
            cleaned++;
          } catch (e: any) {
            console.error(`inactive-cleanup: user ${c.user_id} failed`, e?.message ?? e);
          }
        }

        return Response.json({ candidates: (data ?? []).length, warned, reset, cleaned });
      },
    },
  },
});
