import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  verifyCampaignLeads,
  getVerificationProgress,
  type VerificationProgress,
} from "@/lib/verify.functions";
import {
  getVerificationSettings,
  updateVerificationSettings,
  type VerificationSettings,
} from "@/lib/verify-settings.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  ShieldCheck,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  HelpCircle,
  Ban,
  UserX,
  KeyRound,
  Settings2,
} from "lucide-react";

type Props = {
  campaignId: string;
};

const STATUS_META: Record<
  string,
  { label: string; tone: string; Icon: typeof CheckCircle2 }
> = {
  valid: { label: "Valid", tone: "text-success", Icon: CheckCircle2 },
  invalid: { label: "Invalid", tone: "text-destructive", Icon: XCircle },
  risky: { label: "Catch-all", tone: "text-warning", Icon: AlertTriangle },
  disposable: { label: "Disposable", tone: "text-destructive", Icon: Ban },
  role: { label: "Role-based", tone: "text-warning", Icon: UserX },
  unknown: { label: "Unknown", tone: "text-muted-foreground", Icon: HelpCircle },
};

export function VerifyLeadsPanel({ campaignId }: Props) {
  const callProgress = useServerFn(getVerificationProgress);
  const callVerify = useServerFn(verifyCampaignLeads);
  const callGetSettings = useServerFn(getVerificationSettings);
  const callUpdateSettings = useServerFn(updateVerificationSettings);
  const [progress, setProgress] = useState<VerificationProgress | null>(null);
  const [settings, setSettings] = useState<VerificationSettings | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [running, setRunning] = useState(false);

  const refresh = async () => {
    try {
      const [p, s] = await Promise.all([
        callProgress({ data: { campaignId } }),
        callGetSettings({ data: { campaignId } }),
      ]);
      setProgress(p);
      setSettings(s);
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

  const toggleSetting = async (
    key: keyof VerificationSettings,
    value: boolean,
  ) => {
    if (!settings) return;
    const prev = settings;
    setSettings({ ...settings, [key]: value });
    try {
      await callUpdateSettings({ data: { campaignId, [key]: value } });
      toast.success("Settings updated");
    } catch (e: unknown) {
      setSettings(prev);
      toast.error(e instanceof Error ? e.message : "Update failed");
    }
  };

  const start = async () => {
    if (!progress) return;
    if (!progress.reoon_configured) {
      toast.error("Add your Reoon API key in Settings → Integrations first.");
      return;
    }
    if (progress.pending === 0) {
      toast.info("All leads are already verified.");
      return;
    }
    setRunning(true);
    try {
      const r = await callVerify({ data: { campaignId } });
      toast.success(
        `Verified ${r.verified} leads — ${r.breakdown.valid} valid, ${r.breakdown.invalid} invalid`,
      );
      await refresh();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Verification failed";
      toast.error(msg);
    } finally {
      setRunning(false);
    }
  };

  if (!progress) {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading verification status…
        </div>
      </section>
    );
  }

  const pct =
    progress.total > 0 ? Math.round((progress.verified / progress.total) * 100) : 0;

  return (
    <section className="glass rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck className="size-5 text-primary" /> Email verification
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Reoon verifies each lead's deliverability before AI generation. Lowers
            bounce rates and protects mailbox health.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setShowSettings((v) => !v)}
            title="Verification settings"
          >
            <Settings2 className="size-4" />
          </Button>
          <Button
            onClick={start}
            disabled={running || progress.pending === 0 || !progress.reoon_configured}
            className="gradient-primary text-white"
          >
            {running ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" /> Verifying…
              </>
            ) : progress.pending === 0 ? (
              "All verified"
            ) : (
              `Verify ${progress.pending} leads`
            )}
          </Button>
        </div>
      </div>

      {showSettings && settings && (
        <div className="space-y-3 rounded-lg border bg-card/40 p-4">
          <div className="text-sm font-semibold">Sending policy</div>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label className="text-sm">Skip catch-all emails</Label>
              <p className="text-xs text-muted-foreground">
                Off by default. Catch-all domains accept any address, so these can't be fully confirmed, but most are real people.
              </p>
            </div>
            <Switch
              checked={settings.block_risky_sends}
              onCheckedChange={(v) => toggleSetting("block_risky_sends", v)}
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label className="text-sm">Require verification before sending</Label>
              <p className="text-xs text-muted-foreground">
                Blocks unverified leads. Strongest protection for sender reputation.
              </p>
            </div>
            <Switch
              checked={settings.require_verification}
              onCheckedChange={(v) => toggleSetting("require_verification", v)}
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label className="text-sm">Auto-verify on lead import</Label>
              <p className="text-xs text-muted-foreground">
                Automatically run verification when new leads are uploaded.
              </p>
            </div>
            <Switch
              checked={settings.auto_verify_on_import}
              onCheckedChange={(v) => toggleSetting("auto_verify_on_import", v)}
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label className="text-sm">Default web enrichment on for new leads</Label>
              <p className="text-xs text-muted-foreground">
                Reads each lead's website via TinyFish for AI context.
              </p>
            </div>
            <Switch
              checked={settings.default_enable_enrichment}
              onCheckedChange={(v) =>
                toggleSetting("default_enable_enrichment", v)
              }
            />
          </div>
        </div>
      )}

      {!progress.reoon_configured && (
        <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
          <KeyRound className="mt-0.5 size-5 shrink-0 text-warning" />
          <div className="flex-1 text-sm">
            <div className="font-semibold">Reoon API key not configured</div>
            <p className="mt-1 text-muted-foreground">
              Add your Reoon API key to enable verification. It costs about $0.001
              per email and protects your sender reputation.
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
            {progress.verified} / {progress.total} verified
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
      {progress.verified > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {(Object.keys(STATUS_META) as Array<keyof typeof STATUS_META>).map((k) => {
            const meta = STATUS_META[k];
            const count = progress.breakdown[k as keyof typeof progress.breakdown] ?? 0;
            return (
              <div
                key={k}
                className="flex items-center gap-2 rounded-lg border bg-card/40 px-3 py-2"
              >
                <meta.Icon className={`size-4 ${meta.tone}`} />
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">{meta.label}</div>
                  <div className="text-sm font-semibold">{count}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {progress.total === 0 && (
        <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Upload leads to this campaign before verifying.
        </div>
      )}

      {progress.verified > 0 && progress.pending === 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/5 p-3 text-sm">
          <CheckCircle2 className="size-4 text-success" />
          <span>
            All leads verified.{" "}
            <Badge variant="secondary" className="ml-1">
              {progress.breakdown.valid} safe to send
            </Badge>{" "}
            <span className="text-muted-foreground">
              — next step: enrichment & AI generation.
            </span>
          </span>
        </div>
      )}
    </section>
  );
}
