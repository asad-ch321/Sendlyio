import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  getWarmupOverview,
  toggleWarmup,
  updateWarmupSettings,
} from "@/lib/warmup.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, ArrowLeft, Flame, TrendingUp, Inbox, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inboxes/$id/warmup")({
  component: WarmupPage,
});

function WarmupPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getWarmupOverview);
  const toggleFn = useServerFn(toggleWarmup);
  const updateFn = useServerFn(updateWarmupSettings);

  const { data, isLoading } = useQuery({
    queryKey: ["warmup", id],
    queryFn: () => fetchOverview({ data: { inboxId: id } }),
  });

  const [target, setTarget] = useState(40);
  const [volume, setVolume] = useState(5);

  useEffect(() => {
    if (data?.inbox) {
      setTarget(data.inbox.warmup_daily_target ?? 40);
      setVolume(data.inbox.warmup_current_volume ?? 5);
    }
  }, [data?.inbox]);

  const toggleM = useMutation({
    mutationFn: (enabled: boolean) => toggleFn({ data: { inboxId: id, enabled } }),
    onSuccess: () => {
      toast.success("Warmup updated");
      qc.invalidateQueries({ queryKey: ["warmup", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveM = useMutation({
    mutationFn: () =>
      updateFn({ data: { inboxId: id, daily_target: target, current_volume: volume } }),
    onSuccess: () => {
      toast.success("Settings saved");
      qc.invalidateQueries({ queryKey: ["warmup", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading || !data) {
    return (
      <div className="grid place-items-center p-12">
        <Loader2 className="size-5 animate-spin text-primary" />
      </div>
    );
  }

  const { inbox, stats } = data;
  const totals = stats.reduce(
    (acc, s) => ({
      sent: acc.sent + s.sent,
      inbox: acc.inbox + s.landed_inbox,
      spam: acc.spam + s.landed_spam,
      saved: acc.saved + s.saved_from_spam,
    }),
    { sent: 0, inbox: 0, spam: 0, saved: 0 },
  );
  const deliverability = totals.sent > 0 ? Math.round((totals.inbox / totals.sent) * 100) : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm">
          <Link to="/inboxes"><ArrowLeft className="mr-2 size-4" />Back to inboxes</Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight">
            <Flame className="size-7 text-primary" />Warmup
          </h1>
          <p className="mt-1 text-muted-foreground">{inbox.display_name || inbox.email}</p>
          <div className="mt-2 flex items-center gap-2">
            <Badge variant={inbox.warmup_status === "active" ? "default" : "secondary"}>
              {inbox.warmup_status}
            </Badge>
            {typeof inbox.warmup_reputation_score === "number" && (
              <Badge
                variant="outline"
                className={
                  inbox.warmup_reputation_score >= 80
                    ? "border-emerald-500/40 text-emerald-600"
                    : inbox.warmup_reputation_score >= 50
                      ? "border-amber-500/40 text-amber-600"
                      : "border-red-500/40 text-red-600"
                }
              >
                Reputation {inbox.warmup_reputation_score}
              </Badge>
            )}
            <Badge variant="outline">
              Volume {inbox.warmup_current_volume}/{inbox.warmup_daily_target}
            </Badge>
          </div>
        </div>
        <Card className="flex items-center gap-3 p-4">
          <Switch
            checked={inbox.warmup_enabled}
            onCheckedChange={(v) => toggleM.mutate(v)}
            disabled={toggleM.isPending}
          />
          <div className="text-sm">
            <div className="font-semibold">{inbox.warmup_enabled ? "Warmup is on" : "Warmup is off"}</div>
            <div className="text-xs text-muted-foreground">Toggle daily warmup activity</div>
          </div>
        </Card>
      </div>

      <Card className="mt-6 border-dashed bg-muted/30 p-4">
        <div className="flex gap-3">
          <AlertTriangle className="size-5 shrink-0 text-emerald-500" />
          <div className="text-sm text-muted-foreground">
            Warmup engine runs every 30 minutes: peer inboxes exchange short conversational mail,
            replies that land in spam get auto-rescued, and your daily volume ramps up as reputation improves
            (conservative defaults: 5 → +3/day → cap at your target).
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        <StatCard icon={<TrendingUp className="size-4" />} label="Sent (30d)" value={totals.sent} />
        <StatCard icon={<Inbox className="size-4" />} label="Landed inbox" value={totals.inbox} />
        <StatCard icon={<AlertTriangle className="size-4" />} label="Landed spam" value={totals.spam} />
        <StatCard icon={<Flame className="size-4" />} label="Deliverability" value={`${deliverability}%`} />
      </div>

      <Card className="mt-6 p-5">
        <h3 className="font-semibold">Ramp settings</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Start small and grow daily. Most providers recommend +2–5 emails/day until you hit your target.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>Current daily volume</Label>
            <Input type="number" min={1} max={200} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
          </div>
          <div className="space-y-1">
            <Label>Daily target</Label>
            <Input type="number" min={5} max={200} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button className="gradient-primary text-white" onClick={() => saveM.mutate()} disabled={saveM.isPending}>
            {saveM.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}Save settings
          </Button>
        </div>
      </Card>

      <Card className="mt-6 p-5">
        <h3 className="font-semibold">Recent activity</h3>
        {stats.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No warmup activity yet. Once warmup is enabled and synced, daily stats will appear here.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2">Date</th>
                  <th>Sent</th>
                  <th>Received</th>
                  <th>Inbox</th>
                  <th>Spam</th>
                  <th>Saved</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.date} className="border-t">
                    <td className="py-2">{s.date}</td>
                    <td>{s.sent}</td>
                    <td>{s.received}</td>
                    <td>{s.landed_inbox}</td>
                    <td>{s.landed_spam}</td>
                    <td>{s.saved_from_spam}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div>
      <div className="mt-2 text-2xl font-bold">{value}</div>
    </Card>
  );
}
