import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import { DollarSign, Users, TrendingUp, Gift } from "lucide-react";

export const Route = createFileRoute("/partners")({
  component: PartnersPage,
  head: () => ({
    meta: [
      { title: "Partner Program — Earn 30% Recurring with Sendlyio" },
      { name: "description", content: "Earn 30% recurring commission on every Sendlyio customer you refer. Pays for 12 months. No cap." },
      { property: "og:title", content: "Sendlyio Partner Program" },
      { property: "og:description", content: "Earn 30% recurring on every referral, for 12 months. Join the affiliate program." },
    ],
    links: [{ rel: "canonical", href: "/partners" }],
  }),
});

const perks = [
  { icon: DollarSign, title: "30% recurring", desc: "Earn 30% of every monthly payment for the first 12 months of every customer you refer." },
  { icon: Users, title: "No cap", desc: "Refer 1 customer or 1,000 — no caps, no tiers, no quotas." },
  { icon: TrendingUp, title: "90-day cookie", desc: "Get credit for any signup within 90 days of clicking your link." },
  { icon: Gift, title: "Launch bonus", desc: "$500 bonus when you hit 10 paying referrals in your first 90 days." },
];

function PartnersPage() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-6 pt-20 pb-12 text-center md:pt-28">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs text-primary">
          <Gift className="size-3" /> Partner program
        </div>
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
          Earn <span className="text-gradient">30% recurring</span> on every referral
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Help your audience send better cold email. Get paid every month they stay a customer.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {perks.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="glass rounded-2xl p-6">
              <div className="mb-4 grid size-10 place-items-center rounded-xl bg-accent">
                <Icon className="size-5 text-accent-foreground" />
              </div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-24 text-center">
        <div className="glass-strong rounded-3xl p-12">
          <h2 className="text-3xl font-extrabold tracking-tight">Apply to the program</h2>
          <p className="mt-3 text-muted-foreground">
            The affiliate program opens with our public launch on August 1, 2026. Drop us a line and we'll prioritize your application.
          </p>
          <Link to="/contact" className="mt-6 inline-block">
            <Button size="lg" className="gradient-primary border-0 text-primary-foreground">
              Apply now
            </Button>
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
