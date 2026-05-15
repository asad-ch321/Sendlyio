import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Sparkles, Inbox, Shield, Zap, Mail, BarChart3 } from "lucide-react";
import logoUrl from "@/assets/sendlyio-logo.png";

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
          "@type": "WebSite",
          name: "Sendlyio",
          url: "https://sendly-ai-spark.lovable.app/",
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
    <div className="relative min-h-screen overflow-hidden">
      <div className="ambient-bg" aria-hidden />
      <div className="relative z-10">
        {/* Nav */}
        <header className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center">
            <img src={logoUrl} alt="Sendlyio" className="h-6 sm:h-6 md:h-7 w-auto max-w-[140px] sm:max-w-none object-contain" />
          </Link>
          <nav className="hidden items-center gap-8 md:flex">
            <a href="#features" className="text-sm text-muted-foreground hover:text-foreground">Features</a>
            <a href="#pricing" className="text-sm text-muted-foreground hover:text-foreground">Pricing</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link to="/login"><Button variant="ghost" size="sm">Sign in</Button></Link>
            <span className="hidden sm:inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">Launching Aug 1, 2026</span>
          </div>
        </header>

        {/* Hero */}
        <section className="mx-auto max-w-4xl px-6 pt-16 pb-20 text-center md:pt-24">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs backdrop-blur">
            <Sparkles className="size-3 text-primary" />
            <span className="font-medium text-primary">Coming Soon — Launching August 1, 2026</span>
          </div>
          <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-7xl">
            Cold email that <span className="text-gradient">actually replies</span>.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
            Connect unlimited inboxes, generate hyper-personalized sequences with AI, and book meetings on autopilot — without burning your domains.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/signup">
              <Button size="lg" className="gradient-primary text-primary-foreground border-0 shadow-[var(--shadow-glow)]">
                Start free
              </Button>
            </Link>
            <Link to="/login"><Button size="lg" variant="outline">Sign in</Button></Link>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl px-6 pb-24">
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

        {/* CTA */}
        <section className="mx-auto max-w-4xl px-6 pb-24 text-center">
          <div className="glass-strong rounded-3xl p-12">
            <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Ready to fill your pipeline?</h2>
            <p className="mt-3 text-muted-foreground">Start free. No credit card needed.</p>
            <Link to="/signup">
              <Button size="lg" className="mt-6 gradient-primary text-primary-foreground border-0">Create your account</Button>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
