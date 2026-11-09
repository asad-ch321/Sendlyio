import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { verifyCampaignLeads } from "@/lib/verify.functions";
import { enrichCampaignLeads } from "@/lib/enrich.functions";
import { getReviewLeads, decideReviewLeads, type ReviewLead } from "@/lib/verdict.functions";
import { generateCampaignEmails, getGenerationProgress } from "@/lib/generate.functions";
import { listCampaignDrafts, bulkSetStatus, type DraftsResponse } from "@/lib/approval.functions";
import { listInboxesForCampaign, updateCampaignInboxes, type ReadyInbox } from "@/lib/inboxReadiness.functions";
import { launchCampaign } from "@/lib/send/scheduler.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Circle, MinusCircle, AlertTriangle, Rocket, Send, Mail, Inbox } from "lucide-react";

/** Set before sending the user to Inboxes, so that page can bring them back here. */
export const RETURN_TO_CAMPAIGN_KEY = "sendlyio:returnToCampaign";

type Props = {
  campaignId: string;
  leadCount: number;
  hasSteps: boolean;
  icp: string | null;
  status: string;
  onLaunched: () => void;
};

type StageKey = "verify" | "enrich" | "generate";
type StageState = "todo" | "running" | "done" | "skipped" | "error";
type Phase = "init" | "idle" | "audience" | "running" | "review" | "launched";

const STAGES: { key: StageKey; label: string; desc: string }[] = [
  { key: "verify", label: "Remove bad emails", desc: "Checks every address so your emails don't bounce" },
  { key: "enrich", label: "Read each lead's website", desc: "So every email mentions something real about them" },
  { key: "generate", label: "Write your emails", desc: "A personal first email for each lead" },
];

const hasAudience = (v: string | null | undefined) => Boolean(v && v.trim().length >= 10);

export function AutopilotPanel({ campaignId, leadCount, hasSteps, icp, status, onLaunched }: Props) {
  const callVerify = useServerFn(verifyCampaignLeads);
  const callEnrich = useServerFn(enrichCampaignLeads);
  const callGenerate = useServerFn(generateCampaignEmails);
  const callGenProgress = useServerFn(getGenerationProgress);
  const callDrafts = useServerFn(listCampaignDrafts);
  const callBulk = useServerFn(bulkSetStatus);
  const callLaunch = useServerFn(launchCampaign);
  const callReviewList = useServerFn(getReviewLeads);
  const callDecide = useServerFn(decideReviewLeads);
  const callInboxes = useServerFn(listInboxesForCampaign);
  const callSetInboxes = useServerFn(updateCampaignInboxes);

  const [phase, setPhase] = useState<Phase>("init");
  const [stages, setStages] = useState<Record<StageKey, StageState>>({
    verify: "todo", enrich: "todo", generate: "todo",
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftsResponse | null>(null);
  const [reviewLeads, setReviewLeads] = useState<ReviewLead[] | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  // Inboxes this campaign will send from. If the campaign has none picked yet,
  // every connected inbox is used and saved to the campaign on Start sending.
  const [senders, setSenders] = useState<ReadyInbox[]>([]);
  const [sendersPicked, setSendersPicked] = useState(false);
  const [removedCount, setRemovedCount] = useState(0);
  const [audience, setAudience] = useState(icp ?? "");
  const [savingAudience, setSavingAudience] = useState(false);
  const [launching, setLaunching] = useState(false);
  // Emails that failed to write on the last attempt (some may have succeeded).
  const [writeIssue, setWriteIssue] = useState<{ failed: number; reason: string | null } | null>(null);
  const [retrying, setRetrying] = useState(false);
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

  const loadSenders = async () => {
    try {
      const r = await callInboxes({ data: { campaignId } });
      const active = r.inboxes.filter((i) => i.status === "active");
      const picked = active.filter((i) => i.selected);
      setSendersPicked(picked.length > 0);
      setSenders(picked.length > 0 ? picked : active);
    } catch { setSenders([]); }
  };

  const loadRemoved = async () => {
    const { count } = await supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .eq("excluded", true);
    setRemovedCount(count ?? 0);
  };

  const loadReady = () => Promise.all([loadDrafts(), loadReview(), loadRemoved()]);

  // Leads whose address could not be checked: include them and write their emails.
  const includeUnchecked = async () => {
    const ids = (reviewLeads ?? []).map((l) => l.id);
    if (ids.length === 0 || reviewBusy) return;
    setReviewBusy(true);
    try {
      await callDecide({ data: { leadIds: ids, decision: "add" } });
      await callGenerate({ data: { campaignId } });
      await loadReady();
      toast.success(`${ids.length} more emails written`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't include those leads");
    } finally {
      setReviewBusy(false);
    }
  };

  // Some emails failed to write: try just those again (leads that already have an email are skipped).
  const retryWriting = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      const g = (await callGenerate({ data: { campaignId } })) as {
        generated: number; failed: number; firstError?: string | null;
      };
      setWriteIssue(g.failed > 0 ? { failed: g.failed, reason: g.firstError ?? null } : null);
      await loadReady();
      if (g.generated > 0) toast.success(`${g.generated} more ${g.generated === 1 ? "email" : "emails"} written`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't write the emails");
    } finally {
      setRetrying(false);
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
      await loadSenders();

      if (leadCount === 0) {
        setPhase("idle");
        return;
      }
      // Already generated? jump straight to the ready card.
      try {
        const gp = (await callGenProgress({ data: { campaignId } })) as { total_drafts: number; leads_pending: number };
        if (gp.total_drafts > 0 && gp.leads_pending === 0) {
          setStages({ verify: "done", enrich: "done", generate: "done" });
          await loadReady();
          setPhase("review");
          return;
        }
      } catch { /* fall through to run */ }
      if (!hasAudience(icp)) {
        setPhase("audience");
        return;
      }
      void runChain();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runChain = async () => {
    setPhase("running");
    setErrorMsg(null);

    // Stage 1 — Verify (best-effort; verification is optional)
    setStage("verify", "running");
    try {
      await callVerify({ data: { campaignId } });
      setStage("verify", "done");
    } catch {
      setStage("verify", "skipped");
    }

    // Stage 2 — Enrich (best-effort; generation still works with basic data)
    setStage("enrich", "running");
    try {
      await callEnrich({ data: { campaignId } });
      setStage("enrich", "done");
    } catch {
      setStage("enrich", "skipped");
    }

    // Stage 3 — Write the first email for each verified (approved) lead.
    setStage("generate", "running");
    try {
      const g = (await callGenerate({ data: { campaignId } })) as {
        generated: number; failed: number; firstError?: string | null;
      };
      // Every email failed: stop here and say why, instead of an empty card.
      if (g.generated === 0 && g.failed > 0) {
        throw new Error(g.firstError || "The emails couldn't be written. Please try again.");
      }
      setWriteIssue(g.failed > 0 ? { failed: g.failed, reason: g.firstError ?? null } : null);
      setStage("generate", "done");
    } catch (e) {
      setStage("generate", "error");
      setErrorMsg(e instanceof Error ? e.message : "Couldn't write the emails");
      return;
    }

    await loadReady();
    setPhase("review");
  };

  // The campaign has no target audience saved: ask once, here, then carry on.
  const saveAudience = async () => {
    const value = audience.trim();
    if (value.length < 10) { toast.error("Add a little more detail about who you're emailing."); return; }
    setSavingAudience(true);
    try {
      const { data: camp, error: readErr } = await supabase
        .from("campaigns").select("agent_brief").eq("id", campaignId).single();
      if (readErr) throw new Error(readErr.message);
      const brief = { ...((camp?.agent_brief as Record<string, unknown> | null) ?? {}), icp: value };
      const { error } = await supabase
        .from("campaigns").update({ agent_brief: brief } as never).eq("id", campaignId);
      if (error) throw new Error(error.message);
      void runChain();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSavingAudience(false);
    }
  };

  const startSending = async () => {
    if (!hasSteps) { toast.error("This campaign has no email steps."); return; }
    if (senders.length === 0) { toast.error("Connect an inbox first."); return; }
    setLaunching(true);
    try {
      if (!sendersPicked) {
        await callSetInboxes({ data: { campaignId, inboxIds: senders.map((s) => s.id) } });
        setSendersPicked(true);
      }
      await callBulk({ data: { campaignId, fromStatus: "draft", toStatus: "approved" } });
      const r = (await callLaunch({ data: { campaignId } })) as { scheduled: number };
      toast.success(`Sending started. ${r.scheduled} emails scheduled`);
      setPhase("launched");
      onLaunched();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't start sending");
    } finally {
      setLaunching(false);
    }
  };

  const rememberCampaign = () => {
    try {
      sessionStorage.setItem(RETURN_TO_CAMPAIGN_KEY, JSON.stringify({ id: campaignId, at: Date.now() }));
    } catch { /* storage unavailable — the user can still come back by hand */ }
  };

  // ── Render ────────────────────────────────────────────────
  if (phase === "init") {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Getting your emails ready…
        </div>
      </section>
    );
  }

  if (phase === "launched") {
    return (
      <section className="glass rounded-2xl p-6 text-center space-y-2">
        <Rocket className="mx-auto size-8 text-primary" />
        <h2 className="text-lg font-semibold">Your campaign is sending</h2>
        <p className="text-sm text-muted-foreground">
          Emails go out automatically during your sending hours. The numbers above update as they send,
          and you can see more in <Link to="/analytics" className="text-primary underline">Analytics</Link>.
        </p>
      </section>
    );
  }

  if (phase === "idle") {
    return (
      <section className="glass rounded-2xl p-6 space-y-3 text-center">
        <Mail className="mx-auto size-8 text-primary" />
        <h2 className="text-lg font-semibold">Add your leads to begin</h2>
        <p className="text-sm text-muted-foreground">
          Add a list in <span className="font-medium text-foreground">Recipients</span> above. We then check the addresses and
          write a personal email for each lead. Nothing is sent until you press Start sending.
        </p>
      </section>
    );
  }

  if (phase === "audience") {
    return (
      <section className="glass rounded-2xl p-6 space-y-3">
        <h2 className="text-lg font-semibold">Who are you emailing?</h2>
        <p className="text-sm text-muted-foreground">
          One or two sentences is enough. We use this to write your emails.
        </p>
        <Textarea
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          rows={3}
          placeholder="Owners of plumbing companies in Texas with 5 to 20 staff who want more booked jobs"
        />
        <Button onClick={saveAudience} disabled={savingAudience} className="gradient-primary text-white">
          {savingAudience ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          Save and continue
        </Button>
      </section>
    );
  }

  if (phase === "running") {
    return (
      <section className="glass rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold">Getting your emails ready</h2>
          <p className="text-sm text-muted-foreground">
            This runs by itself. Nothing is sent until you press Start sending.
          </p>
        </div>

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
                <span className="text-xs font-medium text-muted-foreground">
                  {s === "running" ? "working…" : s === "done" ? "done" : s === "skipped" ? "skipped" : s === "error" ? "stopped" : ""}
                </span>
              </div>
            );
          })}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="flex-1">
              <div className="font-medium text-destructive">Something stopped</div>
              <p className="mt-0.5 text-muted-foreground">{errorMsg}</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => void runChain()}>Try again</Button>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ── Ready card ────────────────────────────────────────────
  const emailCount = (drafts?.stats.draft ?? 0) + (drafts?.stats.approved ?? 0);
  const readyLeads = drafts?.leads.filter((l) => l.drafts.length > 0).length ?? 0;
  const sampleLead = drafts?.leads.find((l) => l.drafts.length > 0);
  const sample = sampleLead?.drafts[0];
  const unchecked = reviewLeads?.length ?? 0;
  const summary = [
    `${leadCount} ${leadCount === 1 ? "lead" : "leads"} added`,
    `${readyLeads} ${readyLeads === 1 ? "email" : "emails"} ready`,
    removedCount > 0 ? `${removedCount} bad addresses removed` : null,
  ].filter(Boolean).join(" · ");

  return (
    <section className="glass rounded-2xl p-6 space-y-4">
      {emailCount > 0 ? (
        <>
          <div>
            <h2 className="text-lg font-semibold">Your emails are ready</h2>
            <p className="text-sm text-muted-foreground">{summary}</p>
          </div>

          {sample && (
            <div className="rounded-lg border bg-background/60 p-4">
              <div className="mb-1 text-xs text-muted-foreground">
                Example email to {sampleLead?.lead.first_name ?? sampleLead?.lead.email}
              </div>
              <div className="text-sm font-semibold">{sample.subject}</div>
              <div className="mt-1 line-clamp-6 whitespace-pre-wrap text-sm text-muted-foreground">{sample.body}</div>
            </div>
          )}

          {senders.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={startSending} disabled={launching} className="gradient-primary text-white">
                {launching ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
                Start sending
              </Button>
              <span className="text-xs text-muted-foreground">
                Sending from {senders[0].email}{senders.length > 1 ? ` and ${senders.length - 1} more` : ""}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild className="gradient-primary text-white">
                <Link to="/inboxes" onClick={rememberCampaign}>
                  <Inbox className="mr-2 size-4" />
                  Connect inbox
                </Link>
              </Button>
              <span className="text-xs text-muted-foreground">
                Connect the email you'll send from. We bring you back here when it's done.
              </span>
            </div>
          )}
        </>
      ) : (
        <div>
          <h2 className="text-lg font-semibold">No emails could be written</h2>
          <p className="text-sm text-muted-foreground">
            {unchecked > 0
              ? "We couldn't check these addresses, so nothing was written yet."
              : "None of these leads has a working email address. Add more leads in Recipients above."}
          </p>
        </div>
      )}

      {writeIssue && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm">
          <span className="min-w-0 flex-1 text-muted-foreground">
            {writeIssue.failed} {writeIssue.failed === 1 ? "email" : "emails"} couldn't be written.
            {writeIssue.reason ? ` Reason: ${writeIssue.reason}` : ""}
          </span>
          <Button size="sm" variant="outline" disabled={retrying} onClick={retryWriting}>
            {retrying ? <Loader2 className="mr-1 size-4 animate-spin" /> : null}
            Try again
          </Button>
        </div>
      )}

      {unchecked > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm">
          <span className="text-muted-foreground">
            {unchecked} {unchecked === 1 ? "address" : "addresses"} couldn't be checked and {unchecked === 1 ? "is" : "are"} left out.
          </span>
          <Button size="sm" variant="outline" disabled={reviewBusy} onClick={includeUnchecked}>
            {reviewBusy ? <Loader2 className="mr-1 size-4 animate-spin" /> : null}
            Include them
          </Button>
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
