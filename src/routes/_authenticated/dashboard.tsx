import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getDashboardStats } from "@/lib/dashboard.functions";
import { myBugReports } from "@/lib/bugs.functions";
import { Send, Inbox, Users, HeartPulse, MessageSquare, Sparkles, ArrowUpRight, Bug } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ReportBugDialog } from "@/components/ReportBugDialog";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const fetchStats = useServerFn(getDashboardStats);
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: () => fetchStats(),
    refetchInterval: 60_000,
  });

  const fetchMyBugs = useServerFn(myBugReports);
  const { data: bugs } = useQuery({
    queryKey: ["my-bug-reports"],
    queryFn: () => fetchMyBugs(),
    refetchInterval: 60_000,
  });

  const fmt = (n: number | undefined) => (isLoading ? "—" : (n ?? 0).toLocaleString());
  const pct = (n: number | undefined) => (isLoading ? "—" : `${n ?? 0}%`);

  // null = no inbox has sent recently, so there's nothing measured to score yet.
  const healthScore = data?.avgHealthScore ?? null;
  const healthColor = isLoading || healthScore == null
    ? "text-muted-foreground"
    : healthScore >= 80
      ? "text-green-600"
      : healthScore >= 50
        ? "text-amber-600"
        : "text-red-600";

  const kpis = [
    { label: "Emails sent (30d)", value: fmt(data?.emailsSent), icon: Send },
    {
      label: "Inbox health",
      value: isLoading ? "—" : healthScore == null ? "No data yet" : `${healthScore}/100`,
      icon: HeartPulse,
      valueClassName: healthColor,
      hint: (data?.atRiskInboxes ?? 0) > 0 ? `${data?.atRiskInboxes} at risk` : undefined,
    },
    { label: "Reply rate", value: pct(data?.replyRate), icon: MessageSquare },
    { label: "Active inboxes", value: fmt(data?.activeInboxes), icon: Inbox },
  ];

  const empty = !isLoading && (data?.emailsSent ?? 0) === 0 && (data?.totalLeads ?? 0) === 0;

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Outreach Intelligence</h1>
          <p className="text-muted-foreground">Welcome back. Here's how your pipeline is performing.</p>
        </div>
        <ReportBugDialog />
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, valueClassName, hint }) => (
          <div key={label} className="glass rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{label}</span>
              <Icon className="size-4 text-primary" />
            </div>
            <div className={`font-mono text-2xl font-bold ${valueClassName ?? ""}`}>{value}</div>
            {hint && <div className="mt-1 text-xs text-red-500">{hint}</div>}
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5 md:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Total leads</span>
            <Users className="size-4 text-primary" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{fmt(data?.totalLeads)}</div>
          <Link to="/leads" className="mt-3 inline-flex text-xs text-primary hover:underline">
            Manage leads <ArrowUpRight className="ml-1 size-3" />
          </Link>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Active campaigns</span>
            <Send className="size-4 text-primary" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{fmt(data?.activeCampaigns)}</div>
          <Link to="/campaigns" className="mt-3 inline-flex text-xs text-primary hover:underline">
            View campaigns <ArrowUpRight className="ml-1 size-3" />
          </Link>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Replies (30d)</span>
            <MessageSquare className="size-4 text-primary" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold">{fmt(data?.replies)}</div>
          <Link to="/replies" className="mt-3 inline-flex text-xs text-primary hover:underline">
            Review replies <ArrowUpRight className="ml-1 size-3" />
          </Link>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="glass rounded-2xl p-6 md:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent activity</h2>
            <Link to="/analytics" className="text-xs text-primary hover:underline">All analytics →</Link>
          </div>
          {isLoading ? (
            <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
          ) : (data?.recentEmails?.length ?? 0) === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No emails yet. Launch a campaign to get started.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {(data?.recentEmails ?? []).map((e: any) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="truncate">{e.subject || "(no subject)"}</span>
                  <Badge variant="outline" className="capitalize">{e.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <h2 className="font-semibold">Quick start</h2>
          </div>
          {empty ? (
            <div className="mt-3 space-y-3 text-sm">
              <p className="text-muted-foreground">Three steps to your first send:</p>
              <ol className="space-y-2">
                <li><Link to="/inboxes" className="text-primary hover:underline">1. Connect an inbox →</Link></li>
                <li><Link to="/leads" className="text-primary hover:underline">2. Import leads →</Link></li>
                <li><Link to="/campaigns" className="text-primary hover:underline">3. Build a campaign →</Link></li>
              </ol>
            </div>
          ) : (
            <div className="mt-3 space-y-2 text-sm">
              <Button asChild size="sm" className="w-full gradient-primary text-white">
                <Link to="/campaigns">New campaign</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="w-full">
                <Link to="/leads">Import leads</Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {(bugs?.length ?? 0) > 0 && (
        <div className="glass rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <Bug className="size-4 text-primary" />
            <h2 className="font-semibold">Your bug reports</h2>
          </div>
          <ul className="mt-4 divide-y divide-border">
            {(bugs ?? []).map((b: any) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="truncate">{b.message}</span>
                {b.status === "resolved" ? (
                  <Badge className="shrink-0 bg-green-500/15 text-green-600 hover:bg-green-500/15 border-transparent">Resolved ✅</Badge>
                ) : (
                  <Badge variant="outline" className="shrink-0">Open</Badge>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
