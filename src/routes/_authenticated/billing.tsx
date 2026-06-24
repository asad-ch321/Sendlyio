import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Loader2, ExternalLink, Check, AlertTriangle, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  getMySubscription,
  listPublicPlans,
  getPaddlePortalUrl,
  type PlanDTO,
} from "@/lib/paddle/subscription.functions";
import { getMyCredits, listTopupPacks, type TopupPack } from "@/lib/credits.functions";
import { useCheckout, usePaddleConfigured } from "@/lib/paddle/client";
import { useAuth } from "@/hooks/use-auth";

const billingSearchSchema = z.object({
  checkout: z.string().optional(),
  plan: z.string().optional(),
  cycle: z.enum(["monthly", "annual"]).optional(),
  autocheckout: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/billing")({
  component: BillingPage,
  validateSearch: billingSearchSchema,
});

function formatDate(iso: string | null) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return null;
  }
}

function fmtUSD(cents: number) {
  return `$${(cents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function UsageBar({ label, used, total }: { label: string; used: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const over = used > total && total > 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className={`font-medium ${over ? "text-destructive" : ""}`}>
          {used.toLocaleString()} / {total.toLocaleString()}
        </span>
      </div>
      <Progress value={pct} className={over ? "[&>div]:bg-destructive" : ""} />
    </div>
  );
}

function BillingPage() {
  const { user } = useAuth();
  const search = useSearch({ from: "/_authenticated/billing" });

  const fetchSub = useServerFn(getMySubscription);
  const fetchPlans = useServerFn(listPublicPlans);
  const fetchPortal = useServerFn(getPaddlePortalUrl);
  const fetchCredits = useServerFn(getMyCredits);
  const fetchPacks = useServerFn(listTopupPacks);

  const subQ = useQuery({ queryKey: ["my-subscription"], queryFn: () => fetchSub() });
  const plansQ = useQuery({ queryKey: ["public-plans"], queryFn: () => fetchPlans() });
  const creditsQ = useQuery({ queryKey: ["my-credits"], queryFn: () => fetchCredits() });
  const packsQ = useQuery({ queryKey: ["topup-packs"], queryFn: () => fetchPacks() });

  const [cycle, setCycle] = useState<"monthly" | "annual">(search.cycle ?? "monthly");
  const { openCheckout, openTopupCheckout } = useCheckout();
  const { checked: paddleChecked, configured: paddleConfigured } = usePaddleConfigured();

  const portalMut = useMutation({
    mutationFn: () => fetchPortal(),
    onSuccess: ({ url }) => { window.location.href = url; },
    onError: (e: Error) => toast.error(e.message),
  });

  // Success toast on checkout return
  const toastedRef = useRef(false);
  useEffect(() => {
    if ((search.checkout === "success" || search.checkout === "topup") && !toastedRef.current) {
      toastedRef.current = true;
      toast.success(
        search.checkout === "topup"
          ? "Payment received! Your credits will appear in a few seconds."
          : "Subscription activated! It may take a few seconds to reflect.",
      );
      // Refetch a few times — Paddle webhook is async
      const id = setInterval(() => { subQ.refetch(); creditsQ.refetch(); }, 3000);
      const stop = setTimeout(() => clearInterval(id), 15000);
      return () => { clearInterval(id); clearTimeout(stop); };
    }
  }, [search.checkout, subQ, creditsQ]);

  const handleBuyTopup = async (pack: TopupPack) => {
    if (!user) return;
    if (!paddleConfigured) {
      toast.error("Checkout not configured. Please contact support.");
      return;
    }
    if (!pack.paddle_price_id) {
      toast.error(`${pack.name} pack isn't available yet.`);
      return;
    }
    await openTopupCheckout({
      priceId: pack.paddle_price_id,
      userEmail: user.email ?? "",
      userId: user.id,
      credits: pack.credits,
    });
  };

  // Auto-open checkout when arriving from signup with ?plan=...&autocheckout=1
  const autoOpenedRef = useRef(false);
  const targetPlan = useMemo(
    () => plansQ.data?.plans.find((p) => p.id === search.plan),
    [plansQ.data, search.plan],
  );
  useEffect(() => {
    if (autoOpenedRef.current) return;
    if (search.autocheckout !== "1" || !targetPlan || !user) return;
    const priceId = (search.cycle ?? "monthly") === "annual"
      ? targetPlan.paddle_price_yearly_id
      : targetPlan.paddle_price_monthly_id;
    if (!priceId || !paddleConfigured) return;
    autoOpenedRef.current = true;
    void openCheckout({
      priceId,
      userEmail: user.email ?? "",
      userId: user.id,
      planId: targetPlan.id,
      billingCycle: search.cycle ?? "monthly",
    });
  }, [search.autocheckout, search.cycle, targetPlan, user, openCheckout]);

  if (subQ.isLoading || plansQ.isLoading) {
    return (
      <div className="mx-auto max-w-7xl">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading billing…
        </div>
      </div>
    );
  }

  if (subQ.error || !subQ.data) {
    return (
      <div className="mx-auto max-w-7xl">
        <h1 className="text-3xl font-extrabold tracking-tight">Billing</h1>
        <p className="mt-4 text-sm text-destructive">Failed to load subscription. Refresh to retry.</p>
      </div>
    );
  }

  const { subscription, usage } = subQ.data;
  const otherPlans = (plansQ.data?.plans ?? []).filter((p) => p.id !== "trial" && p.id !== "beta");
  const currentPriceCents = subscription.billing_cycle === "annual"
    ? subscription.plan.annual_price_cents
    : subscription.plan.monthly_price_cents;

  const handleSwitch = async (plan: PlanDTO) => {
    if (!user) return;
    const priceId = cycle === "annual" ? plan.paddle_price_yearly_id : plan.paddle_price_monthly_id;
    if (!paddleConfigured) {
      toast.error("Checkout not configured. Please contact support.");
      return;
    }
    if (!priceId) {
      toast.error(`No ${cycle} price configured for ${plan.name} yet.`);
      return;
    }
    // If user already has a paid subscription, route them to portal for plan change
    if (subscription.paddle_subscription_id && subscription.plan.id !== "trial") {
      portalMut.mutate();
      return;
    }
    await openCheckout({
      priceId,
      userEmail: user.email ?? "",
      userId: user.id,
      planId: plan.id,
      billingCycle: cycle,
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your plan, credits, and invoices.</p>
      </div>

      {/* Credits */}
      <div className="glass rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-xl bg-primary/10">
              <Coins className="size-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Credits balance</p>
              <p className="text-3xl font-extrabold tabular-nums">
                {(creditsQ.data?.balance ?? 0).toLocaleString()}
              </p>
            </div>
          </div>
          <p className="max-w-xs text-xs text-muted-foreground">
            1 credit = 1 contact (verify + AI email). Top up anytime — top-up credits never expire.
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {(packsQ.data?.packs ?? []).map((pack) => (
            <div key={pack.id} className="rounded-xl border border-border/50 p-5 text-center">
              <h3 className="font-semibold">{pack.name}</h3>
              <div className="mt-1 text-2xl font-extrabold">{pack.credits.toLocaleString()}</div>
              <div className="text-xs text-muted-foreground">credits</div>
              <div className="mt-3 text-lg font-bold">{fmtUSD(pack.price_cents)}</div>
              <Button
                className="mt-4 w-full"
                size="sm"
                disabled={!pack.paddle_price_id}
                onClick={() => handleBuyTopup(pack)}
              >
                {pack.paddle_price_id ? "Buy credits" : "Coming soon"}
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* Current plan */}
      <div className="glass rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold">{subscription.plan.name}</h2>
              <StatusBadge status={subscription.status} cancelAt={subscription.cancel_at} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{subscription.plan.description}</p>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold">{fmtUSD(currentPriceCents)}</span>
              <span className="text-sm text-muted-foreground">
                /{subscription.billing_cycle === "annual" ? "yr" : "mo"}
              </span>
            </div>
            <div className="mt-3 space-y-1 text-sm text-muted-foreground">
              {subscription.status === "trialing" && subscription.trial_ends_at && (
                <p>Trial ends {formatDate(subscription.trial_ends_at)}</p>
              )}
              {subscription.cancel_at && (
                <p className="text-amber-400">Cancels on {formatDate(subscription.cancel_at)}</p>
              )}
              {!subscription.cancel_at && subscription.current_period_end && (
                <p>Renews on {formatDate(subscription.current_period_end)}</p>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {subscription.paddle_customer_id ? (
              <Button onClick={() => portalMut.mutate()} disabled={portalMut.isPending} variant="outline">
                {portalMut.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ExternalLink className="mr-2 size-4" />}
                Manage subscription
              </Button>
            ) : (
              <p className="max-w-xs text-xs text-muted-foreground">
                Subscribe below to unlock the billing portal (update card, view invoices, cancel).
              </p>
            )}
          </div>
        </div>

        {subscription.status === "past_due" && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 text-destructive" />
            <div>
              <p className="font-medium text-destructive">Payment failed</p>
              <p className="text-muted-foreground">Please update your payment method via Manage subscription.</p>
            </div>
          </div>
        )}
      </div>

      {/* Usage */}
      <div className="glass rounded-2xl p-6">
        <h2 className="mb-4 text-lg font-bold">Plan usage</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <UsageBar label="Inboxes" used={usage.inboxes_used} total={subscription.plan.max_inboxes} />
          <div>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Credits / month</span>
              <span className="font-medium">{subscription.plan.ai_credits.toLocaleString()}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Renews with your plan. Current balance shown above — top up anytime.
            </p>
          </div>
        </div>
      </div>

      {/* Plan switcher */}
      <div className="glass rounded-2xl p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Change plan</h2>
          <div className="inline-flex items-center gap-1 rounded-full border border-border/50 bg-background/40 p-1">
            <button
              onClick={() => setCycle("monthly")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${cycle === "monthly" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setCycle("annual")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${cycle === "annual" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Yearly <span className="ml-1 rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-bold text-primary">−20%</span>
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {otherPlans.map((p) => {
            const isCurrent = p.id === subscription.plan.id;
            const cents = cycle === "annual" ? p.annual_price_cents : p.monthly_price_cents;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-5 ${isCurrent ? "border-primary/50 bg-primary/5" : "border-border/50"}`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{p.name}</h3>
                  {isCurrent && <Badge variant="outline" className="border-primary/50 text-primary">Current</Badge>}
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold">
                    {cycle === "annual" ? fmtUSD(Math.round(cents / 12)) : fmtUSD(cents)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    /mo{cycle === "annual" ? ", billed yearly" : ""}
                  </span>
                </div>
                <ul className="mt-4 space-y-1.5 text-xs">
                  {p.features.slice(0, 5).map((f) => (
                    <li key={f} className="flex items-start gap-1.5">
                      <Check className="mt-0.5 size-3 shrink-0 text-primary" />
                      <span className="text-muted-foreground">{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  className="mt-5 w-full"
                  size="sm"
                  variant={isCurrent ? "outline" : "default"}
                  disabled={isCurrent || portalMut.isPending}
                  onClick={() => handleSwitch(p)}
                >
                  {isCurrent
                    ? "Current plan"
                    : subscription.paddle_subscription_id
                    ? "Switch plan"
                    : "Subscribe"}
                </Button>
              </div>
            );
          })}
        </div>

        {paddleChecked && !paddleConfigured && (
          <p className="mt-4 text-xs text-amber-400">
            Checkout is not yet configured. Add the Paddle client token to enable.
          </p>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status, cancelAt }: { status: string; cancelAt: string | null }) {
  if (cancelAt) return <Badge variant="outline" className="border-amber-500/50 text-amber-400">Canceling</Badge>;
  switch (status) {
    case "trialing":
      return <Badge variant="outline" className="border-blue-500/50 text-blue-400">Trial</Badge>;
    case "active":
      return <Badge variant="outline" className="border-emerald-500/50 text-emerald-400">Active</Badge>;
    case "past_due":
      return <Badge variant="destructive">Past due</Badge>;
    case "paused":
      return <Badge variant="outline">Paused</Badge>;
    case "canceled":
      return <Badge variant="outline" className="text-muted-foreground">Canceled</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}
