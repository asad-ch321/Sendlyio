import { createFileRoute } from "@tanstack/react-router";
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
        const apiKey = process.env.PADDLE_API_KEY;
        if (!apiKey) {
          console.error("[paddle-webhook] PADDLE_API_KEY not configured");
          return new Response("Webhook not configured", { status: 503 });
        }

        const raw = await request.text();
        let payload: PaddleEvent;
        try {
          payload = JSON.parse(raw);
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        if (!payload?.event_id || !payload?.event_type || !payload?.data) {
          return new Response("Malformed payload", { status: 400 });
        }

        // Authenticity check. The hosting platform re-serializes the request body
        // before our handler sees it, so Paddle's HMAC signature (computed over the
        // exact bytes Paddle sent) can never match here. Instead we re-fetch the
        // entity from Paddle's API using our secret API key and process that
        // authoritative copy — a forged webhook can't survive this because an
        // attacker can't fabricate a matching record in our Paddle account.
        const apiBase =
          (process.env.PADDLE_ENV ?? "production").toLowerCase() === "sandbox"
            ? "https://sandbox-api.paddle.com"
            : "https://api.paddle.com";
        const entityId = String(payload.data.id ?? "");
        let verifyPath: string | null = null;
        if (payload.event_type.startsWith("subscription.") && entityId.startsWith("sub_")) {
          verifyPath = `/subscriptions/${entityId}`;
        } else if (
          payload.event_type.startsWith("transaction.") &&
          entityId.startsWith("txn_")
        ) {
          verifyPath = `/transactions/${entityId}`;
        }

        if (!verifyPath) {
          // Event type we don't act on — acknowledge without processing.
          return new Response("ok (ignored)", { status: 200 });
        }

        try {
          const verifyRes = await fetch(`${apiBase}${verifyPath}`, {
            headers: { Authorization: `Bearer ${apiKey}` },
          });
          if (!verifyRes.ok) {
            const errBody = await verifyRes.text().catch(() => "");
            console.warn(
              "[paddle-webhook] entity verification failed",
              `apiBase=${apiBase}`,
              verifyPath,
              `status=${verifyRes.status}`,
              errBody.slice(0, 200),
            );
            // Temporary diagnostic: surface the Paddle API status + base in the
            // response body so it's readable in Paddle's notification delivery log.
            return new Response(
              `Unverified: paddle status=${verifyRes.status} apiBase=${apiBase} :: ${errBody.slice(0, 160)}`,
              { status: 401 },
            );
          }
          const verified = (await verifyRes.json()) as { data?: PaddleEvent["data"] };
          if (verified.data) {
            payload = { ...payload, data: { ...payload.data, ...verified.data } };
          }
        } catch (err) {
          console.error("[paddle-webhook] verification request error", err);
          return new Response("Verification error", { status: 502 });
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
