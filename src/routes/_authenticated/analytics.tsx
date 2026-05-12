import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Loader2, Send, Eye, MessageSquare, AlertTriangle, TrendingUp } from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, Legend,
} from "recharts";

type EmailRow = {
  id: string;
  campaign_id: string | null;
  status: string;
  sent_at: string | null;
  opened_at: string | null;
  replied_at: string | null;
  bounced_at: string | null;
  created_at: string;
};

type Campaign = { id: string; name: string };

const RANGES = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

export const Route = createFileRoute("/_authenticated/analytics")({
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("30");
  const [campaignFilter, setCampaignFilter] = useState<string>("all");

  const load = async () => {
    setLoading(true);
    const days = parseInt(range, 10);
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const [{ data: em, error }, { data: cp }] = await Promise.all([
      supabase
        .from("emails")
        .select("id, campaign_id, status, sent_at, opened_at, replied_at, bounced_at, created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .limit(1000),
      supabase.from("campaigns").select("id, name").order("created_at", { ascending: false }),
    ]);
    if (error) console.error(error);
    setEmails((em as EmailRow[]) ?? []);
    setCampaigns((cp as Campaign[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [range]);

  const filtered = useMemo(
    () => (campaignFilter === "all" ? emails : emails.filter((e) => e.campaign_id === campaignFilter)),
    [emails, campaignFilter],
  );

  const stats = useMemo(() => {
    const sent = filtered.filter((e) => e.sent_at).length;
    const opened = filtered.filter((e) => e.opened_at).length;
    const replied = filtered.filter((e) => e.replied_at).length;
    const bounced = filtered.filter((e) => e.bounced_at).length;
    return {
      sent,
      opened,
      replied,
      bounced,
      openRate: sent ? (opened / sent) * 100 : 0,
      replyRate: sent ? (replied / sent) * 100 : 0,
      bounceRate: sent ? (bounced / sent) * 100 : 0,
    };
  }, [filtered]);

  const dailySeries = useMemo(() => {
    const days = parseInt(range, 10);
    const buckets: Record<string, { date: string; sent: number; opened: number; replied: number }> = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      buckets[key] = { date: key.slice(5), sent: 0, opened: 0, replied: 0 };
    }
    for (const e of filtered) {
      if (e.sent_at) {
        const k = e.sent_at.slice(0, 10);
        if (buckets[k]) buckets[k].sent++;
      }
      if (e.opened_at) {
        const k = e.opened_at.slice(0, 10);
        if (buckets[k]) buckets[k].opened++;
      }
      if (e.replied_at) {
        const k = e.replied_at.slice(0, 10);
        if (buckets[k]) buckets[k].replied++;
      }
    }
    return Object.values(buckets);
  }, [filtered, range]);

  const byCampaign = useMemo(() => {
    const map = new Map<string | null, { name: string; sent: number; opened: number; replied: number }>();
    for (const e of filtered) {
      const id = e.campaign_id;
      const name = id ? campaigns.find((c) => c.id === id)?.name ?? "Unknown" : "No campaign";
      const cur = map.get(id) ?? { name, sent: 0, opened: 0, replied: 0 };
      if (e.sent_at) cur.sent++;
      if (e.opened_at) cur.opened++;
      if (e.replied_at) cur.replied++;
      map.set(id, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.sent - a.sent).slice(0, 8);
  }, [filtered, campaigns]);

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
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={load}>Refresh</Button>
        </div>
      </div>

      {loading ? (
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
              {byCampaign.length === 0 ? (
                <p className="text-sm text-muted-foreground">No data yet.</p>
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byCampaign} layout="vertical" margin={{ left: 8 }}>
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
