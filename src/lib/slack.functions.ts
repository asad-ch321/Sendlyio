import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { decryptToken } from "@/lib/oauth-crypto.server";
import {
  encodeSlackState,
  slackRedirectUri,
  postToSlackWebhook,
} from "@/lib/slack.server";

// Incoming Webhook is all we need to post to a channel the user chooses.
const SLACK_SCOPES = "incoming-webhook";

const NOTIFY_EVENTS = [
  "reply",
  "inbox_health",
  "billing",
  "campaign",
  "warmup",
  "product_update",
] as const;

/** Begin the Slack OAuth flow — returns the Slack authorize URL to redirect to. */
export const startSlackOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const clientId = process.env.SLACK_CLIENT_ID;
    if (!clientId) throw new Error("Slack integration is not configured on the server.");

    const params = new URLSearchParams({
      client_id: clientId,
      scope: SLACK_SCOPES,
      redirect_uri: slackRedirectUri(),
      state: encodeSlackState(context.userId),
    });
    return { url: `https://slack.com/oauth/v2/authorize?${params.toString()}` };
  });

/** Current Slack connection status for the signed-in user (no secrets). */
export const getSlackConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any)
      .from("slack_connections")
      .select("team_name, channel_name, enabled, events, created_at")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!data) return { connected: false as const };
    return {
      connected: true as const,
      team_name: (data.team_name ?? null) as string | null,
      channel_name: (data.channel_name ?? null) as string | null,
      enabled: (data.enabled ?? true) as boolean,
      events: (Array.isArray(data.events) ? data.events : []) as string[],
    };
  });

/** Disconnect Slack (removes the webhook). */
export const disconnectSlack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await (context.supabase as any)
      .from("slack_connections")
      .delete()
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const PrefsSchema = z.object({
  enabled: z.boolean().optional(),
  events: z.array(z.enum(NOTIFY_EVENTS)).optional(),
});

/** Toggle Slack on/off or change which notification types get forwarded. */
export const updateSlackPrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => PrefsSchema.parse(d))
  .handler(async ({ data, context }) => {
    const patch: Record<string, unknown> = {};
    if (typeof data.enabled === "boolean") patch.enabled = data.enabled;
    if (data.events) patch.events = data.events;
    if (Object.keys(patch).length === 0) return { ok: true };

    const { error } = await (context.supabase as any)
      .from("slack_connections")
      .update(patch)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Send a test message to the connected channel so the user can verify it works. */
export const sendSlackTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any)
      .from("slack_connections")
      .select("webhook_url_encrypted")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!data?.webhook_url_encrypted) throw new Error("Slack is not connected.");

    const ok = await postToSlackWebhook(
      decryptToken(data.webhook_url_encrypted),
      "*Sendlyio test* :wave:\nNice — your Slack notifications are working.",
    );
    if (!ok) throw new Error("Slack rejected the test message. Try reconnecting.");
    return { ok: true };
  });
