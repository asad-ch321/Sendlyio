import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";

export const Route = createFileRoute("/pricing")({
  component: PricingPage,
  head: () => ({
    meta: [
      { title: "Pricing — Sendlyio Cold Email Plans" },
      { name: "description", content: "Simple, transparent pricing for cold email at scale. Start free. Upgrade when you grow. No per-inbox fees." },
      { property: "og:title", content: "Pricing — Sendlyio" },
      { property: "og:description", content: "Simple, transparent pricing. No per-inbox fees. Scale outreach without surprises." },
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

const plans = [
  {
    name: "Starter",
    price: "$0",
    cadence: "/forever",
    desc: "Test the waters with one inbox.",
    features: ["1 inbox", "500 leads", "1,000 emails/mo", "Basic AI personalization", "Email verification"],
    cta: "Start free",
    highlight: false,
  },
  {
    name: "Growth",
    price: "$49",
    cadence: "/mo",
    desc: "For founders and SDRs who send daily.",
    features: ["10 inboxes", "10,000 leads", "30,000 emails/mo", "Full AI agent", "Warmup included", "Reply detection + triage", "A/B testing"],
    cta: "Start 7-day trial",
    highlight: true,
  },
  {
    name: "Scale",
    price: "$149",
    cadence: "/mo",
    desc: "For agencies running outreach for clients.",
    features: ["Unlimited inboxes", "100,000 leads", "200,000 emails/mo", "Workspaces", "API access", "Priority support", "Custom tracking domains"],
    cta: "Talk to sales",
    highlight: false,
  },
];

const faqs = [
  { q: "Is there a free trial?", a: "Yes — every paid plan includes a 14-day free trial. No credit card required to start." },
  { q: "Are there per-inbox fees?", a: "No. Connect as many inboxes as your plan allows — no surprise charges per address." },
  { q: "Do you provide email warmup?", a: "Yes. Built-in warmup is included on Growth and Scale. It runs automatically and keeps your reputation high." },
  { q: "Can I cancel anytime?", a: "Yes. No contracts. Cancel from your dashboard in one click." },
  { q: "Do you have a free trial?", a: "Starter is free forever. Growth includes a 7-day full-feature trial." },
];

function PricingPage() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-6 pt-20 pb-12 text-center md:pt-28">
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
          Simple, <span className="text-gradient">transparent pricing</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          No per-inbox fees. No hidden charges. Start free, scale when you're ready.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="grid gap-6 lg:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`relative rounded-3xl p-8 ${p.highlight ? "glass-strong ring-2 ring-primary/40" : "glass"}`}
            >
              {p.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                  Most popular
                </div>
              )}
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.desc}</p>
              <div className="mt-5 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold">{p.price}</span>
                <span className="text-sm text-muted-foreground">{p.cadence}</span>
              </div>
              <ul className="mt-6 space-y-3">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link to="/signup" className="mt-8 block">
                <Button
                  className={`w-full ${p.highlight ? "gradient-primary border-0 text-primary-foreground" : ""}`}
                  variant={p.highlight ? "default" : "outline"}
                >
                  {p.cta}
                </Button>
              </Link>
            </div>
          ))}
        </div>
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
      </section>
    </PublicLayout>
  );
}
