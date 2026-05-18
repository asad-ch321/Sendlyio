import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Loader2, Send, Eye, MessageSquare, AlertTriangle, TrendingUp, Layers, Inbox, Sparkles, Download } from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, Legend,
} from "recharts";
import { getAnalytics } from "@/lib/dashboard.functions";

const RANGES = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  interested: "Interested",
  not_interested: "Not interested",
  question: "Question",
  ooo: "Out of office",
  unsubscribe: "Unsubscribe",
  other: "Other",
};
const CATEGORY_COLORS: Record<string, string> = {
  interested: "oklch(0.7 0.18 145)",
  not_interested: "hsl(var(--muted-foreground))",
  question: "hsl(var(--accent))",
  ooo: "hsl(var(--muted-foreground))",
  unsubscribe: "hsl(var(--destructive))",
  other: "hsl(var(--primary))",
};

export const Route = createFileRoute("/_authenticated/analytics")({
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const [range, setRange] = useState<"7" | "30" | "90">("30");
  const [campaignFilter, setCampaignFilter] = useState<string>("all");
  const fetchAnalytics = useServerFn(getAnalytics);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["analytics", range, campaignFilter],
    queryFn: () =>
      fetchAnalytics({
        data: {
          rangeDays: parseInt(range, 10) as 7 | 30 | 90,
          campaignId: campaignFilter === "all" ? null : campaignFilter,
        },
      }),
  });

  const stats = data?.totals;
  const dailySeries = data?.dailySeries ?? [];
  const topCampaigns = data?.topCampaigns ?? [];
  const perStep = data?.perStep ?? [];
  const perInbox = data?.perInbox ?? [];
  const replyCategories = data?.replyCategories ?? [];
  const campaigns = data?.campaigns ?? [];

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Analytics</h1>
          <p className="mt-1 text-muted-foreground">Track open, reply, and bounce rates.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={campaignFilter} onValueChange={setCampaignFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="All campaigns" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All campaigns</SelectItem>
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={range} onValueChange={(v) => setRange(v as "7" | "30" | "90")}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? <Loader2 className="size-4 animate-spin" /> : "Refresh"}
          </Button>
          <Button
            variant="outline"
            disabled={!data || (dailySeries?.length ?? 0) === 0}
            onClick={() => exportAnalyticsCsv({ range, dailySeries, topCampaigns, perInbox, perStep })}
          >
            <Download className="mr-2 size-4" />Export CSV
          </Button>
        </div>
      </div>

      {isLoading || !stats ? (
        <div className="glass mt-8 rounded-2xl p-12 text-center">
          <Loader2 className="mx-auto size-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Send} label="Sent" value={stats.sent.toLocaleString()} sub="emails delivered" />
            <StatCard
              icon={Eye}
              label="Open rate"
              value={`${stats.openRate.toFixed(1)}%`}
              sub={`${stats.opened.toLocaleString()} opens`}
              accent
            />
            <StatCard
              icon={MessageSquare}
              label="Reply rate"
              value={`${stats.replyRate.toFixed(1)}%`}
              sub={`${stats.replied.toLocaleString()} replies`}
              accent
            />
            <StatCard
              icon={AlertTriangle}
              label="Bounce rate"
              value={`${stats.bounceRate.toFixed(1)}%`}
              sub={`${stats.bounced.toLocaleString()} bounced`}
            />
          </div>

          <div className="glass mt-6 rounded-2xl p-6">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="size-4 text-primary" />
              <h3 className="font-semibold">Activity over time</h3>
            </div>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries}>
                  <defs>
                    <linearGradient id="g-sent" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="g-opened" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--accent))" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="hsl(var(--accent))" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="g-replied" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="oklch(0.7 0.18 145)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="oklch(0.7 0.18 145)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="sent" stroke="hsl(var(--primary))" fill="url(#g-sent)" strokeWidth={2} name="Sent" />
                  <Area type="monotone" dataKey="opened" stroke="hsl(var(--accent))" fill="url(#g-opened)" strokeWidth={2} name="Opened" />
                  <Area type="monotone" dataKey="replied" stroke="oklch(0.7 0.18 145)" fill="url(#g-replied)" strokeWidth={2} name="Replied" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="glass rounded-2xl p-6">
              <h3 className="mb-4 font-semibold">Top campaigns</h3>
              {topCampaigns.length === 0 ? (
                <p className="text-sm text-muted-foreground">No data yet.</p>
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topCampaigns} layout="vertical" margin={{ left: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                      <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                      <YAxis type="category" dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} width={120} />
                      <Tooltip
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 12,
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="sent" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                      <Bar dataKey="opened" fill="hsl(var(--accent))" radius={[0, 4, 4, 0]} />
                      <Bar dataKey="replied" fill="oklch(0.7 0.18 145)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="glass rounded-2xl p-6">
              <h3 className="mb-4 font-semibold">Funnel</h3>
              <FunnelStep label="Sent" value={stats.sent} max={stats.sent} color="hsl(var(--primary))" />
              <FunnelStep label="Opened" value={stats.opened} max={stats.sent} color="hsl(var(--accent))" />
              <FunnelStep label="Replied" value={stats.replied} max={stats.sent} color="oklch(0.7 0.18 145)" />
              <FunnelStep label="Bounced" value={stats.bounced} max={stats.sent} color="hsl(var(--destructive))" />
            </div>
          </div>

          {/* New: Reply intelligence + Per-step + Per-inbox */}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="glass rounded-2xl p-6">
              <div className="mb-4 flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                <h3 className="font-semibold">Reply intelligence</h3>
              </div>
              {(data?.totalDrafts ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">No classified replies in this range yet.</p>
              ) : (
                <>
                  <div className="mb-4 flex items-baseline gap-2">
                    <span className="text-3xl font-bold tracking-tight">{data?.positiveReplies ?? 0}</span>
                    <span className="text-sm text-muted-foreground">
                      positive of {data?.totalDrafts ?? 0} classified
                    </span>
                  </div>
                  <div className="space-y-2">
                    {replyCategories
                      .slice()
                      .sort((a, b) => b.count - a.count)
                      .map((rc) => {
                        const max = data?.totalDrafts ?? 1;
                        const pct = (rc.count / max) * 100;
                        return (
                          <div key={rc.category}>
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium">{CATEGORY_LABELS[rc.category] ?? rc.category}</span>
                              <span className="text-muted-foreground font-mono">
                                {rc.count} <span className="text-xs">({pct.toFixed(0)}%)</span>
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${pct}%`,
                                  background: CATEGORY_COLORS[rc.category] ?? "hsl(var(--primary))",
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </>
              )}
            </div>

            <div className="glass rounded-2xl p-6">
              <div className="mb-4 flex items-center gap-2">
                <Layers className="size-4 text-primary" />
                <h3 className="font-semibold">Per-step performance</h3>
              </div>
              {perStep.length === 0 ? (
                <p className="text-sm text-muted-foreground">No sequence data yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="py-2 font-medium">Step</th>
                        <th className="py-2 text-right font-medium">Sent</th>
                        <th className="py-2 text-right font-medium">Open %</th>
                        <th className="py-2 text-right font-medium">Reply %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {perStep.map((s) => {
                        const openPct = s.sent ? (s.opened / s.sent) * 100 : 0;
                        const replyPct = s.sent ? (s.replied / s.sent) * 100 : 0;
                        const label = s.step === -1 ? "Reply" : s.step === 0 ? "Initial" : `Follow-up ${s.step}`;
                        return (
                          <tr key={s.step} className="border-t border-border/50">
                            <td className="py-2 font-medium">{label}</td>
                            <td className="py-2 text-right font-mono">{s.sent.toLocaleString()}</td>
                            <td className="py-2 text-right font-mono">{openPct.toFixed(1)}%</td>
                            <td className="py-2 text-right font-mono">{replyPct.toFixed(1)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="glass mt-6 rounded-2xl p-6">
            <div className="mb-4 flex items-center gap-2">
              <Inbox className="size-4 text-primary" />
              <h3 className="font-semibold">Per-inbox health</h3>
            </div>
            {perInbox.length === 0 ? (
              <p className="text-sm text-muted-foreground">No inbox activity yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="py-2 font-medium">Inbox</th>
                      <th className="py-2 text-right font-medium">Sent</th>
                      <th className="py-2 text-right font-medium">Bounce %</th>
                      <th className="py-2 text-right font-medium">Reply %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perInbox.map((i, idx) => {
                      const bouncePct = i.sent ? (i.bounced / i.sent) * 100 : 0;
                      const replyPct = i.sent ? (i.replied / i.sent) * 100 : 0;
                      const danger = bouncePct > 5;
                      return (
                        <tr key={idx} className="border-t border-border/50">
                          <td className="py-2 font-medium">{i.inbox}</td>
                          <td className="py-2 text-right font-mono">{i.sent.toLocaleString()}</td>
                          <td className={`py-2 text-right font-mono ${danger ? "text-destructive font-semibold" : ""}`}>
                            {bouncePct.toFixed(1)}%
                          </td>
                          <td className="py-2 text-right font-mono">{replyPct.toFixed(1)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {stats.sent === 0 && (
            <div className="glass mt-6 rounded-2xl p-8 text-center">
              <p className="text-sm text-muted-foreground">
                No emails sent in this range yet. Launch a campaign to start seeing analytics.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon, label, value, sub, accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string; value: string; sub: string; accent?: boolean;
}) {
  return (
    <div className={`glass rounded-2xl p-5 ${accent ? "ring-1 ring-primary/20" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
        <Icon className="size-4 text-primary" />
      </div>
      <div className="mt-2 text-3xl font-bold tracking-tight">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground font-mono">{sub}</div>
    </div>
  );
}

function FunnelStep({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div className="mb-3 last:mb-0">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground font-mono">
          {value.toLocaleString()} <span className="text-xs">({pct.toFixed(1)}%)</span>
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function csvEscape(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportAnalyticsCsv({
  range,
  dailySeries,
  topCampaigns,
  perInbox,
  perStep,
}: {
  range: string;
  dailySeries: any[];
  topCampaigns: any[];
  perInbox: any[];
  perStep: any[];
}) {
  const rows: (string | number)[][] = [];
  rows.push(["Section", "Date/Name", "Sent", "Opened", "Replied", "Bounced", "Extra"]);
  for (const d of dailySeries) {
    rows.push(["daily", d.date, d.sent ?? 0, d.opened ?? 0, d.replied ?? 0, d.bounced ?? 0, ""]);
  }
  for (const c of topCampaigns) {
    rows.push(["campaign", c.name, c.sent ?? 0, c.opened ?? 0, c.replied ?? 0, c.bounced ?? 0, ""]);
  }
  for (const i of perInbox) {
    rows.push(["inbox", i.inbox, i.sent ?? 0, "", i.replied ?? 0, i.bounced ?? 0, ""]);
  }
  for (const s of perStep) {
    const label = s.step === -1 ? "Reply" : s.step === 0 ? "Initial" : `Follow-up ${s.step}`;
    rows.push(["step", label, s.sent ?? 0, s.opened ?? 0, s.replied ?? 0, "", `step=${s.step}`]);
  }
  downloadCsv(`analytics-${range}d-${new Date().toISOString().slice(0, 10)}.csv`, rows);
}
