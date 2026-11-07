import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  enrichCampaignLeads,
  getEnrichmentProgress,
  type EnrichmentProgress,
} from "@/lib/enrich.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  Globe,
  Loader2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  KeyRound,
  Sparkles,
} from "lucide-react";

type Props = { campaignId: string };

export function EnrichLeadsPanel({ campaignId }: Props) {
  const callProgress = useServerFn(getEnrichmentProgress);
  const callEnrich = useServerFn(enrichCampaignLeads);
  const [progress, setProgress] = useState<EnrichmentProgress | null>(null);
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
    if (!progress.scraper_configured) {
      toast.error("Add your TinyFish API key in Settings → Integrations first.");
      return;
    }
    if (progress.pending === 0) {
      toast.info("Nothing left to enrich.");
      return;
    }
    setRunning(true);
    try {
      const r = await callEnrich({ data: { campaignId } });
      toast.success(`Enriched ${r.enriched} leads (${r.failed} failed)`);
      await refresh();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Enrichment failed";
      toast.error(msg);
    } finally {
      setRunning(false);
    }
  };

  if (!progress) {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading enrichment status…
        </div>
      </section>
    );
  }

  const scrapableTotal = progress.total - progress.skipped;
  const pct =
    scrapableTotal > 0
      ? Math.round(((progress.enriched + progress.failed) / scrapableTotal) * 100)
      : 0;

  return (
    <section className="glass rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Globe className="size-5 text-primary" /> Lead enrichment
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            TinyFish reads each lead's website into clean text so the AI can write
            hyper-personalized first lines. LinkedIn profiles are skipped (they need a login).
          </p>
        </div>
        <Button
          onClick={start}
          disabled={running || progress.pending === 0 || !progress.scraper_configured}
          className="gradient-primary text-white"
        >
          {running ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" /> Enriching…
            </>
          ) : progress.pending === 0 ? (
            "Up to date"
          ) : (
            `Enrich ${progress.pending} leads`
          )}
        </Button>
      </div>

      {!progress.scraper_configured && (
        <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
          <KeyRound className="mt-0.5 size-5 shrink-0 text-warning" />
          <div className="flex-1 text-sm">
            <div className="font-semibold">TinyFish API key not configured</div>
            <p className="mt-1 text-muted-foreground">
              Add your TinyFish API key to enable lead enrichment. It's free for up to 1,000
              websites a day. Get a key at{" "}
              <a
                href="https://agent.tinyfish.ai/api-keys"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                agent.tinyfish.ai
              </a>
              .
            </p>
            <Link
              to="/settings"
              className="mt-2 inline-flex text-sm font-medium text-primary hover:underline"
            >
              Open Settings → Integrations →
            </Link>
          </div>
        </div>
      )}

      {/* Progress bar */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {progress.enriched + progress.failed} / {scrapableTotal} processed
          </span>
          <span className="font-mono">{pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Breakdown */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat icon={CheckCircle2} tone="text-success" label="Enriched" value={progress.enriched} />
        <Stat icon={Sparkles} tone="text-primary" label="Pending" value={progress.pending} />
        <Stat icon={XCircle} tone="text-destructive" label="Failed" value={progress.failed} />
        <Stat icon={HelpCircle} tone="text-muted-foreground" label="No URL" value={progress.skipped} />
      </div>

      {progress.total === 0 && (
        <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Upload leads (with website or LinkedIn columns) before enriching.
        </div>
      )}

      {progress.skipped > 0 && progress.total > 0 && (
        <p className="text-xs text-muted-foreground">
          {progress.skipped} lead{progress.skipped === 1 ? "" : "s"} have no website
          or LinkedIn URL — they'll be skipped during enrichment.
        </p>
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
