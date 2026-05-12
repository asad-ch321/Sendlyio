import { createFileRoute } from "@tanstack/react-router";
import { Send, Inbox, Users, MailOpen } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const kpis = [
    { label: "Emails Sent", value: "0", change: "—", icon: Send },
    { label: "Open Rate", value: "0%", change: "—", icon: MailOpen },
    { label: "Replies", value: "0", change: "—", icon: Users },
    { label: "Active Inboxes", value: "0", change: "—", icon: Inbox },
  ];
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Outreach Intelligence</h1>
        <p className="text-muted-foreground">Welcome to Sendlyio. Let's get your first campaign running.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {kpis.map(({ label, value, change, icon: Icon }) => (
          <div key={label} className="glass rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{label}</span>
              <Icon className="size-4 text-primary" />
            </div>
            <div className="font-mono text-2xl font-bold">{value}</div>
            <div className="mt-1 text-xs text-muted-foreground">{change}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="glass rounded-2xl p-6 md:col-span-2">
          <h2 className="font-semibold">Active Campaigns</h2>
          <p className="mt-3 text-sm text-muted-foreground">No campaigns yet. Create your first to start sending.</p>
        </div>
        <div className="glass rounded-2xl p-6">
          <h2 className="font-semibold">Inbox Health</h2>
          <p className="mt-3 text-sm text-muted-foreground">Connect an inbox to monitor deliverability.</p>
        </div>
      </div>
    </div>
  );
}
