import type { ComponentType } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Mail, Server, Database, BarChart3, Webhook } from "lucide-react";

/** Official HubSpot sprocket mark (brand asset). */
function HubspotLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="#FF7A59"
        d="M18.164 7.93V5.084a2.198 2.198 0 0 0 1.267-1.978v-.067A2.2 2.2 0 0 0 17.238.845h-.067a2.2 2.2 0 0 0-2.193 2.194v.067a2.196 2.196 0 0 0 1.252 1.973l.013.006v2.852a6.22 6.22 0 0 0-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 1 0 3.3 6.95l-.006.096 7.697 5.99a6.176 6.176 0 0 0-1.037 3.446c0 1.322.416 2.546 1.125 3.55l-.013-.019-2.34 2.34a1.995 1.995 0 0 0-.577-.093h-.002a2.033 2.033 0 1 0 2.036 2.033v-.001c0-.204-.031-.4-.088-.586l.004.014 2.31-2.31a6.229 6.229 0 1 0 4.482-11.202l-.058-.006zm-1.078 9.293a3.196 3.196 0 1 1 .001-6.392 3.196 3.196 0 0 1 0 6.392z"
      />
    </svg>
  );
}

/** Official multi-color Slack mark (brand asset). */
function SlackLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 122.8 122.8" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <path d="M25.8 77.6c0 7.1-5.8 12.9-12.9 12.9S0 84.7 0 77.6s5.8-12.9 12.9-12.9h12.9v12.9zm6.5 0c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9v32.3c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V77.6z" fill="#E01E5A" />
      <path d="M45.2 25.8c-7.1 0-12.9-5.8-12.9-12.9S38.1 0 45.2 0s12.9 5.8 12.9 12.9v12.9H45.2zm0 6.5c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H12.9C5.8 58.1 0 52.3 0 45.2s5.8-12.9 12.9-12.9h32.3z" fill="#36C5F0" />
      <path d="M97 45.2c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9-5.8 12.9-12.9 12.9H97V45.2zm-6.5 0c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V12.9C64.7 5.8 70.5 0 77.6 0s12.9 5.8 12.9 12.9v32.3z" fill="#2EB67D" />
      <path d="M77.6 97c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9-12.9-5.8-12.9-12.9V97h12.9zm0-6.5c-7.1 0-12.9-5.8-12.9-12.9s5.8-12.9 12.9-12.9h32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H77.6z" fill="#ECB22E" />
    </svg>
  );
}

type Integration = {
  icon: ComponentType<{ className?: string }>;
  name: string;
  desc: string;
  brand?: boolean;
};

export const Route = createFileRoute("/integrations")({
  component: IntegrationsPage,
  head: () => ({
    meta: [
      { title: "Integrations — Sendlyio" },
      { name: "description", content: "Connect Gmail, SMTP, and your favorite CRM. Sendlyio works with the tools you already use." },
      { property: "og:title", content: "Sendlyio Integrations" },
      { property: "og:description", content: "Gmail, SMTP, and CRM integrations for cold email teams." },
    ],
    links: [{ rel: "canonical", href: "/integrations" }],
  }),
});

const live: Integration[] = [
  { icon: Mail, name: "Gmail", desc: "Gmail and Google Workspace sending and reply sync." },
  { icon: Server, name: "Custom SMTP / IMAP", desc: "Any provider — Zoho, Fastmail, or your own mail server." },
  { icon: SlackLogo, name: "Slack", desc: "Real-time alerts for replies, inbox health, and billing in your channel.", brand: true },
  { icon: HubspotLogo, name: "HubSpot", desc: "Auto-create contacts, log replies, and open deals when prospects respond.", brand: true },
];

const soon: Integration[] = [
  { icon: Database, name: "Salesforce", desc: "Push leads and replies into your pipeline." },
  { icon: Database, name: "Pipedrive", desc: "Auto-create deals from positive replies." },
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
          {live.map(({ icon: Icon, name, desc, brand }) => (
            <div key={name} className="glass rounded-2xl p-6">
              <div className={`mb-4 grid size-10 place-items-center rounded-xl ${brand ? "bg-white ring-1 ring-border" : "bg-accent"}`}>
                <Icon className={brand ? "size-6" : "size-5 text-accent-foreground"} />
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
