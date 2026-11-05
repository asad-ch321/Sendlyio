import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { fetchNewMessages } from "@/lib/send/gmail-reader.server";
import { fetchNewImapMessages } from "@/lib/send/imap-reader.server";
import { stopFollowupsForLead } from "@/lib/send/followup-scheduler.server";
import { classifyAndDraftInbound } from "@/lib/replies/classify-reply.server";
import { parseBounceNotification } from "@/lib/send/gmail-bounce-parser.server";
import { handleBounce } from "@/lib/send/bounce.server";
import { verifyCronAuth } from "@/lib/cron-auth.server";

// A reply/bounce can point at the first email (thread_id) or at a follow-up
// (its own message_id), so match either. Quoted because ids contain "@" and ".".
function threadMatch(id: string): string {
  const v = `"${String(id).replace(/"/g, "")}"`;
  return `thread_id.eq.${v},message_id.eq.${v}`;
}

export const Route = createFileRoute("/api/public/hooks/check-replies")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = verifyCronAuth(request);
        if (unauthorized) return unauthorized;
        const { data: inboxes, error } = await supabaseAdmin
          .from("inboxes")
          .select(
            "id, user_id, email, provider, status, oauth_access_token_encrypted, oauth_refresh_token_encrypted, oauth_expires_at, imap_host, imap_port, imap_user, imap_secure, imap_password_encrypted, last_history_id",
          )
          .in("provider", ["gmail", "smtp"])
          .eq("status", "active");

        if (error) {
          console.error("check-replies: list inboxes failed", error);
          return Response.json({ error: error.message }, { status: 500 });
        }

        let inboxesProcessed = 0;
        let repliesFound = 0;
        let followupsStopped = 0;
        let bouncesHandled = 0;

        for (const inbox of inboxes ?? []) {
          try {
            const { messages, newHistoryId } =
              inbox.provider === "gmail"
                ? await fetchNewMessages(inbox as any)
                : await fetchNewImapMessages(inbox as any);
            inboxesProcessed++;

            for (const msg of messages) {
              // ---- Bounce detection (Gmail/IMAP DSNs arrive as inbound mail) ----
              const bounce = parseBounceNotification({
                fromEmail: msg.fromEmail,
                subject: msg.subject,
                snippet: msg.snippet,
              });
              if (bounce) {
                // Resolve the failed recipient to a lead under this inbox's user.
                let leadRow: { id: string; email: string; campaign_id: string | null } | null = null;
                if (bounce.failedRecipient) {
                  const { data } = await supabaseAdmin
                    .from("leads")
                    .select("id, email, campaign_id")
                    .eq("user_id", inbox.user_id)
                    .eq("email", bounce.failedRecipient)
                    .limit(1)
                    .maybeSingle();
                  leadRow = data;
                }
                // Fallback: look up via the sent email thread, if matchable.
                if (!leadRow) {
                  const { data: sent } = await supabaseAdmin
                    .from("emails")
                    .select("lead_id, campaign_id, leads:lead_id(id, email, campaign_id)")
                    .eq("inbox_id", inbox.id)
                    .or(threadMatch(msg.threadId))
                    .eq("status", "sent")
                    .limit(1)
                    .maybeSingle();
                  const linked = (sent as any)?.leads;
                  if (linked) leadRow = linked;
                }
                if (leadRow) {
                  try {
                    const { finalType } = await handleBounce(supabaseAdmin, {
                      userId: inbox.user_id,
                      leadId: leadRow.id,
                      leadEmail: leadRow.email,
                      campaignId: leadRow.campaign_id,
                      type: bounce.type,
                      reason: bounce.reason,
                    });
                    // Mark the email that bounced so inbox health counts it.
                    if (finalType === "hard") {
                      const { data: bouncedEmail } = await supabaseAdmin
                        .from("emails")
                        .select("id")
                        .eq("inbox_id", inbox.id)
                        .eq("lead_id", leadRow.id)
                        .eq("status", "sent")
                        .is("bounced_at", null)
                        .order("sent_at", { ascending: false })
                        .limit(1)
                        .maybeSingle();
                      if (bouncedEmail) {
                        await supabaseAdmin
                          .from("emails")
                          .update({ bounced_at: new Date().toISOString() })
                          .eq("id", bouncedEmail.id);
                      }
                    }
                    bouncesHandled++;
                  } catch (e: any) {
                    console.error("handleBounce failed", e?.message ?? e);
                  }
                }
                // Don't treat bounce notifications as replies.
                continue;
              }

              // Match this thread to an email we sent.
              const { data: sentEmail } = await supabaseAdmin
                .from("emails")
                .select("id, user_id, campaign_id, lead_id, message_id, subject, body")
                .eq("inbox_id", inbox.id)
                .or(threadMatch(msg.threadId))
                .eq("status", "sent")
                .order("sent_at", { ascending: false })
                .limit(1)
                .maybeSingle();

              if (!sentEmail) continue;

              // Avoid duplicate inbound rows.
              const { data: existing } = await supabaseAdmin
                .from("inbound_replies")
                .select("id")
                .eq("message_id", msg.id)
                .maybeSingle();
              if (existing) continue;

              const { data: insertedReply } = await supabaseAdmin
                .from("inbound_replies")
                .insert({
                  user_id: sentEmail.user_id,
                  campaign_id: sentEmail.campaign_id,
                  lead_id: sentEmail.lead_id,
                  inbox_id: inbox.id,
                  email_id: sentEmail.id,
                  message_id: msg.id,
                  thread_id: msg.threadId,
                  in_reply_to: msg.inReplyTo,
                  from_email: msg.fromEmail,
                  from_name: msg.fromName,
                  subject: msg.subject,
                  snippet: msg.snippet,
                  received_at: new Date(Number(msg.internalDate)).toISOString(),
                })
                .select("id")
                .single();

              // AI classify + draft (fire and forget — failures shouldn't block reply tracking).
              if (insertedReply?.id) {
                try {
                  await classifyAndDraftInbound(supabaseAdmin, {
                    userId: sentEmail.user_id,
                    inboundReplyId: insertedReply.id,
                    inboundSubject: msg.subject ?? "",
                    inboundBody: msg.snippet ?? "",
                    originalSubject: sentEmail.subject,
                    originalBody: sentEmail.body,
                    campaignTone: "professional",
                    campaignId: sentEmail.campaign_id,
                    leadId: sentEmail.lead_id,
                    emailId: sentEmail.id,
                  });
                } catch (e: any) {
                  console.error("classifyAndDraftInbound failed", e?.message ?? e);
                }
              }

              // Mark original email as replied.
              await supabaseAdmin
                .from("emails")
                .update({ replied_at: new Date().toISOString() })
                .eq("id", sentEmail.id);

              // Mark lead as replied.
              if (sentEmail.lead_id) {
                await supabaseAdmin
                  .from("leads")
                  .update({ status: "replied" })
                  .eq("id", sentEmail.lead_id);
              }

              // Stop pending follow-ups.
              if (sentEmail.campaign_id && sentEmail.lead_id) {
                const stopped = await stopFollowupsForLead(supabaseAdmin, {
                  userId: sentEmail.user_id,
                  campaignId: sentEmail.campaign_id,
                  leadId: sentEmail.lead_id,
                });
                followupsStopped += stopped;
              }

              repliesFound++;
            }

            // Update watermark.
            if (newHistoryId) {
              await supabaseAdmin
                .from("inboxes")
                .update({ last_history_id: newHistoryId, last_sync_at: new Date().toISOString() })
                .eq("id", inbox.id);
            }
          } catch (e: any) {
            console.error(`check-replies: inbox ${inbox.id} failed`, e?.message ?? e);
          }
        }

        return Response.json({
          inboxesProcessed,
          repliesFound,
          followupsStopped,
          bouncesHandled,
        });
      },
    },
  },
});
