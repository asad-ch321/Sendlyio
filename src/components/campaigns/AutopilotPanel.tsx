import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { verifyCampaignLeads } from "@/lib/verify.functions";
import { enrichCampaignLeads } from "@/lib/enrich.functions";
import { verdictCampaignLeads, getReviewLeads, decideReviewLeads, type ReviewLead } from "@/lib/verdict.functions";
import { generateCampaignEmails, getGenerationProgress } from "@/lib/generate.functions";
import { listCampaignDrafts, bulkSetStatus, type DraftsResponse } from "@/lib/approval.functions";
import { launchCampaign } from "@/lib/send/scheduler.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Circle, MinusCircle, AlertTriangle, Rocket, Send, Mail, UserCheck, Check, X } from "lucide-react";

function verifPill(status: string | null) {
  const s = (status ?? "").toLowerCase();
  if (!s || s === "unknown") return null;
  const warn = s === "risky" || s === "catch_all" || s === "catchall" || s === "accept_all";
  const label = s === "catch_all" || s === "catchall" || s === "accept_all" ? "risky" : s;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${warn ? "border-warning/40 bg-warning/10 text-warning" : "border-border bg-muted text-muted-foreground"}`}>
      {warn && <AlertTriangle className="size-3" />}{label}
    </span>
  );
}

type Props = {
  campaignId: string;
  leadCount: number;
  hasSteps: boolean;
  icp: string | null;
  status: string;
  onLaunched: () => void;
};

type StageKey = "verify" | "enrich" | "qualify" | "generate";
type StageState = "todo" | "running" | "done" | "skipped" | "error";
type Phase = "init" | "idle" | "running" | "review" | "launched";

const STAGES: { key: StageKey; label: string; desc: string }[] = [
  { key: "verify", label: "Verify emails", desc: "Checking deliverability so we don't email dead inboxes" },
  { key: "enrich", label: "Enrich leads", desc: "Reading each prospect's website & LinkedIn" },
  { key: "qualify", label: "Qualify leads", desc: "AI scores each lead against your ideal customer" },
  { key: "generate", label: "Write emails", desc: "AI drafts 3 personalized emails per good-fit lead" },
];

export function AutopilotPanel({ campaignId, leadCount, hasSteps, icp, status, onLaunched }: Props) {
  const callVerify = useServerFn(verifyCampaignLeads);
  const callEnrich = useServerFn(enrichCampaignLeads);
  const callVerdict = useServerFn(verdictCampaignLeads);
  const callGenerate = useServerFn(generateCampaignEmails);
  const callGenProgress = useServerFn(getGenerationProgress);
  const callDrafts = useServerFn(listCampaignDrafts);
  const callBulk = useServerFn(bulkSetStatus);
  const callLaunch = useServerFn(launchCampaign);
  const callReviewList = useServerFn(getReviewLeads);
  const callDecide = useServerFn(decideReviewLeads);

  const [phase, setPhase] = useState<Phase>("init");
  const [stages, setStages] = useState<Record<StageKey, StageState>>({
    verify: "todo", enrich: "todo", qualify: "todo", generate: "todo",
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftsResponse | null>(null);
  const [reviewLeads, setReviewLeads] = useState<ReviewLead[] | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [hasActiveInbox, setHasActiveInbox] = useState(false);
  const [launching, setLaunching] = useState(false);
  const startedRef = useRef(false);

  const setStage = (k: StageKey, s: StageState) =>
    setStages((prev) => ({ ...prev, [k]: s }));

  const loadDrafts = async () => {
    try {
      const d = (await callDrafts({ data: { campaignId } })) as DraftsResponse;
      setDrafts(d);
    } catch { /* ignore */ }
  };

  const loadReview = async () => {
    try {
      const r = (await callReviewList({ data: { campaignId } })) as ReviewLead[];
      setReviewLeads(r);
    } catch { setReviewLeads([]); }
  };

  // Add risky/borderline leads, then CONTINUE autopilot: write their emails.
  const addReview = async (ids: string[]) => {
    if (ids.length === 0 || reviewBusy) return;
    setReviewBusy(true);
    try {
      await callDecide({ data: { leadIds: ids, decision: "add" } });
      setStage("generate", "running");
      await callGenerate({ data: { campaignId } });
      setStage("generate", "done");
      await Promise.all([loadDrafts(), loadReview()]);
      toast.success(`Added ${ids.length} — emails written, ready to send`);
    } catch (e: any) {
      setStage("generate", "error");
      toast.error(e?.message ?? "Failed to add leads");
    } finally {
      setReviewBusy(false);
    }
  };

  const skipReview = async (ids: string[]) => {
    if (ids.length === 0 || reviewBusy) return;
    setReviewBusy(true);
    try {
      await callDecide({ data: { leadIds: ids, decision: "skip" } });
      await loadReview();
      toast.success(`Skipped ${ids.length} to Excluded Contacts`);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    } finally {
      setReviewBusy(false);
    }
  };

  // One-time init: decide where to resume, then auto-run if needed.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      // Already live → nothing to run.
      if (status === "active" || status === "paused") {
        setPhase("launched");
        return;
      }
      const { count } = await supabase
        .from("inboxes")
        .select("id", { count: "exact", head: true })
        .eq("status", "active");
      setHasActiveInbox((count ?? 0) > 0);

      if (leadCount === 0) {
        setPhase("idle");
        return;
      }
      // Already generated? jump straight to review.
      try {
        const gp = (await callGenProgress({ data: { campaignId } })) as { total_drafts: number; leads_pending: number };
        if (gp.total_drafts > 0 && gp.leads_pending === 0) {
          setStages({ verify: "done", enrich: "done", qualify: "done", generate: "done" });
          await Promise.all([loadDrafts(), loadReview()]);
          setPhase("review");
          return;
        }
      } catch { /* fall through to run */ }
      void runChain();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runChain = async () => {
    setPhase("running");
    setErrorMsg(null);

    // Stage 1 — Verify (best-effort; skip if Reoon not configured)
    setStage("verify", "running");
    try {
      await callVerify({ data: { campaignId } });
      setStage("verify", "done");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (/not configured/i.test(msg)) setStage("verify", "skipped");
      else setStage("verify", "skipped"); // non-fatal — verification is optional
    }

    // Stage 2 — Enrich (best-effort; skip if Jina not configured)
    setStage("enrich", "running");
    try {
      await callEnrich({ data: { campaignId } });
      setStage("enrich", "done");
    } catch {
      setStage("enrich", "skipped"); // non-fatal — generation still works with basic data
    }

    // Stage 3 — Qualify (required: needs an ICP, produces approved leads)
    setStage("qualify", "running");
    if (!icp || icp.trim().length < 10) {
      setStage("qualify", "error");
      setErrorMsg("No ideal-customer (ICP) was set for this campaign. Recreate it via the AI agent, or set it in Advanced → Qualify.");
      setPhase("running");
      return;
    }
    try {
      await callVerdict({ data: { campaignId, icp: icp.trim() } });
      setStage("qualify", "done");
    } catch (e) {
      setStage("qualify", "error");
      setErrorMsg(e instanceof Error ? e.message : "AI qualification failed");
      return;
    }

    // Stage 4 — Generate emails for approved leads
    setStage("generate", "running");
    try {
      await callGenerate({ data: { campaignId } });
      setStage("generate", "done");
    } catch (e) {
      setStage("generate", "error");
      setErrorMsg(e instanceof Error ? e.message : "Email generation failed");
      return;
    }

    await Promise.all([loadDrafts(), loadReview()]);
    setPhase("review");
  };

  const approveAndSend = async () => {
    if (!hasSteps) { toast.error("This campaign has no email steps."); return; }
    if (!hasActiveInbox) { toast.error("Connect a sending inbox first (Inboxes → Connect inbox)."); return; }
    setLaunching(true);
    try {
      await callBulk({ data: { campaignId, fromStatus: "draft", toStatus: "approved" } });
      const r = (await callLaunch({ data: { campaignId } })) as { scheduled: number };
      toast.success(`Sending started — ${r.scheduled} emails scheduled 🚀`);
      setPhase("launched");
      onLaunched();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Launch failed");
    } finally {
      setLaunching(false);
    }
  };

  // ── Render ────────────────────────────────────────────────
  if (phase === "init") {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Starting autopilot…
        </div>
      </section>
    );
  }

  if (phase === "launched") {
    return (
      <section className="glass rounded-2xl p-6 text-center space-y-2">
        <Rocket className="mx-auto size-8 text-primary" />
        <h2 className="text-lg font-semibold">Autopilot is live</h2>
        <p className="text-sm text-muted-foreground">
          Your emails are scheduled and sending automatically on the campaign schedule.
          Track progress in the stats above and in <Link to="/analytics" className="text-primary underline">Analytics</Link>.
        </p>
      </section>
    );
  }

  if (phase === "idle") {
    return (
      <section className="glass rounded-2xl p-6 space-y-3 text-center">
        <Mail className="mx-auto size-8 text-primary" />
        <h2 className="text-lg font-semibold">Add your leads to start</h2>
        <p className="text-sm text-muted-foreground">
          Autopilot runs the moment this campaign has prospects. Add a list in the <span className="font-medium text-foreground">Recipients</span> section above,
          then it will verify, research, qualify, and write emails automatically.
        </p>
      </section>
    );
  }

  const draftCount = drafts?.stats.draft ?? 0;
  const approvedCount = drafts?.stats.approved ?? 0;
  const reviewCount = draftCount + approvedCount;
  const sampleLead = drafts?.leads.find((l) => l.drafts.length > 0);
  const sample = sampleLead?.drafts[0];

  return (
    <section className="glass rounded-2xl p-6 space-y-5">
      <div className="flex items-start gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl gradient-primary">
          <Rocket className="size-5 text-white" />
        </div>
        <div>
          <h2 className="text-lg font-semibold">Autopilot</h2>
          <p className="text-sm text-muted-foreground">
            Sit back — Sendlyio verifies, researches, qualifies, and writes your emails automatically.
            You only confirm once before anything sends.
          </p>
        </div>
      </div>

      {/* Stage checklist */}
      <div className="space-y-2">
        {STAGES.map((st) => {
          const s = stages[st.key];
          return (
            <div key={st.key} className="flex items-center gap-3 rounded-lg border bg-card/40 px-3 py-2.5">
              <StageIcon state={s} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{st.label}</div>
                <div className="truncate text-xs text-muted-foreground">{st.desc}</div>
              </div>
              <span className="text-xs font-medium capitalize text-muted-foreground">
                {s === "running" ? "working…" : s === "done" ? "done" : s === "skipped" ? "skipped" : s === "error" ? "error" : ""}
              </span>
            </div>
          );
        })}
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="flex-1">
            <div className="font-medium text-destructive">Autopilot paused</div>
            <p className="mt-0.5 text-muted-foreground">{errorMsg}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => void runChain()}>Retry</Button>
          </div>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-4 border-t pt-5">
          {/* Ready to send */}
          {reviewCount > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Ready to send</div>
                  <div className="text-xs text-muted-foreground">
                    {reviewCount} emails written across {drafts?.leads.filter((l) => l.drafts.length > 0).length ?? 0} qualified leads.
                  </div>
                </div>
                <Button onClick={approveAndSend} disabled={launching} className="gradient-primary text-white">
                  {launching ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
                  Approve &amp; send all
                </Button>
              </div>

              {!hasActiveInbox && (
                <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                  <p className="text-muted-foreground">
                    Connect a sending inbox before sending — go to{" "}
                    <Link to="/inboxes" className="font-medium text-primary underline">Inboxes → Connect inbox</Link> (one-time setup).
                  </p>
                </div>
              )}

              {sample && (
                <div className="rounded-lg border bg-background/60 p-4">
                  <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                    Sample — {sampleLead?.lead.first_name ?? sampleLead?.lead.email}
                  </div>
                  <div className="text-sm font-semibold">{sample.subject}</div>
                  <div className="mt-1 line-clamp-6 whitespace-pre-wrap text-sm text-muted-foreground">{sample.body}</div>
                </div>
              )}
            </>
          )}

          {/* Leads to review — risky emails / uncertain fit. Add → autopilot continues. */}
          {reviewLeads && reviewLeads.length > 0 && (
            <div className="space-y-3 rounded-xl border border-warning/30 bg-warning/5 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <UserCheck className="size-4 text-warning" /> Leads to review ({reviewLeads.length})
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    These didn't auto-qualify — a risky email or an uncertain fit. Add the ones you want and autopilot writes their emails too.
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="outline" disabled={reviewBusy} onClick={() => skipReview(reviewLeads.map((l) => l.id))}>
                    <X className="mr-1 size-4" />Skip all
                  </Button>
                  <Button size="sm" className="gradient-primary text-white" disabled={reviewBusy} onClick={() => addReview(reviewLeads.map((l) => l.id))}>
                    {reviewBusy ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Check className="mr-1 size-4" />}Add all &amp; continue
                  </Button>
                </div>
              </div>
              <div className="divide-y divide-border/40 overflow-hidden rounded-lg border bg-background/60">
                {reviewLeads.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">{l.email}</span>
                        {verifPill(l.reoon_status)}
                        {l.ai_verdict === "maybe" && <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[10px] font-medium text-warning">maybe</span>}
                        {l.ai_verdict === "bad_fit" && <span className="rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive">bad fit</span>}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {[l.first_name, l.last_name].filter(Boolean).join(" ")}{l.company ? ` · ${l.company}` : ""}{l.verdict_reason ? ` — ${l.verdict_reason}` : ""}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <Button size="sm" variant="ghost" disabled={reviewBusy} onClick={() => skipReview([l.id])}>Skip</Button>
                      <Button size="sm" variant="outline" disabled={reviewBusy} onClick={() => addReview([l.id])}>Add</Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Nothing to send and nothing to review */}
          {reviewCount === 0 && (!reviewLeads || reviewLeads.length === 0) && (
            <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              No leads qualified and none left to review. Add more leads, or adjust your ideal customer in <span className="font-medium text-foreground">Advanced → Qualify</span>.
            </div>
          )}

          {reviewCount > 0 && (
            <p className="text-center text-[11px] text-muted-foreground">
              Want to read every email first? Open <span className="font-medium">Advanced</span> below to review them one by one.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function StageIcon({ state }: { state: StageState }) {
  if (state === "running") return <Loader2 className="size-5 shrink-0 animate-spin text-primary" />;
  if (state === "done") return <CheckCircle2 className="size-5 shrink-0 text-success" />;
  if (state === "skipped") return <MinusCircle className="size-5 shrink-0 text-muted-foreground" />;
  if (state === "error") return <AlertTriangle className="size-5 shrink-0 text-destructive" />;
  return <Circle className="size-5 shrink-0 text-muted-foreground/50" />;
}
