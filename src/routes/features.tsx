import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import {
  Inbox, Sparkles, Shield, Zap, Mail, BarChart3, Clock, GitBranch,
  Bot, Filter, MailCheck, Globe2,
} from "lucide-react";

export const Route = createFileRoute("/features")({
  component: FeaturesPage,
  head: () => ({
    meta: [
      { title: "Features — Sendlyio AI Cold Email Platform" },
      { name: "description", content: "Multi-inbox sending, AI personalization, deliverability warmup, reply detection, smart scheduling, and pipeline analytics — everything you need to scale cold email." },
      { property: "og:title", content: "Sendlyio Features — AI Cold Email That Replies" },
      { property: "og:description", content: "Unlimited inboxes, AI sequences, warmup, reply detection, and analytics in one platform." },
    ],
    links: [{ rel: "canonical", href: "/features" }],
  }),
});

const features = [
  { icon: Inbox, title: "Unlimited inboxes", desc: "Connect as many Gmail, Outlook, or SMTP inboxes as you need. Auto-rotate sends to protect deliverability." },
  { icon: Sparkles, title: "AI personalization", desc: "Generate subject lines, openers, and full sequences tailored to each lead from their company, role, and signals." },
  { icon: Shield, title: "Inbox health scoring", desc: "Real-time deliverability score per inbox. Auto-pause when bounces spike. Built-in warmup keeps reputation high." },
  { icon: Zap, title: "Smart scheduling", desc: "Per-timezone send windows, business hours, daily caps, and human-like delays between emails." },
  { icon: Mail, title: "Reply detection", desc: "Auto-stop sequences the moment a prospect replies. Never send to bounced or unsubscribed leads." },
  { icon: BarChart3, title: "Pipeline analytics", desc: "Open, click, reply, and meeting rates per campaign, sequence, inbox, and step. See what's working." },
  { icon: Bot, title: "AI campaign agent", desc: "Tell the agent your offer and ICP. It writes the sequences, builds the lead list, and launches the campaign." },
  { icon: Filter, title: "Email verification", desc: "Built-in real-time verification blocks risky and invalid addresses before they hit your inbox." },
  { icon: MailCheck, title: "Smart reply triage", desc: "AI categorizes every reply — interested, not now, unsubscribe, out of office — and drafts responses." },
  { icon: Clock, title: "Auto follow-ups", desc: "Multi-step sequences with conditional logic. Different paths based on opens, replies, and clicks." },
  { icon: GitBranch, title: "A/B testing", desc: "Test subject lines, openers, and CTAs across variants. Winner promoted automatically." },
  { icon: Globe2, title: "Custom domains", desc: "Connect tracking domains and warm-up subdomains. Full control over how your emails show up." },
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
