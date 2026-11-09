import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendViaGmail } from "@/lib/send/gmail-sender.server";
import { sendViaSmtp } from "@/lib/send/smtp-sender.server";
import { scheduleNextStep } from "@/lib/send/followup-scheduler.server";
import { writeOneEmail, withUnsubscribeFooter } from "@/lib/generate.functions";
import { getEffectiveDailyLimit } from "@/lib/inboxes/warmup-limit";
import { classifySmtpError, handleBounce, isSmtpAuthError } from "@/lib/send/bounce.server";
import { verifyCronAuth } from "@/lib/cron-auth.server";
import { secureToken } from "@/lib/secure-token";

const BATCH_SIZE = 20;
const MAX_ATTEMPTS = 3;
const RETRY_BACKOFF_MIN = 10;

function appUrlFromRequest(request: Request): string {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

async function getOrCreateUnsubToken(
  email: string,
  userId: string,
  campaignId: string | null,
  leadId: string | null,
): Promise<string> {
  const { data: existing } = await supabaseAdmin
    .from("unsubscribe_tokens")
    .select("token")
    .eq("email", email)
    .eq("user_id", userId)
    .maybeSingle();
  if (existing?.token) return existing.token;
  const token = secureToken(32);
  await supabaseAdmin.from("unsubscribe_tokens").insert({
    email,
    user_id: userId,
    campaign_id: campaignId,
    lead_id: leadId,
    token,
  });
  return token;
}

export const Route = createFileRoute("/api/public/hooks/send-emails")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauthorized = verifyCronAuth(request);
        if (unauthorized) return unauthorized;
        const appUrl = appUrlFromRequest(request);
        const nowIso = new Date().toISOString();

        // Pick due queued emails whose campaign is active.
        // Filter on campaign status in the query itself: if paused-campaign emails
        // were picked and skipped, they'd fill every batch and block all sending.
        // Cast: needs_generation isn't in the generated types yet.
        const { data: due, error: pickErr } = await (supabaseAdmin as any)
          .from("emails")
          .select(
            "id, user_id, campaign_id, lead_id, sequence_id, inbox_id, subject, body, attempts, tracking_token, thread_id, message_id, step_order, needs_generation, campaigns!inner(status)",
          )
          .eq("campaigns.status", "active")
          .eq("status", "queued")
          .lte("scheduled_at", nowIso)
          .order("scheduled_at", { ascending: true })
          .limit(BATCH_SIZE);

        if (pickErr) {
          console.error("send-emails: pick error", pickErr);
          return Response.json({ error: pickErr.message }, { status: 500 });
        }
        if (!due || due.length === 0) {
          return Response.json({ processed: 0 });
        }

        let sent = 0;
        let failed = 0;

        for (const email of due) {
          try {
            // Verify campaign still active + load verification policy
            let campaignPolicy: {
              block_risky_sends: boolean;
              require_verification: boolean;
            } = { block_risky_sends: false, require_verification: false };
            if (email.campaign_id) {
              const { data: camp } = await supabaseAdmin
                .from("campaigns")
                .select("status, block_risky_sends, require_verification")
                .eq("id", email.campaign_id)
                .maybeSingle();
              if (!camp || camp.status !== "active") continue;
              campaignPolicy = {
                // Opt-in: skip catch-all leads only when the campaign asks for it.
                block_risky_sends: camp.block_risky_sends ?? false,
                require_verification: camp.require_verification ?? false,
              };
            }
            if (!email.inbox_id) throw new Error("No inbox assigned");

            // Load inbox + check daily limit
            const { data: inbox } = await supabaseAdmin
              .from("inboxes")
              .select(
                "id, email, display_name, provider, status, daily_limit, daily_limit_override, connected_at, created_at, sent_today, last_reset_date, oauth_access_token_encrypted, oauth_refresh_token_encrypted, oauth_expires_at, smtp_host, smtp_port, smtp_user, smtp_password_encrypted, smtp_secure",
              )
              .eq("id", email.inbox_id)
              .maybeSingle();
            if (!inbox) throw new Error("Inbox not found");
            if (inbox.status !== "active") throw new Error("Inbox not active");

            // Daily reset + warmup-aware effective limit
            const today = new Date().toISOString().slice(0, 10);
            const sentToday = inbox.last_reset_date === today ? (inbox.sent_today ?? 0) : 0;
            const effectiveLimit = getEffectiveDailyLimit(inbox as any);
            if (sentToday >= effectiveLimit) {
              // Defer to tomorrow morning
              const tomorrow = new Date();
              tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
              tomorrow.setUTCHours(9, 0, 0, 0);
              await supabaseAdmin
                .from("emails")
                .update({ scheduled_at: tomorrow.toISOString() })
                .eq("id", email.id);
              continue;
            }

            // Lead recipient + verification gate
            if (!email.lead_id) throw new Error("No lead on email");
            const { data: lead } = await (supabaseAdmin as any)
              .from("leads")
              .select(
                "id, email, first_name, last_name, company, title, website, linkedin, enrichment, reoon_status, approved",
              )
              .eq("id", email.lead_id)
              .maybeSingle();
            if (!lead?.email) throw new Error("Lead missing email");

            // Sendability gate: a risky lead must be explicitly approved first.
            if (lead.approved === false) {
              await supabaseAdmin
                .from("emails")
                .update({ status: "failed", error_message: "blocked: lead not approved" })
                .eq("id", email.id);
              continue;
            }

            // Verification-status gate
            const vs = (lead.reoon_status ?? null) as string | null;
            if (vs === "invalid" || vs === "disposable") {
              await supabaseAdmin
                .from("emails")
                .update({
                  status: "failed",
                  error_message: `blocked: lead ${vs}`,
                })
                .eq("id", email.id);
              continue;
            }
            if (vs === "risky" && campaignPolicy.block_risky_sends) {
              await supabaseAdmin
                .from("emails")
                .update({ status: "failed", error_message: "skipped: catch-all email (campaign is set to skip catch-all)" })
                .eq("id", email.id);
              continue;
            }
            if (!vs && campaignPolicy.require_verification) {
              await supabaseAdmin
                .from("emails")
                .update({ status: "failed", error_message: "blocked: unverified" })
                .eq("id", email.id);
              continue;
            }

            // Suppression check
            const { data: supp } = await supabaseAdmin
              .from("suppressions")
              .select("id")
              .eq("user_id", email.user_id)
              .eq("email", lead.email)
              .maybeSingle();
            if (supp) {
              await supabaseAdmin
                .from("emails")
                .update({ status: "failed", error_message: "suppressed" })
                .eq("id", email.id);
              continue;
            }

            const unsubToken = await getOrCreateUnsubToken(
              lead.email,
              email.user_id,
              email.campaign_id,
              email.lead_id,
            );

            // Lazy follow-up: write the text now (it's due and the lead hasn't replied,
            // else this row would be "stopped"). Only the first email is pre-written.
            let subjectToSend = email.subject ?? "";
            let bodyToSend = email.body ?? "";
            if ((email as any).needs_generation && email.campaign_id) {
              try {
                const [{ data: camp2 }, { data: prof }, { data: priorRows }] = await Promise.all([
                  supabaseAdmin
                    .from("campaigns")
                    .select("agent_brief")
                    .eq("id", email.campaign_id)
                    .maybeSingle(),
                  supabaseAdmin
                    .from("profiles")
                    .select("sender_name, company_website, company_description")
                    .eq("id", email.user_id)
                    .maybeSingle(),
                  supabaseAdmin
                    .from("emails")
                    .select("body")
                    .eq("campaign_id", email.campaign_id)
                    .eq("lead_id", email.lead_id)
                    .eq("status", "sent")
                    .order("step_order", { ascending: false })
                    .limit(1),
                ]);
                const icp = ((camp2?.agent_brief ?? {}) as { icp?: string }).icp?.trim();
                if (icp && icp.length >= 10) {
                  const gen = await writeOneEmail({
                    icp,
                    sender: {
                      senderName: prof?.sender_name ?? null,
                      companyWebsite: prof?.company_website ?? null,
                      companyDescription: prof?.company_description ?? null,
                    },
                    lead: lead as any,
                    step: email.step_order ?? 1,
                    priorBody: priorRows?.[0]?.body ?? "",
                  });
                  const unsubUrl = `${appUrl}/api/public/unsubscribe?t=${unsubToken}`;
                  // Keep the threaded "Re: …" subject if we already have one.
                  subjectToSend =
                    email.subject && email.subject.trim() ? email.subject : gen.subject;
                  bodyToSend = withUnsubscribeFooter(gen.body, unsubUrl);
                  await (supabaseAdmin as any)
                    .from("emails")
                    .update({ subject: subjectToSend, body: bodyToSend, needs_generation: false })
                    .eq("id", email.id);
                }
              } catch (genErr: any) {
                // Couldn't generate now — leave it queued and retry next tick.
                console.error(
                  "send-emails: lazy followup generation failed",
                  email.id,
                  genErr?.message ?? genErr,
                );
                throw new Error(`Follow-up generation failed: ${genErr?.message ?? genErr}`);
              }
            }

            // For follow-ups, fetch the parent message_id for threading headers.
            let parentMessageId: string | null = null;
            if (email.step_order > 0 && email.lead_id && email.campaign_id) {
              const { data: parent } = await supabaseAdmin
                .from("emails")
                .select("message_id")
                .eq("campaign_id", email.campaign_id)
                .eq("lead_id", email.lead_id)
                .eq("status", "sent")
                .order("step_order", { ascending: false })
                .limit(1)
                .maybeSingle();
              parentMessageId = parent?.message_id ?? null;
            }

            const buildArgs = {
              toEmail: lead.email,
              toName: [lead.first_name, lead.last_name].filter(Boolean).join(" ") || null,
              subject: subjectToSend,
              body: bodyToSend,
              trackingToken: email.tracking_token ?? "",
              unsubscribeToken: unsubToken,
              appUrl,
              inReplyTo: parentMessageId,
              references: parentMessageId,
            };

            let result: { messageId: string; threadId: string };
            try {
              if (inbox.provider === "gmail") {
                result = await sendViaGmail(inbox as any, buildArgs);
              } else if (inbox.provider === "smtp") {
                result = await sendViaSmtp(inbox as any, buildArgs);
              } else {
                throw new Error(`Unknown provider: ${inbox.provider}`);
              }
            } catch (sendErr: any) {
              // SMTP-path bounce detection (Gmail bounces arrive as inbound replies, handled elsewhere)
              if (inbox.provider === "smtp") {
                const { type, reason } = classifySmtpError(sendErr);
                if (type) {
                  const { suppressed, finalType } = await handleBounce(supabaseAdmin, {
                    userId: email.user_id,
                    leadId: email.lead_id,
                    leadEmail: lead.email,
                    campaignId: email.campaign_id,
                    type,
                    reason,
                  });
                  await supabaseAdmin
                    .from("emails")
                    .update({
                      status: "failed",
                      bounced_at: new Date().toISOString(),
                      error_message: `${finalType} bounce: ${reason}`.slice(0, 500),
                      attempts: (email.attempts ?? 0) + 1,
                    })
                    .eq("id", email.id);
                  failed++;
                  if (suppressed) {
                    // Don't log the recipient email (PII) — the lead id is enough to trace.
                    console.log(`send-emails: hard-suppressed lead ${lead.id}`);
                  }
                  continue;
                }
                // The sender's mailbox couldn't log in: tell the user to reconnect it.
                if (isSmtpAuthError(sendErr)) {
                  await supabaseAdmin
                    .from("inboxes")
                    .update({ last_error: "Login failed — the password or app password is wrong. Reconnect this inbox." })
                    .eq("id", inbox.id);
                }
              }
              throw sendErr;
            }

            await supabaseAdmin
              .from("emails")
              .update({
                status: "sent",
                sent_at: new Date().toISOString(),
                message_id: result.messageId,
                thread_id: result.threadId,
                error_message: null,
              })
              .eq("id", email.id);

            await supabaseAdmin.rpc("increment_inbox_send_count", { _inbox_id: inbox.id });

            // Auto-schedule next sequence step if one exists.
            try {
              await scheduleNextStep(
                supabaseAdmin,
                {
                  id: email.id,
                  user_id: email.user_id,
                  campaign_id: email.campaign_id,
                  lead_id: email.lead_id,
                  inbox_id: email.inbox_id,
                  step_order: email.step_order ?? 0,
                  subject: email.subject,
                  message_id: result.messageId,
                  thread_id: result.threadId,
                },
                result,
              );
            } catch (e: any) {
              console.error("scheduleNextStep failed", email.id, e?.message ?? e);
            }
            sent++;
          } catch (err: any) {
            const msg = err?.message ?? String(err);
            console.error(`send-emails: email ${email.id} failed:`, msg);
            const attempts = (email.attempts ?? 0) + 1;
            if (attempts >= MAX_ATTEMPTS) {
              await supabaseAdmin
                .from("emails")
                .update({ status: "failed", attempts, error_message: msg.slice(0, 500) })
                .eq("id", email.id);
              failed++;
            } else {
              await supabaseAdmin
                .from("emails")
                .update({
                  attempts,
                  error_message: msg.slice(0, 500),
                  scheduled_at: new Date(Date.now() + RETRY_BACKOFF_MIN * 60_000).toISOString(),
                })
                .eq("id", email.id);
            }
          }
        }

        return Response.json({ processed: due.length, sent, failed });
      },
    },
  },
});
