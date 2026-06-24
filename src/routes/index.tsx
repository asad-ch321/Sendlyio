import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import {
  Sparkles, Inbox, ShieldCheck, Mail,
  ArrowRight, Check, Bot, Target, Send, BadgeCheck, Wand2, MessageSquare, Flame,
} from "lucide-react";
import { PublicLayout } from "@/components/public/PublicLayout";
import { listPublicPlans } from "@/lib/paddle/subscription.functions";

export const Route = createFileRoute("/")({
  component: Landing,
  head: () => ({
    meta: [
      { title: "Sendlyio — AI cold email on autopilot" },
      { name: "description", content: "Sendlyio is an AI agent that builds and runs your cold email campaigns. Chat your offer, and it verifies leads, writes every email, and sends from your own inboxes — landing in the primary inbox, not spam." },
      { property: "og:title", content: "Sendlyio — AI cold email on autopilot" },
      { property: "og:description", content: "An AI agent that builds and runs cold email campaigns — verified leads, AI-written emails, sent from your own inboxes with built-in deliverability tooling." },
      { property: "og:url", content: "https://sendlyio.com/" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Sendlyio" },
    ],
    links: [{ rel: "canonical", href: "https://sendlyio.com/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Sendlyio",
          url: "https://sendlyio.com/",
          description: "AI agent that builds and runs cold email campaigns end to end.",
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
          <span className="font-medium text-primary">An AI agent that runs your cold outreach</span>
        </div>
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-7xl">
          Cold email that runs <span className="text-gradient">on autopilot</span>.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
          Tell the Sendlyio agent about your offer. It verifies your leads, writes every email,
          and sends from your own inboxes — landing in the primary inbox, not the spam folder.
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
        <p className="mt-4 text-xs text-muted-foreground">Free plan · no credit card required</p>

        {/* Honest capability strip (real product features — no invented metrics) */}
        <div className="mt-14 grid grid-cols-2 gap-4 text-left sm:grid-cols-4">
          {[
            { icon: Bot, l: "AI agent builds the whole campaign" },
            { icon: BadgeCheck, l: "Built-in email verification" },
            { icon: ShieldCheck, l: "SPF / DKIM / DMARC checker" },
            { icon: Mail, l: "Plain-text that lands in Primary" },
          ].map((s) => (
            <div key={s.l} className="glass flex items-start gap-3 rounded-2xl p-4">
              <s.icon className="mt-0.5 size-5 shrink-0 text-primary" />
              <div className="text-sm font-medium">{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">The whole outbound stack, automated</h2>
          <p className="mt-3 text-muted-foreground">From a single chat to verified leads, AI-written sequences, deliverability, and reply handling — Sendlyio runs it end to end.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Bot, title: "AI campaign strategist", desc: "Chat your offer and audience. The agent builds your campaign name, targeting, and full email sequence with you." },
            { icon: Wand2, title: "Autopilot pipeline", desc: "One approval runs it all: verify leads, enrich, write every email, then send — no per-step clicking." },
            { icon: BadgeCheck, title: "Built-in lead verification", desc: "Every email is verified before sending. Invalid and risky addresses are caught and excluded automatically." },
            { icon: ShieldCheck, title: "Deliverability tooling", desc: "Live SPF / DKIM / DMARC checker, inbox warmup, health scoring, and auto-pause when bounce rates climb." },
            { icon: MessageSquare, title: "Reply detection + AI drafts", desc: "Sequences stop when a prospect replies. Sendlyio classifies the reply and drafts your response." },
            { icon: Flame, title: "Lead temperature", desc: "Leads move from cold to hot as they engage and reply, so you always know who to follow up with first." },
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
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">From your offer to replies in three steps</h2>
          <p className="mt-3 text-muted-foreground">Connect an inbox and you can launch your first campaign the same day.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: MessageSquare, n: "01", title: "Tell the agent your offer", desc: "Answer a few questions in chat — what you sell, who you target. Your campaign plan builds live as you go." },
            { icon: Wand2, n: "02", title: "Autopilot does the work", desc: "Sendlyio verifies your leads, writes a personalized email for each, and gets everything ready to send." },
            { icon: Target, n: "03", title: "Approve & send", desc: "Review and hit send. Emails go out from your inboxes on a safe schedule; replies are detected and drafted for you." },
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

      {/* Why Sendlyio (honest differentiators — replaces invented testimonials) */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Built to land in the inbox</h2>
          <p className="mt-3 text-muted-foreground">Deliverability isn't an afterthought — it's the whole point.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Inbox, title: "Send from your own inboxes", desc: "Connect Gmail, Outlook, Yahoo, Zoho, or any SMTP/IMAP account with an app password. You keep your sender reputation — no shared IP pools." },
            { icon: Mail, title: "Reads like a real email", desc: "Plain-text messages with no tracking pixels or loud footers, so your outreach lands in Primary instead of Promotions or spam." },
            { icon: ShieldCheck, title: "Domain setup, guided", desc: "A built-in checker verifies your SPF, DKIM, and DMARC records and walks you through fixing anything that's missing." },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="glass rounded-2xl p-6">
              <Icon className="mb-4 size-6 text-primary" />
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing teaser (live prices from the plans table) */}
      <PricingTeaser />

      {/* Final CTA */}
      <section className="mx-auto max-w-4xl px-6 pb-24 text-center">
        <div className="glass-strong rounded-3xl p-12">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-primary/10">
            <Send className="size-6 text-primary" />
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Ready to fill your pipeline?</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Start free, connect an inbox, and let the AI agent build your first campaign. No credit card required.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/signup">
              <Button size="lg" className="gradient-primary border-0 text-primary-foreground">
                Create free account <ArrowRight className="ml-2 size-4" />
              </Button>
            </Link>
            <Link to="/contact">
              <Button size="lg" variant="outline">Talk to us</Button>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

function PricingTeaser() {
  const fetchPlans = useServerFn(listPublicPlans);
  const { data } = useQuery({
    queryKey: ["public-plans"],
    queryFn: () => fetchPlans(),
  });

  const order = ["starter", "growth", "agency"];
  const plans = (data?.plans ?? [])
    .filter((p) => order.includes(p.id))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  return (
    <section className="mx-auto max-w-5xl px-6 pb-24">
      <div className="mx-auto mb-12 max-w-2xl text-center">
        <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Simple, scale-friendly pricing</h2>
        <p className="mt-3 text-muted-foreground">Start free with 100 credits. Pay only for what you use — 1 credit = 1 contact. Upgrade or top up when your pipeline takes off.</p>
      </div>
      {plans.length === 0 ? (
        <div className="grid gap-6 md:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="glass h-72 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((p) => {
            const featured = p.id === "growth";
            const dollars = Math.round(p.monthly_price_cents / 100);
            return (
              <div
                key={p.id}
                className={`relative rounded-2xl p-6 ${featured ? "glass-strong border-2 border-primary/50" : "glass"}`}
              >
                {featured && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                    Most popular
                  </div>
                )}
                <div className="font-semibold">{p.name}</div>
                <div className="mt-2">
                  <span className="font-mono text-4xl font-bold">${dollars}</span>
                  <span className="text-sm text-muted-foreground">/mo</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
                <ul className="mt-5 space-y-2 text-sm">
                  {p.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-8 text-center">
        <Link to="/pricing" className="text-sm text-primary hover:underline">
          See full pricing &amp; features →
        </Link>
      </div>
    </section>
  );
}
