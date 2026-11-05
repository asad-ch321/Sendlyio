import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  listInboxesForCampaign,
  updateCampaignInboxes,
  type InboxReadinessResponse,
} from "@/lib/inboxReadiness.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import {
  Inbox,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Activity,
} from "lucide-react";

type Props = { campaignId: string };

export function InboxReadinessPanel({ campaignId }: Props) {
  const callList = useServerFn(listInboxesForCampaign);
  const callUpdate = useServerFn(updateCampaignInboxes);
  const [data, setData] = useState<InboxReadinessResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingIds, setPendingIds] = useState<string[] | null>(null);

  const refresh = async () => {
    try {
      const r = await callList({ data: { campaignId } });
      setData(r);
      setPendingIds(null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  const selectedIds = pendingIds ?? data?.selectedIds ?? [];
  const dirty = pendingIds !== null;

  const toggle = (id: string) => {
    const cur = selectedIds;
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    setPendingIds(next);
  };

  const save = async () => {
    if (!pendingIds) return;
    setSaving(true);
    try {
      await callUpdate({ data: { campaignId, inboxIds: pendingIds } });
      toast.success("Inbox selection saved");
      await refresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => {
    if (!data) return null;
    const selected = data.inboxes.filter((i) => selectedIds.includes(i.id));
    const capacity = selected.reduce((s, r) => s + r.daily_limit, 0);
    const remaining = selected.reduce(
      (s, r) => s + Math.max(r.daily_limit - r.sent_today, 0),
      0,
    );
    const notReady = selected.filter(
      (r) => r.status !== "active" || (r.daily_limit - r.sent_today) <= 0,
    );
    return {
      count: selected.length,
      capacity,
      remaining,
      notReady,
    };
  }, [data, selectedIds]);

  if (loading) {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading inbox readiness…
        </div>
      </section>
    );
  }

  if (!data) return null;

  if (data.inboxes.length === 0) {
    return (
      <section className="glass rounded-2xl p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Inbox className="size-5 text-primary" /> Inbox readiness
        </h2>
        <div className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-destructive">
            <AlertCircle className="size-4" /> No inboxes connected
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect at least one inbox to send this campaign.
          </p>
          <Link
            to="/inboxes"
            className="mt-3 inline-flex items-center text-sm font-medium text-primary hover:underline"
          >
            Connect an inbox →
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="glass rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Inbox className="size-5 text-primary" /> Inbox readiness
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose which inboxes this campaign sends from. Sends rotate across selected inboxes.
          </p>
        </div>
        {dirty && (
          <Button onClick={save} disabled={saving} className="gradient-primary text-white">
            {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Save selection
          </Button>
        )}
      </div>

      {/* Summary */}
      {stats && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <StatChip label="Selected" value={stats.count} icon={Inbox} />
          <StatChip label="Daily capacity" value={stats.capacity} icon={Activity} />
          <StatChip label="Remaining today" value={stats.remaining} icon={CheckCircle2} />
          <StatChip label="Approved emails" value={data.approvedEmailCount} icon={CheckCircle2} />
        </div>
      )}

      {/* Warnings */}
      {stats && stats.count === 0 && (
        <WarnRow tone="destructive">
          No inbox selected — campaign cannot send. Pick at least one inbox below.
        </WarnRow>
      )}
      {stats && stats.count > 0 && stats.remaining === 0 && (
        <WarnRow tone="warning">
          All selected inboxes have hit their daily limit. Sends will resume tomorrow.
        </WarnRow>
      )}
      {stats && stats.notReady.length > 0 && (
        <WarnRow tone="warning">
          {stats.notReady.length} selected inbox(es) not ready (pending, error, or at limit).
        </WarnRow>
      )}
      {stats && stats.count > 0 && data.approvedEmailCount > stats.remaining && stats.remaining > 0 && (
        <WarnRow tone="warning">
          {data.approvedEmailCount} approved emails &gt; {stats.remaining} remaining capacity today.
          Extra emails will queue for following days.
        </WarnRow>
      )}

      {/* Inbox list */}
      <div className="space-y-2">
        {data.inboxes.map((inbox) => {
          const checked = selectedIds.includes(inbox.id);
          const remaining = Math.max(inbox.daily_limit - inbox.sent_today, 0);
          const atLimit = remaining === 0;
          const statusTone =
            inbox.status === "active"
              ? "border-success/40 text-success"
              : inbox.status === "pending"
              ? "border-warning/40 text-warning"
              : "border-destructive/40 text-destructive";
          return (
            <label
              key={inbox.id}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition ${
                checked ? "border-primary/50 bg-primary/5" : "bg-card/40 hover:bg-card/60"
              }`}
            >
              <Checkbox checked={checked} onCheckedChange={() => toggle(inbox.id)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold">
                    {inbox.display_name || inbox.email}
                  </span>
                  <Badge variant="outline" className={statusTone}>
                    {inbox.status}
                  </Badge>
                  <Badge variant="outline" className="text-muted-foreground">
                    {inbox.provider}
                  </Badge>
                  {inbox.warmup_status && inbox.warmup_status !== "inactive" && (
                    <Badge variant="outline" className="border-primary/40 text-primary">
                      warmup: {inbox.warmup_status}
                    </Badge>
                  )}
                </div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">{inbox.email}</div>
              </div>
              <div className="text-right text-xs">
                <div className={atLimit ? "font-mono font-bold text-destructive" : "font-mono"}>
                  {inbox.sent_today}/{inbox.daily_limit}
                </div>
                <div className="text-muted-foreground">{inbox.health_measured ? `health ${inbox.health_score}` : "health: not enough data"}</div>
              </div>
            </label>
          );
        })}
      </div>
    </section>
  );
}

function StatChip({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border bg-card/40 px-3 py-2">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3" /> {label}
      </div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  );
}

function WarnRow({
  tone,
  children,
}: {
  tone: "warning" | "destructive";
  children: React.ReactNode;
}) {
  const cls =
    tone === "destructive"
      ? "border-destructive/40 bg-destructive/5 text-destructive"
      : "border-warning/40 bg-warning/5 text-warning";
  return (
    <div className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${cls}`}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
