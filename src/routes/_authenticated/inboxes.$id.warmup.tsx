import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getInboxWarmupDetails } from "@/lib/warmup.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, AlertTriangle } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";

export const Route = createFileRoute("/_authenticated/inboxes/$id/warmup")({
  component: WarmupDetailPage,
});

function WarmupDetailPage() {
  const { id } = Route.useParams();
  const detailsFn = useServerFn(getInboxWarmupDetails);
  const { data, isLoading, error } = useQuery({
    queryKey: ["warmup-details", id],
    queryFn: () => detailsFn({ data: { inboxId: id, days: 30 } }),
  });

  if (isLoading) {
    return <div className="grid place-items-center p-12"><Loader2 className="size-5 animate-spin text-primary" /></div>;
  }
  if (error || !data) {
    return <div className="mx-auto max-w-4xl p-6 text-destructive">{(error as Error)?.message ?? "Not found"}</div>;
  }

  const { inbox, chartData, isMock } = data;

  return (
    <div className="mx-auto max-w-6xl">
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/inboxes"><ArrowLeft className="size-4" /> Back to inboxes</Link>
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{inbox.display_name || inbox.email}</h1>
          <p className="text-sm text-muted-foreground">{inbox.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="capitalize">{inbox.warmup_provider ?? "no provider"}</Badge>
          <Badge variant="outline">Status: {inbox.warmup_status}</Badge>
        </div>
      </div>

      {isMock && (
        <div className="mt-4 flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="size-4 shrink-0 mt-0.5" />
          <span>Showing preview data. Real warmup stats will appear here once your provider API key is configured and the daily sync runs.</span>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Reputation</div>
          <div className="mt-1 text-2xl font-bold">{inbox.warmup_reputation_score ?? chartData[chartData.length - 1]?.reputation_score ?? "—"}/100</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Daily target</div>
          <div className="mt-1 text-2xl font-bold">{inbox.warmup_daily_target}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Today sent</div>
          <div className="mt-1 text-2xl font-bold">{inbox.warmup_current_volume}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Last sync</div>
          <div className="mt-1 text-sm font-medium">
            {inbox.warmup_last_sync_at ? new Date(inbox.warmup_last_sync_at).toLocaleString() : "Never"}
          </div>
        </Card>
      </div>

      <Card className="mt-6 p-4">
        <h3 className="mb-4 font-semibold">30-day deliverability</h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="date" className="text-xs" tickFormatter={(d) => d.slice(5)} />
              <YAxis className="text-xs" />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
              <Legend />
              <Line type="monotone" dataKey="sent" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} name="Sent" />
              <Line type="monotone" dataKey="landed_inbox" stroke="hsl(var(--success))" strokeWidth={2} dot={false} name="Inbox" />
              <Line type="monotone" dataKey="landed_spam" stroke="hsl(var(--destructive))" strokeWidth={2} dot={false} name="Spam" />
              <Line type="monotone" dataKey="saved_from_spam" stroke="hsl(var(--warning))" strokeWidth={2} dot={false} name="Saved" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="mt-6 p-4">
        <h3 className="mb-4 font-semibold">Reputation trend</h3>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="date" className="text-xs" tickFormatter={(d) => d.slice(5)} />
              <YAxis domain={[0, 100]} className="text-xs" />
              <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
              <Line type="monotone" dataKey="reputation_score" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} name="Reputation" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
