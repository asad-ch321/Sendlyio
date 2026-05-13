import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getAdapter, isProviderConfigured } from "@/lib/warmup";
import type { WarmupProvider } from "@/lib/warmup/types";

export const Route = createFileRoute("/api/public/hooks/sync-warmup-stats")({
  server: {
    handlers: {
      POST: async () => {
        const { data: inboxes, error } = await supabaseAdmin
          .from("inboxes")
          .select("id, user_id, warmup_provider, warmup_external_id")
          .eq("warmup_status", "warming");

        if (error) {
          return new Response(JSON.stringify({ error: error.message }), { status: 500 });
        }

        let synced = 0;
        let skipped = 0;
        const errors: string[] = [];

        for (const inbox of inboxes ?? []) {
          const provider = inbox.warmup_provider as WarmupProvider | null;
          const externalId = inbox.warmup_external_id;
          if (!provider || !externalId) { skipped++; continue; }
          if (!isProviderConfigured(provider)) { skipped++; continue; }

          try {
            const adapter = getAdapter(provider);
            const stats = await adapter.getStats(externalId, 1);
            const score = await adapter.getReputationScore(externalId);

            for (const s of stats) {
              await supabaseAdmin.from("warmup_stats").upsert({
                inbox_id: inbox.id,
                user_id: inbox.user_id,
                date: s.date,
                sent: s.sent,
                received: s.received,
                landed_inbox: s.landedInbox,
                landed_spam: s.landedSpam,
                saved_from_spam: s.savedFromSpam,
                reputation_score: s.reputationScore ?? score,
              }, { onConflict: "inbox_id,date" });
            }

            await supabaseAdmin.from("inboxes").update({
              warmup_reputation_score: score,
              warmup_last_sync_at: new Date().toISOString(),
            }).eq("id", inbox.id);
            synced++;
          } catch (err) {
            errors.push(`${inbox.id}: ${(err as Error).message}`);
          }
        }

        return new Response(JSON.stringify({ synced, skipped, errors }), {
          status: 200, headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
