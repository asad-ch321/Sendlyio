import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  listPublicPlans,
  type PlanDTO,
} from "@/lib/paddle/subscription.functions";
import { useCheckout, paddleConfigured } from "@/lib/paddle/client";
import { useAuth } from "@/hooks/use-auth";

const faqs = [
  { q: "How do credits work?", a: "1 credit = 1 contact (email verification + AI-written email). Every account starts with 100 free credits — no card required. Paid plans include monthly credits, and you can top up anytime; top-up credits never expire." },
  { q: "What happens if I run out of credits?", a: "Your campaigns simply pause for new contacts until you top up or your monthly credits renew. You're never charged for more than you buy." },
  { q: "Do you provide email warmup?", a: "Yes. Built-in warmup is included on Starter, Growth, and Agency. It runs automatically and keeps your reputation high." },
  { q: "Can I cancel anytime?", a: "Yes. No contracts. Cancel from your dashboard in one click. See our refund policy for the 7-day money-back window." },
  { q: "Who processes the payments?", a: "Payments are processed by Paddle, our merchant of record. Paddle handles VAT, sales tax, and compliance automatically." },
];

export const Route = createFileRoute("/pricing")({
  component: PricingPage,
  head: () => ({
    meta: [
      { title: "Pricing — Sendlyio Cold Email Plans" },
      { name: "description", content: "Simple, credit-based pricing for cold email at scale. 1 credit = 1 contact. Paid plans from $29/mo, plus 100 free credits to start." },
      { property: "og:title", content: "Pricing — Sendlyio" },
      { property: "og:description", content: "Simple, credit-based pricing for cold email at scale. 1 credit = 1 contact. Paid plans from $29/mo, plus 100 free credits to start." },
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

  const { data: plansData } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => fetchPlans(),
  });

  const allPlans = (plansData?.plans ?? []).filter((p) => p.id !== "trial" && p.id !== "beta");

  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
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

  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-6 pt-20 pb-12 text-center md:pt-28">
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
          Simple, <span className="text-gradient">transparent pricing</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Pay only for what you use — <span className="font-semibold text-foreground">1 credit = 1 contact</span>. Start free with 100 credits, no credit card required.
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

      {/* Standard plans */}
      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="grid gap-6 md:grid-cols-3">
          {allPlans.map((p) => {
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
                <div className="mt-1 text-sm font-semibold text-primary">
                  {p.ai_credits.toLocaleString()} credits / month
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
                  Get started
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
