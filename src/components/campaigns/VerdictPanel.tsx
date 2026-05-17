import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  verdictCampaignLeads,
  getVerdictProgress,
  type VerdictProgress,
} from "@/lib/verdict.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Brain,
  Loader2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Sparkles,
} from "lucide-react";

type Props = { campaignId: string };

export function VerdictPanel({ campaignId }: Props) {
  const callProgress = useServerFn(getVerdictProgress);
  const callRun = useServerFn(verdictCampaignLeads);
  const [progress, setProgress] = useState<VerdictProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [icp, setIcp] = useState("");

  const refresh = async () => {
    try {
      const p = await callProgress({ data: { campaignId } });
      setProgress(p);
      if (p.saved_icp && !icp) setIcp(p.saved_icp);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    refresh();
    const id = setInterval(() => {
      if (running) refresh();
    }, 4000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId, running]);

  const start = async () => {
    if (!progress) return;
    if (icp.trim().length < 10) {
      toast.error("Describe your ideal customer (at least 10 characters).");
      return;
    }
    if (progress.pending === 0) {
      toast.info("All leads already judged.");
      return;
    }
    setRunning(true);
    try {
      const r = await callRun({ data: { campaignId, icp: icp.trim() } });
      toast.success(
        `Judged ${r.judged} — ${r.good_fit} good fit, ${r.maybe} maybe, ${r.bad_fit} rejected`,
      );
      await refresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "AI qualification failed");
    } finally {
      setRunning(false);
    }
  };

  if (!progress) {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading qualification status…
        </div>
      </section>
    );
  }

  const pct =
    progress.total > 0 ? Math.round((progress.judged / progress.total) * 100) : 0;

  return (
    <section className="glass rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Brain className="size-5 text-primary" /> AI lead qualification
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            AI reads each enriched lead and decides good fit / maybe / reject — so you
            only send to people who actually match your ICP.
          </p>
        </div>
        <Button
          onClick={start}
          disabled={running || progress.pending === 0}
          className="gradient-primary text-white"
        >
          {running ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" /> Judging…
            </>
          ) : progress.pending === 0 ? (
            "All judged"
          ) : (
            `Qualify ${progress.pending} leads`
          )}
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label className="flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-primary" /> Your ideal customer (ICP)
        </Label>
        <Textarea
          rows={3}
          value={icp}
          onChange={(e) => setIcp(e.target.value)}
          placeholder="e.g. Founders or heads of growth at B2B SaaS startups (10-200 employees) in North America who do outbound sales. Avoid agencies, consultants, and enterprise."
          className="text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Saved with the campaign — re-runs and new leads use the same definition.
        </p>
      </div>

      {/* Progress bar */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {progress.judged} / {progress.total} judged
          </span>
          <span className="font-mono">{pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Stat icon={CheckCircle2} tone="text-success" label="Good fit" value={progress.good_fit} />
        <Stat icon={HelpCircle} tone="text-warning" label="Maybe" value={progress.maybe} />
        <Stat icon={XCircle} tone="text-destructive" label="Rejected" value={progress.bad_fit} />
      </div>

      {progress.judged > 0 && (
        <div className="rounded-lg border bg-card/40 p-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{progress.approved}</span> leads
          auto-approved for sending ·{" "}
          <span className="font-medium text-foreground">{progress.excluded}</span> auto-excluded.
          You can override per-lead later.
        </div>
      )}

      {progress.total === 0 && (
        <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Upload & enrich leads first.
        </div>
      )}
    </section>
  );
}

function Stat({
  icon: Icon,
  tone,
  label,
  value,
}: {
  icon: typeof CheckCircle2;
  tone: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-card/40 px-3 py-2">
      <Icon className={`size-4 ${tone}`} />
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-sm font-semibold">{value}</div>
      </div>
    </div>
  );
}
