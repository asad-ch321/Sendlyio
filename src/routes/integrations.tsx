import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Mail, MessageSquare, Server, Database, BarChart3, Webhook } from "lucide-react";

export const Route = createFileRoute("/integrations")({
  component: IntegrationsPage,
  head: () => ({
    meta: [
      { title: "Integrations — Sendlyio" },
      { name: "description", content: "Connect Gmail, Outlook, SMTP, and your favorite CRM. Sendlyio works with the tools you already use." },
      { property: "og:title", content: "Sendlyio Integrations" },
      { property: "og:description", content: "Gmail, Outlook, SMTP, and CRM integrations for cold email teams." },
    ],
    links: [{ rel: "canonical", href: "/integrations" }],
  }),
});

const live = [
  { icon: Mail, name: "Gmail", desc: "OAuth-based Gmail and Google Workspace sending and reply sync." },
  { icon: Mail, name: "Outlook", desc: "Microsoft 365 and Outlook.com via OAuth — full inbox and sent items sync." },
  { icon: Server, name: "Custom SMTP / IMAP", desc: "Any provider — Zoho, Fastmail, or your own mail server." },
];

const soon = [
  { icon: Database, name: "HubSpot", desc: "Two-way contact and deal sync." },
  { icon: Database, name: "Salesforce", desc: "Push leads and replies into your pipeline." },
  { icon: Database, name: "Pipedrive", desc: "Auto-create deals from positive replies." },
  { icon: MessageSquare, name: "Slack", desc: "Real-time notifications for replies and meetings booked." },
  { icon: BarChart3, name: "Apollo / Clay", desc: "Import enriched leads in one click." },
  { icon: Webhook, name: "Zapier / Webhooks", desc: "Connect to 5,000+ apps via Zapier or custom webhooks." },
];

function IntegrationsPage() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-6 pt-20 pb-12 text-center md:pt-28">
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
          Plug into <span className="text-gradient">your stack</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Sendlyio works with the inboxes and tools you already use. No replatforming, no IT tickets.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-12">
        <h2 className="mb-5 text-xl font-semibold">Live now</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {live.map(({ icon: Icon, name, desc }) => (
            <div key={name} className="glass rounded-2xl p-6">
              <div className="mb-4 grid size-10 place-items-center rounded-xl bg-accent">
                <Icon className="size-5 text-accent-foreground" />
              </div>
              <h3 className="font-semibold">{name}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <h2 className="mb-5 text-xl font-semibold">Coming soon</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {soon.map(({ icon: Icon, name, desc }) => (
            <div key={name} className="glass rounded-2xl p-6 opacity-80">
              <div className="mb-4 grid size-10 place-items-center rounded-xl bg-muted">
                <Icon className="size-5 text-muted-foreground" />
              </div>
              <h3 className="font-semibold">{name}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
              <span className="mt-3 inline-block rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Q2 2026</span>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}
