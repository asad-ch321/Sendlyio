import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getReviewLeads, decideReviewLeads, type ReviewLead } from "@/lib/verdict.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Loader2, UserCheck, Check, X, AlertTriangle } from "lucide-react";

type Props = { campaignId: string; onChange?: () => void };

function scoreCls(s: number | null) {
  const n = s ?? 0;
  if (n >= 60) return "text-warning";
  if (n >= 40) return "text-warning";
  return "text-destructive";
}

function verifPill(status: string | null) {
  const s = (status ?? "").toLowerCase();
  if (!s || s === "unknown") return null;
  const warn = s === "risky" || s === "invalid" || s === "disposable" || s === "catch_all" || s === "catchall" || s === "accept_all";
  const label = s === "catch_all" || s === "catchall" || s === "accept_all" ? "risky" : s;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${warn ? "border-warning/40 bg-warning/10 text-warning" : "border-border bg-muted text-muted-foreground"}`}>
      {warn && <AlertTriangle className="size-3" />}{label}
    </span>
  );
}

export function ReviewLeadsPanel({ campaignId, onChange }: Props) {
  const callList = useServerFn(getReviewLeads);
  const callDecide = useServerFn(decideReviewLeads);
  const [leads, setLeads] = useState<ReviewLead[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = (await callList({ data: { campaignId } })) as ReviewLead[];
      setLeads(r);
    } catch {
      setLeads([]);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [campaignId]);

  const decide = async (leadIds: string[], decision: "add" | "skip") => {
    if (leadIds.length === 0) return;
    setBusy(true);
    try {
      await callDecide({ data: { leadIds, decision } });
      toast.success(decision === "add" ? `Added ${leadIds.length} to the campaign` : `Skipped ${leadIds.length} to Excluded Contacts`);
      await load();
      onChange?.();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    } finally {
      setBusy(false);
    }
  };

  // Hide entirely when there's nothing to review.
  if (leads === null) return null;
  if (leads.length === 0) return null;

  const allIds = leads.map((l) => l.id);

  return (
    <section className="glass rounded-2xl border border-warning/30 p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <UserCheck className="size-5 text-warning" /> Leads to review ({leads.length})
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These didn't auto-qualify (score under 80 — risky email or an uncertain fit). Add the ones you want, skip the rest to Excluded Contacts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => decide(allIds, "skip")} disabled={busy}>
            <X className="mr-1.5 size-4" /> Skip all
          </Button>
          <Button size="sm" className="gradient-primary text-white" onClick={() => decide(allIds, "add")} disabled={busy}>
            {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Check className="mr-1.5 size-4" />} Add all
          </Button>
        </div>
      </div>

      <div className="divide-y divide-border/40 overflow-hidden rounded-xl border">
        {leads.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center gap-3 p-3">
            <div className={`w-10 shrink-0 text-center text-sm font-bold ${scoreCls(l.quality_score)}`}>
              {l.quality_score ?? "—"}
            </div>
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
              <Button size="sm" variant="ghost" onClick={() => decide([l.id], "skip")} disabled={busy}>Skip</Button>
              <Button size="sm" variant="outline" onClick={() => decide([l.id], "add")} disabled={busy}>Add</Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
