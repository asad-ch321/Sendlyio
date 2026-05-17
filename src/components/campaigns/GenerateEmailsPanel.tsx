import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  generateCampaignEmails,
  getGenerationProgress,
  type GenerationProgress,
} from "@/lib/generate.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Mail, Loader2, Sparkles, FileText, Users } from "lucide-react";

type Props = { campaignId: string };

export function GenerateEmailsPanel({ campaignId }: Props) {
  const callProgress = useServerFn(getGenerationProgress);
  const callRun = useServerFn(generateCampaignEmails);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [running, setRunning] = useState(false);

  const refresh = async () => {
    try {
      const p = await callProgress({ data: { campaignId } });
      setProgress(p);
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
    if (!progress.has_icp) {
      toast.error("Run AI lead qualification first to set the ICP.");
      return;
    }
    if (progress.leads_pending === 0) {
      toast.info("All approved leads already have drafts.");
      return;
    }
    setRunning(true);
    try {
      const r = await callRun({ data: { campaignId } });
      toast.success(
        `Generated ${r.generated} · skipped ${r.skipped}${r.failed ? ` · failed ${r.failed}` : ""}`,
      );
      await refresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Email generation failed");
    } finally {
      setRunning(false);
    }
  };

  if (!progress) {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading email generation status…
        </div>
      </section>
    );
  }

  const pct =
    progress.approved_leads > 0
      ? Math.round((progress.leads_with_drafts / progress.approved_leads) * 100)
      : 0;
  const allDone = progress.approved_leads > 0 && progress.leads_pending === 0;

  return (
    <section className="glass rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Mail className="size-5 text-primary" /> AI email generation
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Writes 3 personalized emails (initial + 2 follow-ups) for every approved lead,
            using their enrichment data and your ICP.
          </p>
        </div>
        <Button
          onClick={start}
          disabled={running || progress.leads_pending === 0 || !progress.has_icp}
          className="gradient-primary text-white"
        >
          {running ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" /> Writing…
            </>
          ) : allDone ? (
            "All drafts ready"
          ) : (
            <>
              <Sparkles className="mr-2 size-4" />
              Generate for {progress.leads_pending} leads
            </>
          )}
        </Button>
      </div>

      {!progress.has_icp && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
          Run AI lead qualification first — generation needs the ICP you defined there.
        </div>
      )}

      {progress.approved_leads === 0 && (
        <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          No approved leads yet. Qualify leads above first.
        </div>
      )}

      {progress.approved_leads > 0 && (
        <>
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {progress.leads_with_drafts} / {progress.approved_leads} leads have drafts
              </span>
              <span className="font-mono">{pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Stat icon={Users} tone="text-primary" label="Approved" value={progress.approved_leads} />
            <Stat
              icon={FileText}
              tone="text-success"
              label="With drafts"
              value={progress.leads_with_drafts}
            />
            <Stat
              icon={Mail}
              tone="text-muted-foreground"
              label="Total emails"
              value={progress.total_drafts}
            />
          </div>
        </>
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
  icon: typeof Mail;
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
