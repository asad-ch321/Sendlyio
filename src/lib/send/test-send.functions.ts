import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sendViaSmtp } from "@/lib/send/smtp-sender.server";
import { sendViaGmail } from "@/lib/send/gmail-sender.server";

const Input = z.object({ campaignId: z.string().uuid() });

/** Fill merge tags with friendly sample values for a preview send. */
function fillSample(s: string): string {
  return (s ?? "")
    .replace(/\{\{\s*first_name\s*\}\}/gi, "there")
    .replace(/\{\{\s*last_name\s*\}\}/gi, "")
    .replace(/\{\{\s*company\s*\}\}/gi, "your company")
    .replace(/\s+,/g, ",");
}

/**
 * Send the campaign's first email step to the signed-in user's own address so
 * they can preview the real thing (rendering, links, footer) before launching.
 */
export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: au } = await supabase.auth.getUser();
    const toEmail = au.user?.email;
    if (!toEmail) throw new Error("Couldn't find your account email to send the test to.");

    const { data: step } = await supabase
      .from("sequences")
      .select("subject, body")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .order("step_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!step?.body) throw new Error("Write your first email step (with a body) before sending a test.");

    const { data: inbox } = await supabase
      .from("inboxes")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    if (!inbox) throw new Error("Connect a sending inbox first (Inboxes → Connect inbox).");

    const appUrl = process.env.APP_URL ?? process.env.PUBLIC_APP_URL ?? "https://sendlyio.com";
    const args = {
      toEmail,
      toName: null,
      subject: `[TEST] ${fillSample(step.subject || "Test email")}`,
      body: fillSample(step.body),
      trackingToken: "",
      unsubscribeToken: "",
      appUrl,
      inReplyTo: null,
      references: null,
    };

    if ((inbox as any).provider === "gmail") await sendViaGmail(inbox as any, args as any);
    else await sendViaSmtp(inbox as any, args as any);

    return { ok: true, to: toEmail };
  });
