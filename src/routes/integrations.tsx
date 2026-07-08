import type { ComponentType } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Mail, Server, Database, BarChart3, Webhook } from "lucide-react";

/** Official Calendly mark (brand asset). */
function CalendlyLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="#006BFF"
        d="M19.655 14.262c.281 0 .557.023.828.064 0 .005-.005.01-.005.014-.105.267-.234.534-.381.786l-1.219 2.106c-1.112 1.936-3.177 3.127-5.411 3.127h-2.432c-2.23 0-4.294-1.191-5.412-3.127l-1.218-2.106a6.251 6.251 0 0 1 0-6.252l1.218-2.106C6.736 4.832 8.8 3.641 11.035 3.641h2.432c2.23 0 4.294 1.191 5.411 3.127l1.219 2.106c.147.252.271.519.381.786 0 .004.005.009.005.014-.267.041-.543.064-.828.064-1.816 0-2.501-.607-3.291-1.306-.764-.676-1.711-1.517-3.44-1.517h-1.029c-1.251 0-2.387.455-3.2 1.278-.796.805-1.233 1.904-1.233 3.099v1.411c0 1.196.437 2.295 1.233 3.099.813.823 1.949 1.278 3.2 1.278h1.034c1.729 0 2.676-.841 3.439-1.517.791-.703 1.471-1.306 3.287-1.301Zm.005-3.237c.399 0 .794-.036 1.179-.11-.002-.004-.002-.01-.002-.014-.073-.414-.193-.823-.349-1.218.731-.12 1.407-.396 1.986-.819 0-.004-.005-.013-.005-.018-.331-1.085-.832-2.101-1.489-3.03-.649-.915-1.435-1.719-2.331-2.395-1.867-1.398-4.088-2.138-6.428-2.138-1.448 0-2.855.28-4.175.841-1.273.543-2.423 1.315-3.407 2.299S2.878 6.552 2.341 7.83c-.557 1.324-.842 2.726-.842 4.175 0 1.448.281 2.855.842 4.174.542 1.274 1.314 2.423 2.298 3.407s2.129 1.761 3.407 2.299c1.324.556 2.727.841 4.175.841 2.34 0 4.561-.74 6.428-2.137a10.815 10.815 0 0 0 2.331-2.396c.652-.929 1.158-1.949 1.489-3.03 0-.004.005-.014.005-.018-.579-.423-1.255-.699-1.986-.819.161-.395.276-.804.349-1.218.005-.009.005-.014.005-.023.869.166 1.692.506 2.404 1.035.685.505.552 1.075.446 1.416C22.184 20.437 17.619 24 12.221 24c-6.625 0-12-5.375-12-12s5.37-12 12-12c5.398 0 9.963 3.563 11.471 8.464.106.341.239.915-.446 1.421-.717.529-1.535.873-2.404 1.034.128.716.128 1.45 0 2.166-.387-.074-.782-.11-1.182-.11-4.184 0-3.968 2.823-6.736 2.823h-1.029c-1.899 0-3.15-1.357-3.15-3.095v-1.411c0-1.738 1.251-3.094 3.15-3.094h1.034c2.768 0 2.552 2.823 6.731 2.827Z"
      />
    </svg>
  );
}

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
  { icon: CalendlyLogo, name: "Calendly", desc: "Bookings mark the lead hot and alert you — reply-to-meeting attribution, automatically.", brand: true },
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
