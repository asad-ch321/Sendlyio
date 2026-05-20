import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getActiveWarmupInboxes,
  pickRecipient,
  generateWarmupToken,
} from "@/lib/warmup/peer-pool.server";
import { buildWarmupMessage } from "@/lib/warmup/warmup-templates.server";
import { sendWarmupEmail } from "@/lib/warmup/warmup-sender.server";
import { readAndRescueWarmupForInbox } from "@/lib/warmup/warmup-reader.server";
import { verifyCronAuth } from "@/lib/cron-auth.server";

// Cron: */30 * * * *  (every 30 min = 48 ticks/day)
const TICKS_PER_DAY = 48;
const MAX_SENDS_PER_INBOX_PER_TICK = 3;

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

async function upsertStat(
  inboxId: string,
  userId: string,
  patch: { sent?: number; received?: number; landed_inbox?: number; landed_spam?: number; saved_from_spam?: number },
) {
  const date = todayStr();
  const { data: existing } = await supabaseAdmin
    .from("warmup_stats")
    .select("id, sent, received, landed_inbox, landed_spam, saved_from_spam")
    .eq("inbox_id", inboxId)
    .eq("date", date)
    .maybeSingle();
  if (existing) {
    await supabaseAdmin
      .from("warmup_stats")
      .update({
        sent: (existing.sent ?? 0) + (patch.sent ?? 0),
        received: (existing.received ?? 0) + (patch.received ?? 0),
        landed_inbox: (existing.landed_inbox ?? 0) + (patch.landed_inbox ?? 0),
        landed_spam: (existing.landed_spam ?? 0) + (patch.landed_spam ?? 0),
        saved_from_spam: (existing.saved_from_spam ?? 0) + (patch.saved_from_spam ?? 0),
      })
      .eq("id", existing.id);
  } else {
    await supabaseAdmin.from("warmup_stats").insert({
      inbox_id: inboxId,
      user_id: userId,
      date,
      sent: patch.sent ?? 0,
      received: patch.received ?? 0,
      landed_inbox: patch.landed_inbox ?? 0,
      landed_spam: patch.landed_spam ?? 0,
      saved_from_spam: patch.saved_from_spam ?? 0,
    });
  }
}

export const Route = createFileRoute("/api/public/hooks/warmup-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = verifyCronAuth(request);
        if (unauthorized) return unauthorized;
        const startedAt = Date.now();
        const all = await getActiveWarmupInboxes();
        if (all.length < 2) {
          return Response.json({ skipped: "need >=2 active warmup inboxes", count: all.length });
        }

        const minuteOfDay = new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
        const dayFraction = minuteOfDay / (24 * 60);
        const date = todayStr();

        let totalSent = 0;
        let totalDetected = 0;
        let totalRescued = 0;
        const errors: string[] = [];

        for (const sender of all) {
          try {
            const volume = Math.max(1, sender.warmup_current_volume ?? 5);
            const expectedByNow = Math.floor(volume * dayFraction);

            // already sent today
            const { count: sentToday } = await supabaseAdmin
              .from("warmup_messages")
              .select("id", { count: "exact", head: true })
              .eq("sender_inbox_id", sender.id)
              .gte("sent_at", `${date}T00:00:00Z`);

            const deficit = Math.max(0, expectedByNow - (sentToday ?? 0));
            const toSendNow = Math.min(deficit, MAX_SENDS_PER_INBOX_PER_TICK, Math.ceil(volume / TICKS_PER_DAY) + 1);

            for (let i = 0; i < toSendNow; i++) {
              const recipient = pickRecipient(sender, all);
              if (!recipient) break;
              const token = generateWarmupToken();
              const msg = buildWarmupMessage({
                senderEmail: sender.email,
                senderName: sender.display_name,
                recipientEmail: recipient.email,
                recipientName: recipient.display_name,
              });
              try {
                const sent = await sendWarmupEmail({
                  sender,
                  recipient,
                  subject: msg.subject,
                  body: msg.body,
                  token,
                });
                await supabaseAdmin.from("warmup_messages").insert({
                  token,
                  sender_inbox_id: sender.id,
                  sender_user_id: sender.user_id,
                  recipient_inbox_id: recipient.id,
                  recipient_user_id: recipient.user_id,
                  subject: msg.subject,
                  message_id: sent.messageId,
                  status: "sent",
                });
                await upsertStat(sender.id, sender.user_id, { sent: 1 });
                totalSent++;
              } catch (e: any) {
                errors.push(`send ${sender.email}->${recipient.email}: ${e?.message ?? e}`);
                await supabaseAdmin.from("warmup_messages").insert({
                  token,
                  sender_inbox_id: sender.id,
                  sender_user_id: sender.user_id,
                  recipient_inbox_id: recipient.id,
                  recipient_user_id: recipient.user_id,
                  subject: msg.subject,
                  status: "error",
                  error_message: String(e?.message ?? e).slice(0, 500),
                });
              }
            }
          } catch (e: any) {
            errors.push(`sender loop ${sender.email}: ${e?.message ?? e}`);
          }
        }

        // Reader pass — scan every active warmup inbox
        for (const inbox of all) {
          try {
            const r = await readAndRescueWarmupForInbox(inbox);
            if (r.detected > 0) {
              // Bucket detected mails into inbox vs spam from warmup_messages just updated
              const { data: recent } = await supabaseAdmin
                .from("warmup_messages")
                .select("landed, rescued_from_spam")
                .eq("recipient_inbox_id", inbox.id)
                .gte("detected_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
              const inboxN = (recent ?? []).filter((r) => r.landed === "inbox").length;
              const spamN = (recent ?? []).filter((r) => r.landed === "spam").length;
              const savedN = (recent ?? []).filter((r) => r.rescued_from_spam).length;
              await upsertStat(inbox.id, inbox.user_id, {
                received: r.detected,
                landed_inbox: inboxN,
                landed_spam: spamN,
                saved_from_spam: savedN,
              });
            }
            totalDetected += r.detected;
            totalRescued += r.rescued;
          } catch (e: any) {
            errors.push(`reader ${inbox.email}: ${e?.message ?? e}`);
          }
        }

        return Response.json({
          ok: true,
          duration_ms: Date.now() - startedAt,
          inboxes: all.length,
          sent: totalSent,
          detected: totalDetected,
          rescued: totalRescued,
          errors: errors.slice(0, 10),
        });
      },
    },
  },
});
