import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface PlanDTO {
  id: string;
  name: string;
  description: string | null;
  monthly_price_cents: number;
  annual_price_cents: number;
  max_inboxes: number;
  max_leads: number;
  max_emails_per_month: number;
  ai_credits: number;
  features: string[];
  sort_order: number;
  paddle_price_monthly_id: string | null;
  paddle_price_yearly_id: string | null;
}

export interface SubscriptionDTO {
  plan: PlanDTO;
  status: string;
  billing_cycle: "monthly" | "annual";
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at: string | null;
  paddle_subscription_id: string | null;
  paddle_customer_id: string | null;
}

export interface UsageDTO {
  leads_used: number;
  sends_used: number;
  ai_gens_used: number;
  verifications_used: number;
  period_start: string | null;
  period_end: string | null;
  inboxes_used: number;
}

/** Public — how many Beta founding-member spots are still available (out of 20). */
export const getBetaSpotsRemaining = createServerFn({ method: "GET" }).handler(async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
  );
  const { data, error } = await supabase.rpc("beta_spots_remaining");
  if (error) {
    console.error("[getBetaSpotsRemaining]", error);
    return { remaining: 20, error: "Failed to load spots" as string | null };
  }
  return { remaining: Number(data ?? 20), error: null as string | null };
});

/** Authenticated — reserve a Beta founding-member spot for the current user. */
export const reserveBetaSpot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase.rpc("reserve_beta_spot");
    if (error) {
      console.error("[reserveBetaSpot]", error);
      return { ok: false, error: "Failed to reserve spot" };
    }
    const result = (data ?? {}) as { ok?: boolean; error?: string; already?: boolean; status?: string };
    return {
      ok: !!result.ok,
      already: !!result.already,
      status: result.status ?? null,
      error: result.error ?? null,
    };
  });

/** Public — list active plans for the pricing page. */
export const listPublicPlans = createServerFn({ method: "GET" }).handler(async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
  );
  const { data, error } = await supabase
    .from("plans")
    .select("*")
    .eq("is_public", true)
    .order("sort_order", { ascending: true });
  if (error) {
    console.error("[listPublicPlans]", error);
    return { plans: [] as PlanDTO[], error: "Failed to load plans" };
  }
  const plans = (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description ?? null,
    monthly_price_cents: p.monthly_price_cents,
    annual_price_cents: p.annual_price_cents,
    max_inboxes: p.max_inboxes,
    max_leads: p.max_leads,
    max_emails_per_month: p.max_emails_per_month,
    ai_credits: p.ai_credits,
    features: Array.isArray(p.features) ? (p.features as string[]) : [],
    sort_order: p.sort_order ?? 0,
    paddle_price_monthly_id: p.paddle_price_monthly_id ?? null,
    paddle_price_yearly_id: p.paddle_price_yearly_id ?? null,
  })) satisfies PlanDTO[];
  return { plans, error: null };
});

/** Authenticated — current user's subscription + plan + current-period usage. */
export const getMySubscription = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // 1. Subscription row (create a default 'trial' one if missing).
    const { data: subRow, error: subErr } = await supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (subErr) {
      console.error("[getMySubscription] sub fetch", subErr);
      throw new Error("Failed to load subscription");
    }

    let sub = subRow;
    if (!sub) {
      // Subscriptions are service-role only (writes flow through Paddle webhook).
      // Use admin client to create the initial trial row.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: inserted, error: insErr } = await supabaseAdmin
        .from("subscriptions")
        .insert({ user_id: userId, plan_id: "trial", status: "active", billing_cycle: "monthly" })
        .select("*")
        .single();
      if (insErr) {
        console.error("[getMySubscription] sub insert", insErr);
        throw new Error("Failed to initialize subscription");
      }
      sub = inserted;
    }


    // 2. Plan
    const { data: planRow, error: planErr } = await supabase
      .from("plans")
      .select("*")
      .eq("id", sub.plan_id)
      .single();
    if (planErr || !planRow) {
      console.error("[getMySubscription] plan fetch", planErr);
      throw new Error("Plan not found");
    }

    const plan: PlanDTO = {
      id: planRow.id,
      name: planRow.name,
      description: planRow.description ?? null,
      monthly_price_cents: planRow.monthly_price_cents,
      annual_price_cents: planRow.annual_price_cents,
      max_inboxes: planRow.max_inboxes,
      max_leads: planRow.max_leads,
      max_emails_per_month: planRow.max_emails_per_month,
      ai_credits: planRow.ai_credits,
      features: Array.isArray(planRow.features) ? (planRow.features as string[]) : [],
      sort_order: planRow.sort_order ?? 0,
      paddle_price_monthly_id: planRow.paddle_price_monthly_id ?? null,
      paddle_price_yearly_id: planRow.paddle_price_yearly_id ?? null,
    };

    const subscription: SubscriptionDTO = {
      plan,
      status: sub.status,
      billing_cycle: (sub.billing_cycle as "monthly" | "annual") ?? "monthly",
      trial_ends_at: sub.trial_ends_at,
      current_period_end: sub.current_period_end,
      cancel_at: sub.cancel_at,
      paddle_subscription_id: sub.paddle_subscription_id,
      paddle_customer_id: sub.paddle_customer_id,
    };

    // 3. Current usage meter
    const { data: meter } = await supabase
      .from("usage_meters")
      .select("*")
      .eq("user_id", userId)
      .order("period_end", { ascending: false })
      .limit(1)
      .maybeSingle();

    // 4. Inboxes count
    const { count: inboxCount } = await supabase
      .from("inboxes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);

    const usage: UsageDTO = {
      leads_used: meter?.leads_used ?? 0,
      sends_used: meter?.sends_used ?? 0,
      ai_gens_used: meter?.ai_gens_used ?? 0,
      verifications_used: meter?.verifications_used ?? 0,
      period_start: meter?.period_start ?? null,
      period_end: meter?.period_end ?? null,
      inboxes_used: inboxCount ?? 0,
    };

    return { subscription, usage };
  });

/** Authenticated — record a cancellation intent. Real cancellation happens via Paddle portal/webhook. */
export const requestCancelSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ reason: z.string().max(500).optional() }).parse(input))
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("paddle_subscription_id, current_period_end")
      .eq("user_id", userId)
      .maybeSingle();
    if (!sub?.paddle_subscription_id) {
      throw new Error("No active paid subscription to cancel");
    }
    // The actual cancellation is performed via Paddle's customer portal.
    // This endpoint exists to centralise the cancel UX; portal link is returned.
    return {
      portal_required: true,
      message: "Please use the Paddle customer portal link in your billing email to confirm cancellation.",
    };
  });

/**
 * Authenticated — returns a one-time Paddle customer portal URL.
 * Requires the user to have a paddle_customer_id (i.e. completed at least one checkout).
 */
export const getPaddlePortalUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: sub, error } = await supabase
      .from("subscriptions")
      .select("paddle_customer_id, paddle_subscription_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      console.error("[getPaddlePortalUrl] sub fetch", error);
      throw new Error("Failed to load subscription");
    }
    if (!sub?.paddle_customer_id) {
      throw new Error("No billing portal available yet. Subscribe to a plan first.");
    }

    const apiKey = process.env.PADDLE_API_KEY;
    if (!apiKey) {
      console.error("[getPaddlePortalUrl] PADDLE_API_KEY missing");
      throw new Error("Billing portal not configured");
    }
    const env = (process.env.PADDLE_ENV ?? "sandbox").toLowerCase();
    const base = env === "live" || env === "production"
      ? "https://api.paddle.com"
      : "https://sandbox-api.paddle.com";

    const body: Record<string, unknown> = {};
    if (sub.paddle_subscription_id) {
      body.subscription_ids = [sub.paddle_subscription_id];
    }

    const resp = await fetch(`${base}/customers/${sub.paddle_customer_id}/portal-sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      console.error("[getPaddlePortalUrl] paddle error", resp.status, txt);
      throw new Error("Could not open billing portal");
    }
    const json = (await resp.json()) as {
      data?: { urls?: { general?: { overview?: string } } };
    };
    const url = json.data?.urls?.general?.overview;
    if (!url) {
      console.error("[getPaddlePortalUrl] no overview url in response", json);
      throw new Error("Portal URL missing in Paddle response");
    }
    return { url };
  });

