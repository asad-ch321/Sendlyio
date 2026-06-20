import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import {
  Inbox, Sparkles, ShieldCheck, Clock, Send,
  Bot, Wand2, Mail, MailCheck, BadgeCheck, Flame, FlaskConical, BarChart3,
} from "lucide-react";

export const Route = createFileRoute("/features")({
  component: FeaturesPage,
  head: () => ({
    meta: [
      { title: "Features — Sendlyio AI Cold Email Platform" },
      { name: "description", content: "An AI agent that builds your campaign, verified leads, plain-text emails that land in Primary, deliverability tooling, and reply detection with AI drafts — all in one platform." },
      { property: "og:title", content: "Sendlyio Features — AI Cold Email on Autopilot" },
      { property: "og:description", content: "AI campaign agent, autopilot pipeline, email verification, SPF/DKIM/DMARC checker, and reply detection in one platform." },
    ],
    links: [{ rel: "canonical", href: "/features" }],
  }),
});

const features = [
  { icon: Bot, title: "AI campaign agent", desc: "Tell the agent your offer and ICP in a chat. It builds the campaign and writes the full email sequence with you." },
  { icon: Wand2, title: "Autopilot pipeline", desc: "One approval runs everything: verify leads, enrich, write each email, then send — no per-step clicking." },
  { icon: Inbox, title: "Multi-inbox sending", desc: "Connect Gmail, Outlook, Yahoo, Zoho, or any SMTP/IMAP inbox with an app password. Rotate sends to protect deliverability." },
  { icon: BadgeCheck, title: "Email verification", desc: "Built-in verification blocks invalid and risky addresses before sending, and auto-excludes them from future campaigns." },
  { icon: ShieldCheck, title: "Deliverability tooling", desc: "Live SPF / DKIM / DMARC checker, inbox warmup, health scoring, and auto-pause when bounce rates climb." },
  { icon: Mail, title: "Lands in Primary", desc: "Plain-text emails with no tracking pixels or loud footers, so your outreach reaches Primary instead of Promotions or spam." },
  { icon: MailCheck, title: "Reply detection + AI drafts", desc: "Sequences stop the moment a prospect replies. AI classifies each reply — interested, not now, OOO, unsubscribe — and drafts a response." },
  { icon: Flame, title: "Lead temperature", desc: "Leads move from cold to hot as they engage and reply, so you always know who to follow up with first." },
  { icon: Clock, title: "Smart scheduling", desc: "Per-timezone send windows, business hours, daily caps, and human-like delays between emails." },
  { icon: Send, title: "Lazy follow-ups", desc: "Multi-step sequences where each follow-up is written just in time — and never sent once a prospect has replied." },
  { icon: FlaskConical, title: "A/B testing", desc: "Test subject lines and openers across variants to see what earns more replies (Growth and Agency plans)." },
  { icon: BarChart3, title: "Campaign analytics", desc: "Track sends, replies, and reply rate per campaign and inbox, so you can double down on what works." },
];

function FeaturesPage() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-5xl px-6 pt-20 pb-12 text-center md:pt-28">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs text-primary">
          <Sparkles className="size-3" /> Built for senders who want replies
        </div>
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
          Everything you need to <span className="text-gradient">book more meetings</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Sendlyio combines AI personalization, deliverability protection, and pipeline analytics in one platform — so you can scale outreach without burning domains.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, desc }) => (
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

      <section className="mx-auto max-w-4xl px-6 pb-24 text-center">
        <div className="glass-strong rounded-3xl p-12">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Ready to send smarter?</h2>
          <p className="mt-3 text-muted-foreground">Start free in minutes — no credit card required.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/pricing"><Button size="lg" variant="outline">See pricing</Button></Link>
            <Link to="/signup"><Button size="lg" className="gradient-primary border-0 text-primary-foreground">Get started</Button></Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
