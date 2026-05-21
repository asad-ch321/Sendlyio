import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Sparkles, Inbox, Shield, Zap, Mail, BarChart3,
  ArrowRight, Check, Star, Brain, Target, Send,
} from "lucide-react";
import { PublicLayout } from "@/components/public/PublicLayout";

export const Route = createFileRoute("/")({
  component: Landing,
  head: () => ({
    meta: [
      { title: "Sendlyio — AI cold email that actually replies" },
      { name: "description", content: "Sendlyio is the AI-native cold outreach platform. Connect unlimited inboxes, generate hyper-personalized sequences, and book meetings on autopilot." },
      { property: "og:title", content: "Sendlyio — AI cold email that actually replies" },
      { property: "og:description", content: "Connect unlimited inboxes, generate AI-personalized sequences, and book meetings on autopilot — without burning your domains." },
      { property: "og:url", content: "https://sendly-ai-spark.lovable.app/" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Sendlyio" },
    ],
    links: [{ rel: "canonical", href: "https://sendly-ai-spark.lovable.app/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Sendlyio",
          url: "https://sendly-ai-spark.lovable.app/",
          description: "AI-native cold outreach platform for sending hyper-personalized email campaigns at scale.",
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "Sendlyio",
          applicationCategory: "Cold Email Outreach",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }),
      },
    ],
  }),
});

function Landing() {
  return (
    <PublicLayout>
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-6 pt-16 pb-20 text-center md:pt-24">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs backdrop-blur">
          <Sparkles className="size-3 text-primary" />
          <span className="font-medium text-primary">AI-native cold outreach, built for 2026</span>
        </div>
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-7xl">
          Cold email that <span className="text-gradient">actually replies</span>.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
          Connect unlimited inboxes, generate hyper-personalized sequences with AI, and book meetings on autopilot — without burning your domains.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link to="/signup">
            <Button size="lg" className="gradient-primary border-0 text-primary-foreground">
              Start free <ArrowRight className="ml-2 size-4" />
            </Button>
          </Link>
          <Link to="/features">
            <Button size="lg" variant="outline">See how it works</Button>
          </Link>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">No credit card required · 14-day free trial</p>

        {/* Trust strip */}
        <div className="mt-14 grid grid-cols-2 gap-6 text-center sm:grid-cols-4">
          {[
            { v: "12M+", l: "Emails sent" },
            { v: "38%", l: "Avg open rate" },
            { v: "9.4%", l: "Avg reply rate" },
            { v: "2,400+", l: "Teams onboard" },
          ].map((s) => (
            <div key={s.l} className="glass rounded-2xl p-4">
              <div className="font-mono text-2xl font-bold text-gradient">{s.v}</div>
              <div className="mt-1 text-xs text-muted-foreground">{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Everything you need to book more meetings</h2>
          <p className="mt-3 text-muted-foreground">From inbox warmup to AI personalization to reply detection — Sendlyio handles the entire outbound stack.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Inbox, title: "Multi-inbox sending", desc: "Connect Gmail & Outlook accounts. Rotate sends to protect deliverability." },
            { icon: Sparkles, title: "AI personalization", desc: "Generate subjects, openers, and full sequences from a lead profile." },
            { icon: Shield, title: "Inbox health scoring", desc: "Real-time deliverability score, warmup, and bounce protection." },
            { icon: Zap, title: "Smart scheduling", desc: "Per-timezone send windows, daily caps, and auto-pause on issues." },
            { icon: Mail, title: "Reply detection", desc: "Auto-stop sequences when prospects reply or bounce." },
            { icon: BarChart3, title: "Pipeline analytics", desc: "Open, reply, and meeting rates per campaign and per inbox." },
          ].map(({ icon: Icon, title, desc }) => (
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

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">From zero to replies in three steps</h2>
          <p className="mt-3 text-muted-foreground">Get a campaign live in under 15 minutes.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Inbox, n: "01", title: "Connect inboxes", desc: "Plug in Gmail, Outlook, or SMTP. We auto-warm and monitor each one." },
            { icon: Brain, title: "Generate with AI", n: "02", desc: "Paste a lead list. Sendlyio writes openers and follow-ups for each prospect." },
            { icon: Target, n: "03", title: "Launch & book", desc: "Sequences send on smart schedules. Replies land in your inbox, ready to close." },
          ].map(({ icon: Icon, n, title, desc }) => (
            <div key={n} className="glass-strong relative rounded-2xl p-6">
              <div className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">{n}</div>
              <Icon className="mb-4 size-6 text-primary" />
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Loved by outbound teams</h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { q: "We replaced three tools with Sendlyio and tripled our reply rate in 30 days.", a: "Sara K.", r: "Head of Growth, Lumen" },
            { q: "The AI personalization is genuinely good — prospects think a human wrote it.", a: "Marco D.", r: "Founder, Northbeam" },
            { q: "Best deliverability we've ever had. Our domain health has never been this clean.", a: "Priya R.", r: "SDR Lead, Aether" },
          ].map((t) => (
            <div key={t.a} className="glass rounded-2xl p-6">
              <div className="mb-3 flex gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="size-4 fill-primary text-primary" />
                ))}
              </div>
              <p className="text-sm leading-relaxed">"{t.q}"</p>
              <div className="mt-4 text-xs">
                <div className="font-semibold">{t.a}</div>
                <div className="text-muted-foreground">{t.r}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="mx-auto max-w-5xl px-6 pb-24">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Simple, scale-friendly pricing</h2>
          <p className="mt-3 text-muted-foreground">Start free. Upgrade when your pipeline takes off.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { name: "Starter", price: "$25", desc: "For solo founders starting outreach", features: ["1 inbox", "1 active campaign", "500 leads / mo", "Full AI agent"] },
            { name: "Growth", price: "$47", desc: "For active outbound teams", features: ["3 inboxes", "5 active campaigns", "1,000 leads / mo", "Reply triage + A/B testing"], featured: true },
            { name: "Agency", price: "$129", desc: "For agencies & high-volume teams", features: ["10 inboxes", "Unlimited campaigns", "5,000 leads / mo", "Priority support + API"] },
          ].map((p) => (
            <div
              key={p.name}
              className={`relative rounded-2xl p-6 ${p.featured ? "glass-strong border-2 border-primary/50" : "glass"}`}
            >
              {p.featured && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                  Most popular
                </div>
              )}
              <div className="font-semibold">{p.name}</div>
              <div className="mt-2">
                <span className="font-mono text-4xl font-bold">{p.price}</span>
                <span className="text-sm text-muted-foreground">/mo</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{p.desc}</p>
              <ul className="mt-5 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-8 text-center">
          <Link to="/pricing" className="text-sm text-primary hover:underline">
            See full pricing →
          </Link>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-4xl px-6 pb-24 text-center">
        <div className="glass-strong rounded-3xl p-12">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-primary/10">
            <Send className="size-6 text-primary" />
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Ready to fill your pipeline?</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Join thousands of teams sending smarter cold email with Sendlyio. Free to start, no credit card required.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/signup">
              <Button size="lg" className="gradient-primary border-0 text-primary-foreground">
                Create free account <ArrowRight className="ml-2 size-4" />
              </Button>
            </Link>
            <Link to="/contact">
              <Button size="lg" variant="outline">Talk to sales</Button>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
