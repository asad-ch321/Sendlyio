import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import { Check, Sparkles, Crown } from "lucide-react";
import { toast } from "sonner";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  listPublicPlans,
  getBetaSpotsRemaining,
  reserveBetaSpot,
  type PlanDTO,
} from "@/lib/paddle/subscription.functions";
import { useCheckout, paddleConfigured } from "@/lib/paddle/client";
import { useAuth } from "@/hooks/use-auth";

const faqs = [
  { q: "What is the Beta — Founding Member plan?", a: "Limited to the first 20 people. $15/mo locked forever, full platform access, direct founder support. Once spots are gone, this plan disappears." },
  { q: "Is there a free trial?", a: "Yes — every paid plan (except Beta) includes a 14-day free trial. No credit card required to start." },
  { q: "Can I add more inboxes?", a: "Yes. Additional inboxes are $20/mo each and can be added from your billing settings — no need to upgrade your whole plan." },
  { q: "Do you provide email warmup?", a: "Yes. Built-in warmup is included on Beta, Starter, Growth, and Agency. It runs automatically and keeps your reputation high." },
  { q: "Can I cancel anytime?", a: "Yes. No contracts. Cancel from your dashboard in one click. See our refund policy for the 7-day money-back window." },
  { q: "Who processes the payments?", a: "Payments are processed by Paddle, our merchant of record. Paddle handles VAT, sales tax, and compliance automatically." },
];

export const Route = createFileRoute("/pricing")({
  component: PricingPage,
  head: () => ({
    meta: [
      { title: "Pricing — Sendlyio Cold Email Plans" },
      { name: "description", content: "Simple, transparent pricing for cold email at scale. Beta founding-member plan from $15/mo, only 20 spots." },
      { property: "og:title", content: "Pricing — Sendlyio" },
      { property: "og:description", content: "Founding-member Beta plan $15/mo, only 20 spots. Other plans from $25/mo." },
      { property: "og:url", content: "https://sendlyio.com/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://sendlyio.com/pricing" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }),
      },
    ],
  }),
});

function formatPrice(cents: number, cycle: "monthly" | "annual") {
  if (cents === 0) return { price: "Free", cadence: "" };
  const dollars = cents / 100;
  if (cycle === "annual") {
    return { price: `$${Math.round(dollars / 12)}`, cadence: "/mo, billed yearly" };
  }
  return { price: `$${Math.round(dollars)}`, cadence: "/mo" };
}

function PricingPage() {
  const fetchPlans = useServerFn(listPublicPlans);
  const fetchSpots = useServerFn(getBetaSpotsRemaining);
  const reserveSpot = useServerFn(reserveBetaSpot);
  const navigate = useNavigate();

  const { data: plansData } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => fetchPlans(),
  });
  const { data: spotsData, refetch: refetchSpots } = useQuery({
    queryKey: ["beta-spots"],
    queryFn: () => fetchSpots(),
    refetchInterval: 30_000,
  });

  const allPlans = (plansData?.plans ?? []).filter((p) => p.id !== "trial");
  const betaPlan = allPlans.find((p) => p.id === "beta") ?? null;
  const otherPlans = allPlans.filter((p) => p.id !== "beta");

  const remaining = spotsData?.remaining ?? 20;
  const soldOut = remaining <= 0;

  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [reserving, setReserving] = useState(false);
  const { user } = useAuth();
  const { openCheckout } = useCheckout();

  const handleCta = async (plan: PlanDTO) => {
    if (!user) {
      window.location.href = `/signup?plan=${plan.id}&cycle=${cycle}`;
      return;
    }
    const priceId = cycle === "annual" ? plan.paddle_price_yearly_id : plan.paddle_price_monthly_id;
    if (!priceId || !paddleConfigured) {
      window.location.href = "/billing";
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

  const handleBetaCta = async () => {
    if (soldOut) return;
    if (!user) {
      window.location.href = `/signup?plan=beta`;
      return;
    }
    setReserving(true);
    const res = await reserveSpot();
    setReserving(false);
    await refetchSpots();
    if (!res.ok) {
      toast.error(res.error === "sold_out" ? "All 20 spots have been claimed." : res.error ?? "Could not reserve spot");
      return;
    }
    toast.success(res.already ? "You're already a founding member!" : "Founding spot reserved 🎉");
    navigate({ to: "/dashboard" });
  };

  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-6 pt-20 pb-12 text-center md:pt-28">
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
          Simple, <span className="text-gradient">transparent pricing</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Start with our limited Founding Member plan, or pick a standard plan with a 14-day free trial.
        </p>

        <div className="mt-8 inline-flex items-center gap-1 rounded-full border border-border/50 bg-background/40 p-1">
          <button
            onClick={() => setCycle("monthly")}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              cycle === "monthly" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setCycle("annual")}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              cycle === "annual" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Yearly <span className="ml-1 rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-bold text-primary">−20%</span>
          </button>
        </div>
      </section>

      {/* Beta hero card */}
      {betaPlan && (
        <section className="mx-auto max-w-6xl px-6 pb-8">
          <div className="relative rounded-3xl p-[1.5px] bg-gradient-to-r from-primary via-fuchsia-500 to-primary shadow-[0_0_80px_-20px_hsl(var(--primary)/0.6)]">
            <div className="relative rounded-[calc(1.5rem-1.5px)] bg-background/95 p-8 md:p-10">
              {/* Top center badge */}
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary via-fuchsia-500 to-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-foreground shadow-lg">
                <Crown className="size-3" /> Founding Member
              </div>

              {/* Urgency badge */}
              <div className="absolute right-4 top-4 md:right-6 md:top-6">
                <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  soldOut
                    ? "bg-muted text-muted-foreground"
                    : "bg-fuchsia-500/15 text-fuchsia-300 ring-1 ring-fuchsia-500/30"
                }`}>
                  {!soldOut && <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-fuchsia-400 opacity-75"></span><span className="relative inline-flex h-2 w-2 rounded-full bg-fuchsia-500"></span></span>}
                  {soldOut ? "All spots claimed" : `Only ${remaining} of 20 spots left`}
                </div>
              </div>

              <div className="grid gap-8 md:grid-cols-2 md:items-center">
                <div>
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-primary">
                    <Sparkles className="size-3.5" /> Limited Beta
                  </div>
                  <h2 className="mt-3 text-3xl font-extrabold md:text-4xl">{betaPlan.name}</h2>
                  <p className="mt-2 text-muted-foreground">{betaPlan.description}</p>

                  <div className="mt-6 flex items-baseline gap-2">
                    <span className="text-5xl font-extrabold">$15</span>
                    <span className="text-sm text-muted-foreground">/mo</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-primary">🔒 Price locked forever</p>

                  <Button
                    onClick={handleBetaCta}
                    disabled={reserving || soldOut}
                    className="mt-6 w-full md:w-auto gradient-primary border-0 text-primary-foreground px-8"
                    size="lg"
                  >
                    {reserving ? "Reserving…" : soldOut ? "Sold Out" : "Claim Founding Spot"}
                  </Button>
                  {cycle === "annual" && !soldOut && (
                    <p className="mt-2 text-xs text-muted-foreground">Beta is monthly-only — yearly toggle doesn't apply.</p>
                  )}
                </div>

                <ul className="space-y-3 md:border-l md:border-border/40 md:pl-8">
                  {betaPlan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Standard plans */}
      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="grid gap-6 md:grid-cols-3">
          {otherPlans.map((p) => {
            const highlight = p.id === "growth";
            const cents = cycle === "annual" ? p.annual_price_cents : p.monthly_price_cents;
            const { price, cadence } = formatPrice(cents, cycle);
            return (
              <div
                key={p.id}
                className={`relative rounded-3xl p-8 ${highlight ? "glass-strong ring-2 ring-primary/40" : "glass"}`}
              >
                {highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                    Most popular
                  </div>
                )}
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
                <div className="mt-5 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold">{price}</span>
                  <span className="text-sm text-muted-foreground">{cadence}</span>
                </div>
                <ul className="mt-6 space-y-3">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  className={`mt-8 w-full ${highlight ? "gradient-primary border-0 text-primary-foreground" : ""}`}
                  variant={highlight ? "default" : "outline"}
                  onClick={() => handleCta(p)}
                >
                  Start 14-day trial
                </Button>
              </div>
            );
          })}
        </div>

        {allPlans.length === 0 && (
          <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
            Loading plans…
          </div>
        )}
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-24">
        <h2 className="mb-6 text-center text-3xl font-extrabold tracking-tight">Frequently asked questions</h2>
        <div className="glass rounded-2xl p-2">
          <Accordion type="single" collapsible>
            {faqs.map((f, i) => (
              <AccordionItem key={i} value={`item-${i}`} className="border-border/50">
                <AccordionTrigger className="px-4 text-left">{f.q}</AccordionTrigger>
                <AccordionContent className="px-4 text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          See our <Link to="/refund-policy" className="underline">refund policy</Link> and <Link to="/anti-spam-policy" className="underline">anti-spam policy</Link>.
        </p>
      </section>
    </PublicLayout>
  );
}
