import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Paddle webhook endpoint.
 *
 * Security: verifies the `paddle-signature` HMAC header using
 * PADDLE_WEBHOOK_SECRET. Drops duplicates via the `webhook_events` table
 * (idempotency on Paddle event_id).
 *
 * Events handled:
 *   - subscription.created / activated / updated / canceled / paused / resumed
 *   - transaction.completed / payment_failed
 *
 * Plan resolution: every checkout we open sets
 *   custom_data: { user_id, plan_id, billing_cycle }
 * The webhook reads user_id from data.custom_data (subscription) or
 * data.custom_data of the transaction. plan_id is re-derived from
 * paddle_price_id by looking up the `plans` table for safety.
 */
export const Route = createFileRoute("/api/public/hooks/paddle")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.PADDLE_WEBHOOK_SECRET;
        if (!secret) {
          console.error("[paddle-webhook] PADDLE_WEBHOOK_SECRET not configured");
          return new Response("Webhook not configured", { status: 503 });
        }

        const sigHeader = request.headers.get("paddle-signature");
        if (!sigHeader) {
          return new Response("Missing signature", { status: 401 });
        }
        const raw = await request.text();

        // paddle-signature format: "ts=1700000000;h1=abc123..."
        const parts = Object.fromEntries(
          sigHeader.split(";").map((kv) => kv.split("=").map((s) => s.trim())),
        ) as Record<string, string>;
        const ts = parts.ts;
        const h1 = parts.h1;
        if (!ts || !h1) {
          return new Response("Malformed signature", { status: 401 });
        }

        const signedPayload = `${ts}:${raw}`;
        const expected = createHmac("sha256", secret).update(signedPayload).digest("hex");
        const expectedBuf = Buffer.from(expected, "hex");
        const providedBuf = Buffer.from(h1, "hex");
        try {
          const dbg = createClient(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!,
          );
          const expectedPdl = createHmac("sha256", `pdl_${secret}`)
            .update(signedPayload)
            .digest("hex");
          await dbg.from("_paddle_debug" as any).insert({
            secret_len: secret.length,
            secret_head: secret.slice(0, 9),
            secret_tail: secret.slice(-6),
            raw_len: raw.length,
            raw_head: raw.slice(0, 200),
            raw_tail: raw.slice(-120),
            sig_header: sigHeader,
            ts,
            h1,
            expected,
            matched: expected === h1,
            matched_pdl: expectedPdl === h1,
          } as any);
        } catch (e) {
          console.error("[paddle-debug] insert failed", e);
        }
        if (
          expectedBuf.length !== providedBuf.length ||
          !timingSafeEqual(expectedBuf, providedBuf)
        ) {
          console.warn("[paddle-webhook] signature mismatch");
          return new Response("Invalid signature", { status: 401 });
        }

        // Replay window: reject events older than 5 minutes
        const tsSec = Number(ts);
        if (!Number.isFinite(tsSec) || Math.abs(Date.now() / 1000 - tsSec) > 300) {
          return new Response("Timestamp out of window", { status: 401 });
        }

        let payload: PaddleEvent;
        try {
          payload = JSON.parse(raw);
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        if (!payload?.event_id || !payload?.event_type || !payload?.data) {
          return new Response("Malformed payload", { status: 400 });
        }

        // Admin client (service role) — bypasses RLS for cross-user writes.
        const admin = createClient<Database>(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false } },
        );

        // Idempotency: insert into webhook_events; if duplicate, ack and stop.
        const { error: dupErr } = await admin.from("webhook_events").insert({
          event_id: payload.event_id,
          source: "paddle",
          event_type: payload.event_type,
          payload: JSON.parse(JSON.stringify(payload)),
        });
        if (dupErr) {
          if (dupErr.code === "23505") {
            // duplicate — already processed
            return new Response("ok (duplicate)", { status: 200 });
          }
          console.error("[paddle-webhook] idempotency insert", dupErr);
          // Don't fail — proceed but log.
        }

        try {
          await processEvent(admin, payload);
        } catch (err) {
          console.error("[paddle-webhook] processing failed", payload.event_type, err);
          // Return 500 so Paddle retries.
          return new Response("Processing failed", { status: 500 });
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});

// ──────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────

interface PaddleEvent {
  event_id: string;
  event_type: string;
  occurred_at: string;
  data: Record<string, unknown> & {
    id?: string;
    customer_id?: string;
    status?: string;
    custom_data?: Record<string, string> | null;
    items?: Array<{ price?: { id?: string }; quantity?: number }>;
    current_billing_period?: { starts_at?: string; ends_at?: string } | null;
    scheduled_change?: { action?: string; effective_at?: string } | null;
    subscription_id?: string;
  };
}

// ──────────────────────────────────────────────────────────────────────
// Event processing
// ──────────────────────────────────────────────────────────────────────

async function processEvent(
  admin: ReturnType<typeof createClient<Database>>,
  evt: PaddleEvent,
) {
  const type = evt.event_type;
  const data = evt.data;

  if (type.startsWith("subscription.")) {
    return handleSubscriptionEvent(admin, type, data);
  }
  if (type === "transaction.completed" || type === "transaction.payment_failed") {
    return handleTransactionEvent(admin, type, data);
  }
  console.log("[paddle-webhook] ignored event", type);
}

async function handleSubscriptionEvent(
  admin: ReturnType<typeof createClient<Database>>,
  type: string,
  data: PaddleEvent["data"],
) {
  const subscriptionId = data.id;
  const customerId = data.customer_id ?? null;
  const customData = (data.custom_data ?? {}) as Record<string, string>;
  const userId = customData.user_id;

  if (!userId) {
    console.warn("[paddle-webhook] subscription missing user_id in custom_data", subscriptionId);
    return;
  }

  const priceId = data.items?.[0]?.price?.id ?? null;
  const planId = priceId ? await resolvePlanIdFromPriceId(admin, priceId) : null;

  const billingCycle: "monthly" | "annual" =
    customData.billing_cycle === "annual" ? "annual" : "monthly";

  // Map Paddle status → our internal status string
  // Paddle: active, trialing, past_due, paused, canceled
  const paddleStatus = (data.status ?? "active") as string;
  const status =
    type === "subscription.canceled"
      ? "canceled"
      : paddleStatus;

  const currentPeriodEnd = data.current_billing_period?.ends_at ?? null;
  const cancelAt =
    data.scheduled_change?.action === "cancel" && data.scheduled_change?.effective_at
      ? data.scheduled_change.effective_at
      : null;

  const update: Record<string, unknown> = {
    paddle_subscription_id: subscriptionId,
    paddle_customer_id: customerId,
    paddle_price_id: priceId,
    status,
    billing_cycle: billingCycle,
    current_period_end: currentPeriodEnd,
    cancel_at: cancelAt,
  };
  if (planId) update.plan_id = planId;

  // Upsert by user_id (UNIQUE constraint)
  const { error } = await admin
    .from("subscriptions")
    .upsert({ user_id: userId, plan_id: planId ?? "trial", ...update }, { onConflict: "user_id" });

  if (error) {
    console.error("[paddle-webhook] subscription upsert failed", error);
    throw error;
  }

  console.log("[paddle-webhook]", type, "user", userId, "plan", planId);

  // Notify user
  try {
    const { notifyUser } = await import("@/lib/notifications.server");
    if (type === "subscription.created" || type === "subscription.activated") {
      await notifyUser(userId, { type: "billing", title: "Subscription activated", body: planId ? `Your ${planId} plan is now active.` : "Your subscription is active.", link: "/billing", severity: "success" });
    } else if (type === "subscription.canceled") {
      await notifyUser(userId, { type: "billing", title: "Subscription canceled", body: "Your subscription has been canceled.", link: "/billing", severity: "warning" });
    } else if (type === "subscription.updated" && planId) {
      await notifyUser(userId, { type: "billing", title: "Plan updated", body: `You're now on the ${planId} plan.`, link: "/billing", severity: "info" });
    } else if (type === "subscription.past_due" || status === "past_due") {
      await notifyUser(userId, { type: "billing", title: "Payment past due", body: "Please update your payment method.", link: "/billing", severity: "error" });
    }
  } catch (e) {
    console.error("[paddle-webhook] notify failed", e);
  }
}

async function handleTransactionEvent(
  admin: ReturnType<typeof createClient<Database>>,
  type: string,
  data: PaddleEvent["data"],
) {
  const customData = (data.custom_data ?? {}) as Record<string, string>;
  const userId = customData.user_id;
  if (!userId) {
    // Renewal transactions may not carry custom_data; fall back to subscription_id lookup.
    const subId = data.subscription_id ?? null;
    if (!subId) return;
    const { data: sub } = await admin
      .from("subscriptions")
      .select("user_id")
      .eq("paddle_subscription_id", subId)
      .maybeSingle();
    if (!sub) return;
    console.log("[paddle-webhook]", type, "for subscription", subId, "user", sub.user_id);
    return;
  }
  console.log("[paddle-webhook]", type, "user", userId);
  try {
    const { notifyUser } = await import("@/lib/notifications.server");
    if (type === "transaction.completed") {
      await notifyUser(userId, { type: "billing", title: "Payment received", body: "Thanks! Your payment was processed successfully.", link: "/billing", severity: "success" });
    } else if (type === "transaction.payment_failed") {
      await notifyUser(userId, { type: "billing", title: "Payment failed", body: "We couldn't process your last payment. Please update your card.", link: "/billing", severity: "error" });
    }
  } catch (e) {
    console.error("[paddle-webhook] notify failed", e);
  }
  // Future: insert invoice record, increment failed-payment counter, send email.
}

async function resolvePlanIdFromPriceId(
  admin: ReturnType<typeof createClient<Database>>,
  priceId: string,
): Promise<string | null> {
  const { data, error } = await admin
    .from("plans")
    .select("id")
    .or(`paddle_price_monthly_id.eq.${priceId},paddle_price_yearly_id.eq.${priceId}`)
    .maybeSingle();
  if (error) {
    console.error("[paddle-webhook] plan lookup failed", error);
    return null;
  }
  return data?.id ?? null;
}
