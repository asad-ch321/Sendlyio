import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  listCampaignDrafts,
  updateDraftEmail,
  setEmailStatus,
  bulkSetStatus,
  type DraftsResponse,
  type LeadWithDrafts,
  type DraftEmail,
} from "@/lib/approval.functions";
import { regenerateLeadEmails } from "@/lib/generate.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  Loader2,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Save,
  RotateCcw,
} from "lucide-react";

type Props = { campaignId: string };

const STEP_LABELS = ["Initial", "Follow-up 1", "Follow-up 2"];

export function ApprovalGatePanel({ campaignId }: Props) {
  const callList = useServerFn(listCampaignDrafts);
  const callBulk = useServerFn(bulkSetStatus);
  const [data, setData] = useState<DraftsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [bulkRunning, setBulkRunning] = useState(false);

  const refresh = async () => {
    try {
      const r = await callList({ data: { campaignId } });
      setData(r);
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

  const approveAll = async () => {
    if (!data || data.stats.draft === 0) return;
    setBulkRunning(true);
    try {
      const r = await callBulk({
        data: { campaignId, fromStatus: "draft", toStatus: "approved" },
      });
      toast.success(`Approved ${r.updated} emails`);
      await refresh();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Bulk approve failed");
    } finally {
      setBulkRunning(false);
    }
  };

  if (loading) {
    return (
      <section className="glass rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading drafts…
        </div>
      </section>
    );
  }

  if (!data || data.leads.length === 0) {
    return (
      <section className="glass rounded-2xl p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck className="size-5 text-primary" /> Approval gate
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Generate emails first — then review & approve each one here before sending.
        </p>
      </section>
    );
  }

  return (
    <section className="glass rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck className="size-5 text-primary" /> Approval gate
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Review each AI draft. Only approved emails will be sent.
          </p>
        </div>
        <Button
          onClick={approveAll}
          disabled={bulkRunning || data.stats.draft === 0}
          className="gradient-primary text-white"
        >
          {bulkRunning ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <CheckCircle2 className="mr-2 size-4" />
          )}
          Approve all pending ({data.stats.draft})
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <StatChip label="Total" value={data.stats.total} tone="text-muted-foreground" />
        <StatChip label="Pending" value={data.stats.draft} tone="text-warning" />
        <StatChip label="Approved" value={data.stats.approved} tone="text-success" />
        <StatChip label="Rejected" value={data.stats.rejected} tone="text-destructive" />
        <StatChip label="Suppressed" value={data.stats.suppressed} tone="text-destructive" />
      </div>

      <div className="space-y-3">
        {data.leads.map((row) => (
          <LeadCard key={row.lead.id} row={row} onChanged={refresh} />
        ))}
      </div>
    </section>
  );
}

function StatChip({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-lg border bg-card/40 px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-lg font-bold ${tone}`}>{value}</div>
    </div>
  );
}

function LeadCard({ row, onChanged }: { row: LeadWithDrafts; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const callRegen = useServerFn(regenerateLeadEmails);

  const name = useMemo(
    () =>
      [row.lead.first_name, row.lead.last_name].filter(Boolean).join(" ") || row.lead.email,
    [row.lead],
  );

  const summary = useMemo(() => {
    const c = { draft: 0, approved: 0, rejected: 0 };
    for (const d of row.drafts) {
      if (d.status === "draft") c.draft++;
      else if (d.status === "approved") c.approved++;
      else if (d.status === "rejected") c.rejected++;
    }
    return c;
  }, [row.drafts]);

  const handleRegenerate = async () => {
    if (!confirm("Regenerate all 3 drafts? Existing draft/rejected emails for this lead will be replaced.")) {
      return;
    }
    setRegenerating(true);
    try {
      await callRegen({ data: { leadId: row.lead.id } });
      toast.success("Fresh drafts generated");
      await onChanged();
      setOpen(true);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Regenerate failed");
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className={`rounded-xl border bg-card/30 ${row.suppressed ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-center gap-3 p-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left"
        >
          {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="truncate text-xs text-muted-foreground">
              {row.lead.title ? `${row.lead.title} · ` : ""}
              {row.lead.company ?? row.lead.email}
            </div>
          </div>
        </button>
        <div className="flex items-center gap-1.5">
          {row.suppressed && (
            <Badge variant="outline" className="border-destructive/40 text-destructive">
              Suppressed
            </Badge>
          )}
          {summary.approved > 0 && (
            <Badge variant="outline" className="border-success/40 text-success">
              {summary.approved} approved
            </Badge>
          )}
          {summary.draft > 0 && (
            <Badge variant="outline" className="border-warning/40 text-warning">
              {summary.draft} pending
            </Badge>
          )}
          {summary.rejected > 0 && (
            <Badge variant="outline" className="border-destructive/40 text-destructive">
              {summary.rejected} rejected
            </Badge>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={handleRegenerate}
          disabled={regenerating || row.suppressed}
        >
          {regenerating ? (
            <Loader2 className="mr-2 size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 size-3.5" />
          )}
          Regenerate
        </Button>
      </div>

      {open && (
        <div className="space-y-3 border-t p-3">
          {row.suppressed && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">
              This lead is on your suppression list (unsubscribed or bounced). They will be skipped at send time even if approved.
            </div>
          )}
          {row.drafts.map((d, i) => (
            <EmailEditor
              key={d.id}
              draft={d}
              label={STEP_LABELS[i] ?? `Email ${i + 1}`}
              onChanged={onChanged}
              suppressed={row.suppressed}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function EmailEditor({
  draft,
  label,
  onChanged,
  suppressed = false,
}: {
  draft: DraftEmail;
  label: string;
  onChanged: () => void;
  suppressed?: boolean;
}) {
  const callUpdate = useServerFn(updateDraftEmail);
  const callStatus = useServerFn(setEmailStatus);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSubject(draft.subject);
    setBody(draft.body);
  }, [draft.id, draft.subject, draft.body]);

  const dirty = subject !== draft.subject || body !== draft.body;
  const isApproved = draft.status === "approved";
  const isRejected = draft.status === "rejected";

  const save = async () => {
    setBusy(true);
    try {
      await callUpdate({ data: { id: draft.id, subject, body } });
      toast.success("Saved");
      await onChanged();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status: "approved" | "rejected" | "draft") => {
    setBusy(true);
    try {
      if (dirty) {
        await callUpdate({ data: { id: draft.id, subject, body } });
      }
      await callStatus({ data: { id: draft.id, status } });
      await onChanged();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = isApproved ? (
    <Badge className="bg-success/15 text-success hover:bg-success/15">Approved</Badge>
  ) : isRejected ? (
    <Badge className="bg-destructive/15 text-destructive hover:bg-destructive/15">
      Rejected
    </Badge>
  ) : (
    <Badge className="bg-warning/15 text-warning hover:bg-warning/15">Pending</Badge>
  );

  return (
    <div className="rounded-lg border bg-background/40 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {label}
          </span>
          {statusBadge}
        </div>
      </div>
      <div className="space-y-2">
        <div className="space-y-1">
          <Label className="text-xs">Subject</Label>
          <Input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={busy || isApproved}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Body</Label>
          <Textarea
            rows={10}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="font-mono text-sm"
            disabled={busy || isApproved}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {dirty && !isApproved && (
          <Button size="sm" variant="outline" onClick={save} disabled={busy}>
            <Save className="mr-2 size-3.5" /> Save edits
          </Button>
        )}
        {!isApproved && (
          <Button
            size="sm"
            onClick={() => setStatus("approved")}
            disabled={busy || suppressed}
            className="bg-success text-success-foreground hover:bg-success/90"
            title={suppressed ? "Lead is suppressed and cannot be approved" : undefined}
          >
            <CheckCircle2 className="mr-2 size-3.5" /> Approve
          </Button>
        )}
        {!isRejected && !isApproved && (
          <Button size="sm" variant="outline" onClick={() => setStatus("rejected")} disabled={busy}>
            <XCircle className="mr-2 size-3.5" /> Reject
          </Button>
        )}
        {(isApproved || isRejected) && (
          <Button size="sm" variant="ghost" onClick={() => setStatus("draft")} disabled={busy}>
            <RotateCcw className="mr-2 size-3.5" /> Restore to draft
          </Button>
        )}
      </div>
    </div>
  );
}
