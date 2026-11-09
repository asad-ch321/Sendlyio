import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { generateEmail } from "@/lib/ai-email.functions";
import { checkSpamScore, type SpamCheckResult } from "@/lib/spam-check.functions";
import { launchCampaign, pauseCampaign, resumeCampaign, getCampaignSendStats } from "@/lib/send/scheduler.functions";
import { sendTestEmail } from "@/lib/send/test-send.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Sparkles, Plus, Trash2, Loader2, Save, ShieldCheck, AlertTriangle, Users } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { VerifyLeadsPanel } from "@/components/campaigns/VerifyLeadsPanel";
import { EnrichLeadsPanel } from "@/components/campaigns/EnrichLeadsPanel";
import { GenerateEmailsPanel } from "@/components/campaigns/GenerateEmailsPanel";
import { ApprovalGatePanel } from "@/components/campaigns/ApprovalGatePanel";
import { InboxReadinessPanel } from "@/components/campaigns/InboxReadinessPanel";
import { CampaignReportsPanel } from "@/components/campaigns/CampaignReportsPanel";
import { AddLeadDialog, ImportCsvDialog, AddFromListDialog } from "@/components/leads/LeadDialogs";
import { AutopilotPanel } from "@/components/campaigns/AutopilotPanel";
import { ReviewLeadsPanel } from "@/components/campaigns/ReviewLeadsPanel";

type Campaign = {
  id: string; name: string; status: string;
  daily_send_limit: number | null;
  schedule_start_hour: number | null; schedule_end_hour: number | null;
  schedule_timezone: string | null;
  schedule_days: number[] | null;
  inbox_ids?: string[] | null;
  agent_managed?: boolean;
  agent_brief?: Record<string, any> | null;
  auto_mode?: boolean;
};

type SmtpInboxMissingImap = { id: string; email: string };

type Sequence = {
  id: string; step_order: number; delay_days: number;
  subject: string; body: string;
};

export const Route = createFileRoute("/_authenticated/campaigns/$id")({
  component: CampaignDetail,
});

const WIZARD_STEPS = ["Recipients", "Verify", "Enrich", "Write emails", "Approve & launch"];

function CampaignDetail() {
  const { id } = useParams({ from: "/_authenticated/campaigns/$id" });
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [steps, setSteps] = useState<Sequence[]>([]);
  const [loading, setLoading] = useState(true);
  const [leadCount, setLeadCount] = useState(0);
  const [tempCounts, setTempCounts] = useState({ cold: 0, warm: 0, hot: 0, lost: 0 });
  const [stats, setStats] = useState<{ queued: number; sent: number; failed: number; approved: number; stopped: number; replied: number; nextSendAt: string | null } | null>(null);
  const [launching, setLaunching] = useState(false);
  const [smtpMissingImap, setSmtpMissingImap] = useState<SmtpInboxMissingImap[]>([]);
  const [leadsVersion, setLeadsVersion] = useState(0);
  const [wizardStep, setWizardStep] = useState(0);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const callLaunch = useServerFn(launchCampaign);
  const callPause = useServerFn(pauseCampaign);
  const callResume = useServerFn(resumeCampaign);
  const callStats = useServerFn(getCampaignSendStats);
  const callSpam = useServerFn(checkSpamScore);
  const callTest = useServerFn(sendTestEmail);
  const [testing, setTesting] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data: c }, { data: s }, { count }] = await Promise.all([
      supabase.from("campaigns").select("*").eq("id", id).single(),
      supabase.from("sequences").select("*").eq("campaign_id", id).order("step_order"),
      supabase.from("leads").select("id", { count: "exact", head: true }).eq("campaign_id", id),
    ]);
    const campaignRow = c as Campaign | null;
    setCampaign(campaignRow);
    setSteps((s as Sequence[]) ?? []);
    setLeadCount(count ?? 0);

    // Temperature breakdown for this campaign (cold/warm/hot/lost).
    const { data: tempRows } = await (supabase as any)
      .from("leads").select("temperature").eq("campaign_id", id);
    const tc = { cold: 0, warm: 0, hot: 0, lost: 0 };
    for (const r of (tempRows ?? []) as { temperature: string | null }[]) {
      const t = (r.temperature ?? "cold").toLowerCase();
      if (t === "warm") tc.warm++;
      else if (t === "hot") tc.hot++;
      else if (t === "lost") tc.lost++;
      else tc.cold++;
    }
    setTempCounts(tc);

    // Look up SMTP inboxes without IMAP configured (for warning banner).
    let q = supabase
      .from("inboxes")
      .select("id, email, imap_host, provider")
      .eq("provider", "smtp");
    const selected = campaignRow?.inbox_ids ?? [];
    if (selected.length > 0) q = q.in("id", selected);
    const { data: ibxs } = await q;
    setSmtpMissingImap(
      (ibxs ?? [])
        .filter((i: any) => !i.imap_host)
        .map((i: any) => ({ id: i.id, email: i.email })),
    );

    setLoading(false);
  };

  useEffect(() => { load(); }, [id]);

  // Refresh lead count + force the Verify/Enrich panels to refetch after leads change.
  const refreshLeads = () => { void load(); setLeadsVersion((v) => v + 1); };

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const s = await callStats({ data: { campaignId: id } });
        if (!cancelled) setStats(s as any);
      } catch { /* ignore */ }
    };
    tick();
    const iv = setInterval(tick, 10_000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [id, callStats]);

  const onLaunch = async () => {
    // Pre-launch spam gate: check the first step's copy before sending.
    const first = steps[0];
    if (first?.body?.trim()) {
      try {
        const sc: any = await callSpam({ data: { subject: first.subject ?? "", body: first.body } });
        if (sc && (sc.rating === "risky" || (sc.score ?? 0) >= 65)) {
          if (!confirm(`Heads up — your first email scored ${sc.score}/100 for spam risk (${sc.rating}). High scores hurt deliverability. Send anyway?`)) return;
        }
      } catch { /* don't block launch if the check itself fails */ }
    }
    setLaunching(true);
    try {
      const r = await callLaunch({ data: { campaignId: id } });
      toast.success(`Campaign launched — ${r.scheduled} emails scheduled`);
      await load();
    } catch (e: any) {
      toast.error(e?.message ?? "Launch failed");
    } finally {
      setLaunching(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const r: any = await callTest({ data: { campaignId: id } });
      toast.success(`Test email sent to ${r.to} — check your inbox.`);
    } catch (e: any) {
      toast.error(e?.message ?? "Test send failed");
    } finally {
      setTesting(false);
    }
  };
  const onPause = async () => {
    try {
      await callPause({ data: { campaignId: id } });
      toast.success("Campaign paused");
      await load();
    } catch (e: any) { toast.error(e?.message ?? "Pause failed"); }
  };
  const onResume = async () => {
    try {
      await callResume({ data: { campaignId: id } });
      toast.success("Campaign resumed");
      await load();
    } catch (e: any) { toast.error(e?.message ?? "Resume failed"); }
  };

  const addStep = async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const next = steps.length;
    const { data, error } = await supabase.from("sequences").insert({
      campaign_id: id,
      user_id: u.user.id,
      step_order: next,
      delay_days: next === 0 ? 0 : 3,
      subject: "",
      body: "",
    }).select("*").single();
    if (error) { toast.error(error.message); return; }
    setSteps([...steps, data as Sequence]);
  };

  const updateStep = async (stepId: string, patch: Partial<Sequence>) => {
    setSteps((prev) => prev.map((s) => s.id === stepId ? { ...s, ...patch } : s));
  };

  const saveStep = async (s: Sequence) => {
    const { error } = await supabase.from("sequences").update({
      subject: s.subject, body: s.body, delay_days: s.delay_days,
    }).eq("id", s.id);
    if (error) toast.error(error.message);
    else toast.success(`Step ${s.step_order + 1} saved`);
  };

  const deleteStep = async (stepId: string) => {
    const { error } = await supabase.from("sequences").delete().eq("id", stepId);
    if (error) { toast.error(error.message); return; }
    setSteps((prev) => prev.filter((s) => s.id !== stepId));
  };

  const updateCampaign = async (patch: Partial<Campaign>) => {
    if (!campaign) return;
    setCampaign({ ...campaign, ...patch });
    const { error } = await supabase.from("campaigns").update(patch as any).eq("id", id);
    if (error) toast.error(error.message);
  };

  const recipientsSection = (
      <section className="glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Users className="size-5 text-primary" /> Recipients
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add the prospects this campaign will email. Import a CSV/Excel list or add one manually — they go straight into this campaign.
            </p>
          </div>
          {campaign && (
            <div className="flex flex-wrap gap-2">
              <AddFromListDialog campaignId={campaign.id} onDone={refreshLeads} />
              <ImportCsvDialog
                campaigns={[{ id: campaign.id, name: campaign.name }]}
                lockedCampaignId={campaign.id}
                onDone={refreshLeads}
              />
              <AddLeadDialog
                campaigns={[{ id: campaign.id, name: campaign.name }]}
                lockedCampaignId={campaign.id}
                onDone={refreshLeads}
              />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-2xl font-bold">{leadCount}</span>
          <span className="text-sm text-muted-foreground">lead{leadCount === 1 ? "" : "s"} in this campaign</span>
          <Link to="/leads" className="ml-auto text-sm font-medium text-primary hover:underline">
            Manage all leads →
          </Link>
        </div>
      </section>
  );

  if (loading || !campaign) {
    return <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link to="/campaigns" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-1 size-4" />Back to campaigns
        </Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-extrabold tracking-tight">{campaign.name}</h1>
              {campaign.agent_managed && (
                <Dialog>
                  <DialogTrigger asChild>
                    <button className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/20">
                      <Sparkles className="size-3" /> Managed by AI
                    </button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Agent brief</DialogTitle>
                      <DialogDescription>What the agent built this campaign around.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 text-sm">
                      {campaign.agent_brief ? Object.entries(campaign.agent_brief).map(([k, v]) => (
                        <div key={k}>
                          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k.replace(/_/g, " ")}</div>
                          <div className="mt-0.5 whitespace-pre-wrap">{typeof v === "string" ? v : JSON.stringify(v, null, 2)}</div>
                        </div>
                      )) : <p className="text-muted-foreground">No brief recorded.</p>}
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>
            <div className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
              <Badge variant={campaign.status === "active" ? "default" : "secondary"}>{campaign.status}</Badge>
              <span className="font-mono">{leadCount} leads · {steps.length} steps</span>
            </div>
          </div>
          <div className="flex gap-2">
            {campaign.status === "draft" ? (
              <>
                <Button variant="outline" onClick={sendTest} disabled={testing || steps.length === 0}>
                  {testing ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  Send test to me
                </Button>
                {/* In Autopilot, launch happens via "Approve & send all" — hide the
                    manual Launch button so the two don't confuse. */}
                {!(campaign.auto_mode && !showAdvanced) && (
                  <Button onClick={onLaunch} disabled={launching || steps.length === 0 || (stats?.approved ?? 0) === 0} className="gradient-primary text-white">
                    {launching ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                    Launch campaign
                  </Button>
                )}
              </>
            ) : campaign.status === "active" ? (
              <Button variant="outline" onClick={onPause}>Pause</Button>
            ) : (
              <Button onClick={onResume} className="gradient-primary text-white">Resume</Button>
            )}
          </div>
        </div>

        {smtpMissingImap.length > 0 && (
          <Alert className="mt-4 border-amber-500/40 bg-amber-500/5">
            <AlertTriangle className="size-4 text-amber-600" />
            <AlertTitle className="text-amber-700">Reply detection disabled for {smtpMissingImap.length} inbox{smtpMissingImap.length > 1 ? "es" : ""}</AlertTitle>
            <AlertDescription className="text-muted-foreground">
              The following SMTP inbox{smtpMissingImap.length > 1 ? "es are" : " is"} missing IMAP credentials, so replies won't be detected automatically:
              <span className="ml-1 font-medium text-foreground">{smtpMissingImap.map((i) => i.email).join(", ")}</span>.
              {" "}You can still launch — add IMAP host/user/password from{" "}
              <Link to="/inboxes" className="underline">Inboxes</Link> any time to enable reply detection.
            </AlertDescription>
          </Alert>
        )}

        {stats && (campaign.status === "active" || campaign.status === "paused" || (stats.queued + stats.sent + stats.failed) > 0) && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile label="Queued" value={stats.queued} />
            <StatTile label="Sent" value={stats.sent} accent="text-success" />
            <StatTile label="Replied" value={stats.replied} accent="text-primary" />
            <StatTile label="Failed" value={stats.failed} accent="text-destructive" />
            <StatTile label="Stopped" value={stats.stopped} />
            <StatTile label="Next send" value={stats.nextSendAt ? new Date(stats.nextSendAt).toLocaleString() : "—"} small />
          </div>
        )}

        {leadCount > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="🔥 Hot" value={tempCounts.hot} accent="text-destructive" />
            <StatTile label="Warm" value={tempCounts.warm} accent="text-warning" />
            <StatTile label="Cold" value={tempCounts.cold} />
            <StatTile label="Lost" value={tempCounts.lost} />
          </div>
        )}
      </div>

      {campaign.auto_mode && !showAdvanced ? (
        <div className="space-y-6">
          {recipientsSection}
          <AutopilotPanel
            campaignId={id}
            leadCount={leadCount}
            hasSteps={steps.length > 0}
            icp={(campaign.agent_brief as { icp?: string } | null)?.icp ?? null}
            status={campaign.status}
            onLaunched={load}
          />
          <InboxReadinessPanel campaignId={id} />
          <div className="flex justify-center">
            <Button variant="ghost" size="sm" onClick={() => setShowAdvanced(true)}>See all emails and settings</Button>
          </div>
        </div>
      ) : (
        <>
          {campaign.auto_mode && (
            <div className="mb-2 flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setShowAdvanced(false)}>← Back to Autopilot</Button>
            </div>
          )}
      {/* ── Guided setup wizard ─────────────────────────────────── */}
      <div className="glass rounded-2xl p-4">
        <div className="flex items-center overflow-x-auto pb-1">
          {WIZARD_STEPS.map((title, i) => (
            <div key={title} className="flex items-center">
              <button type="button" onClick={() => setWizardStep(i)} className="flex shrink-0 items-center gap-2">
                <span
                  className={`grid size-7 place-items-center rounded-full text-xs font-bold transition ${
                    i === wizardStep
                      ? "gradient-primary text-white ring-2 ring-primary/30"
                      : i < wizardStep
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {i + 1}
                </span>
                <span className={`whitespace-nowrap text-sm ${i === wizardStep ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                  {title}
                </span>
              </button>
              {i < WIZARD_STEPS.length - 1 && <div className="mx-3 h-px w-6 shrink-0 bg-border sm:w-10" />}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        {wizardStep === 0 && recipientsSection}

        {wizardStep === 1 && (
          <>
            <VerifyLeadsPanel key={`verify-${leadsVersion}`} campaignId={id} />
            <ReviewLeadsPanel campaignId={id} onChange={refreshLeads} />
          </>
        )}

        {wizardStep === 2 && <EnrichLeadsPanel key={`enrich-${leadsVersion}`} campaignId={id} />}

        {wizardStep === 3 && (
          <>
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Sequence steps</h2>
          <Button variant="outline" onClick={addStep}><Plus className="mr-2 size-4" />Add step</Button>
        </div>

        {steps.length === 0 ? (
          <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
            No steps yet. Add your first email to get started.
          </div>
        ) : (
          steps.map((s, idx) => (
            <StepCard
              key={s.id}
              step={s}
              isFirst={idx === 0}
              previousSubject={idx > 0 ? steps[idx - 1].subject : ""}
              onChange={(patch) => updateStep(s.id, patch)}
              onSave={() => saveStep(s)}
              onDelete={() => deleteStep(s.id)}
            />
          ))
        )}
      </section>
            <GenerateEmailsPanel campaignId={id} />
          </>
        )}

        {wizardStep === 4 && (
          <>
            <ApprovalGatePanel campaignId={id} />
            <InboxReadinessPanel campaignId={id} />
      <section className="glass rounded-2xl p-6">
        <h2 className="text-lg font-semibold">Schedule & limits</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="space-y-1">
            <Label>Daily limit</Label>
            <Input type="number" value={campaign.daily_send_limit ?? 100}
              onChange={(e) => updateCampaign({ daily_send_limit: Number(e.target.value) })} />
          </div>
          <div className="space-y-1">
            <Label>Start hour (24h)</Label>
            <Input type="number" min={0} max={23} value={campaign.schedule_start_hour ?? 9}
              onChange={(e) => updateCampaign({ schedule_start_hour: Number(e.target.value) })} />
          </div>
          <div className="space-y-1">
            <Label>End hour (24h)</Label>
            <Input type="number" min={0} max={23} value={campaign.schedule_end_hour ?? 17}
              onChange={(e) => updateCampaign({ schedule_end_hour: Number(e.target.value) })} />
          </div>
        </div>
        <div className="mt-4 space-y-1">
          <Label>Timezone</Label>
          <Input value={campaign.schedule_timezone ?? "UTC"}
            onChange={(e) => updateCampaign({ schedule_timezone: e.target.value })}
            placeholder="UTC, America/New_York, Asia/Karachi…" />
        </div>
        <div className="mt-4 space-y-2">
          <Label>Sending days</Label>
          <div className="flex flex-wrap gap-2">
            {[
              { v: 0, l: "Sun" }, { v: 1, l: "Mon" }, { v: 2, l: "Tue" }, { v: 3, l: "Wed" },
              { v: 4, l: "Thu" }, { v: 5, l: "Fri" }, { v: 6, l: "Sat" },
            ].map(({ v, l }) => {
              const days = ((campaign as any).schedule_days as number[] | null) ?? [1, 2, 3, 4, 5];
              const active = days.includes(v);
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    const next = active ? days.filter((d) => d !== v) : [...days, v].sort();
                    updateCampaign({ schedule_days: next } as any);
                  }}
                  className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                    active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {l}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">Emails will only be sent on selected days, between the start and end hours of the chosen timezone.</p>
        </div>
      </section>
            <CampaignReportsPanel campaignId={id} />
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button variant="outline" onClick={() => setWizardStep((s) => Math.max(0, s - 1))} disabled={wizardStep === 0}>
          <ArrowLeft className="mr-1 size-4" /> Back
        </Button>
        <span className="text-xs font-medium text-muted-foreground">Step {wizardStep + 1} of {WIZARD_STEPS.length}</span>
        {wizardStep < WIZARD_STEPS.length - 1 ? (
          <Button onClick={() => setWizardStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))} className="gradient-primary text-white">
            Next <ArrowRight className="ml-1 size-4" />
          </Button>
        ) : (
          <Button onClick={onLaunch} disabled={launching || steps.length === 0 || (stats?.approved ?? 0) === 0} className="gradient-primary text-white">
            {launching ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Launch campaign
          </Button>
        )}
      </div>
        </>
      )}
    </div>
  );
}

function StepCard({
  step, isFirst, previousSubject, onChange, onSave, onDelete,
}: {
  step: Sequence; isFirst: boolean; previousSubject: string;
  onChange: (p: Partial<Sequence>) => void; onSave: () => void; onDelete: () => void;
}) {
  const [aiOpen, setAiOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [goal, setGoal] = useState("");
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState<"friendly" | "professional" | "direct" | "casual">("professional");
  const callGen = useServerFn(generateEmail);

  const runAi = async () => {
    if (!goal.trim()) { toast.error("Describe your goal first"); return; }
    setGenerating(true);
    try {
      // Pull profile for sender context
      const { data: prof } = await supabase.from("profiles").select("sender_name, company_description").maybeSingle();
      const out = await callGen({
        data: {
          goal,
          audience,
          tone,
          senderName: prof?.sender_name ?? "",
          companyDescription: prof?.company_description ?? "",
          stepNumber: step.step_order + 1,
          previousSubject,
        },
      });
      onChange({ subject: out.subject, body: out.body });
      toast.success("AI draft inserted");
      setAiOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "AI generation failed");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="grid size-8 place-items-center rounded-full gradient-primary text-sm font-bold text-white">
            {step.step_order + 1}
          </div>
          <h3 className="font-semibold">Step {step.step_order + 1} {isFirst ? "— Initial" : "— Follow-up"}</h3>
        </div>
        <div className="flex items-center gap-2">
          {!isFirst && (
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">Wait</Label>
              <Input type="number" min={0} max={60} className="w-20"
                value={step.delay_days}
                onChange={(e) => onChange({ delay_days: Number(e.target.value) })} />
              <span className="text-xs text-muted-foreground">days</span>
            </div>
          )}
          <Dialog open={aiOpen} onOpenChange={setAiOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm"><Sparkles className="mr-2 size-4 text-primary" />AI draft</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Generate with AI</DialogTitle>
                <DialogDescription>Describe what you want this email to do.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Goal</Label>
                  <Textarea rows={3} placeholder="Book a 15-min demo with founders of B2B SaaS startups about our outbound tool"
                    value={goal} onChange={(e) => setGoal(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Audience (optional)</Label>
                  <Input placeholder="Founders & heads of growth at seed-Series B SaaS"
                    value={audience} onChange={(e) => setAudience(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Tone</Label>
                  <Select value={tone} onValueChange={(v) => setTone(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="professional">Professional</SelectItem>
                      <SelectItem value="friendly">Friendly</SelectItem>
                      <SelectItem value="direct">Direct</SelectItem>
                      <SelectItem value="casual">Casual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setAiOpen(false)}>Cancel</Button>
                <Button onClick={runAi} disabled={generating} className="gradient-primary text-white">
                  {generating ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
                  Generate
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Button variant="ghost" size="icon" onClick={onDelete}><Trash2 className="size-4" /></Button>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div className="space-y-1">
          <Label>Subject</Label>
          <Input value={step.subject} onChange={(e) => onChange({ subject: e.target.value })}
            placeholder="Quick question, {{first_name}}" />
        </div>
        <div className="space-y-1">
          <Label>Body</Label>
          <Textarea rows={8} value={step.body} onChange={(e) => onChange({ body: e.target.value })}
            placeholder="Hi {{first_name}}, ..." className="font-mono text-sm" />
          <p className="text-xs text-muted-foreground">Merge tags: {"{{first_name}}"}, {"{{last_name}}"}, {"{{company}}"}</p>
        </div>
        <SpamCheckPanel subject={step.subject} body={step.body} />
        <div className="flex justify-end">
          <Button onClick={onSave} size="sm"><Save className="mr-2 size-4" />Save step</Button>
        </div>
      </div>
    </div>
  );
}

function SpamCheckPanel({ subject, body }: { subject: string; body: string }) {
  const callCheck = useServerFn(checkSpamScore);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SpamCheckResult | null>(null);

  const run = async () => {
    if (!body.trim()) { toast.error("Write the email body first"); return; }
    setLoading(true);
    try {
      const r = await callCheck({ data: { subject, body } });
      setResult(r);
    } catch (e: any) { toast.error(e?.message ?? "Spam check failed"); }
    finally { setLoading(false); }
  };

  const ratingColor = result?.rating === "great" ? "text-success"
    : result?.rating === "good" ? "text-success"
    : result?.rating === "warning" ? "text-warning" : "text-destructive";

  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4 text-primary" />Spam score</div>
        <Button size="sm" variant="outline" onClick={run} disabled={loading}>
          {loading ? <Loader2 className="mr-2 size-3 animate-spin" /> : null}Check
        </Button>
      </div>
      {result && (
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex items-center gap-3">
            <span className={`text-2xl font-bold ${ratingColor}`}>{result.score}</span>
            <span className={`text-xs uppercase font-semibold ${ratingColor}`}>{result.rating}</span>
            <span className="text-xs text-muted-foreground">/ 100 (lower is better)</span>
          </div>
          {result.issues.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-muted-foreground">Issues</div>
              <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground space-y-0.5">
                {result.issues.map((i, k) => <li key={k}>{i}</li>)}
              </ul>
            </div>
          )}
          {result.suggestions.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-muted-foreground">Suggestions</div>
              <ul className="mt-1 list-disc pl-5 text-xs space-y-0.5">
                {result.suggestions.map((s, k) => <li key={k}>{s}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatTile({ label, value, accent, small }: { label: string; value: number | string; accent?: string; small?: boolean }) {
  return (
    <div className="glass rounded-xl p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-1 font-bold ${small ? "text-xs" : "text-2xl"} ${accent ?? ""}`}>{value}</div>
    </div>
  );
}
