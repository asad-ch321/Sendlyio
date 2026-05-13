import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import {
  approveDraft, dismissDraft, updateDraft, classifyAndDraftReply, seedSampleReply,
} from "@/lib/agent.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Inbox as InboxIcon, Send, Loader2, X, Sparkles, Check, FlaskConical } from "lucide-react";

type Draft = {
  id: string;
  campaign_id: string | null;
  category: string;
  confidence: number;
  reasoning: string | null;
  inbound_subject: string | null;
  inbound_body: string | null;
  draft_subject: string | null;
  draft_body: string | null;
  status: string;
  created_at: string;
};

const CATEGORY_STYLES: Record<string, { label: string; cls: string }> = {
  interested: { label: "Interested", cls: "bg-success/15 text-success border-success/30" },
  question: { label: "Question", cls: "bg-primary/15 text-primary border-primary/30" },
  not_interested: { label: "Not interested", cls: "bg-muted-foreground/10 text-muted-foreground border-border" },
  ooo: { label: "Out of office", cls: "bg-muted-foreground/10 text-muted-foreground border-border" },
  unsubscribe: { label: "Unsubscribe", cls: "bg-destructive/15 text-destructive border-destructive/30" },
  other: { label: "Other", cls: "bg-muted-foreground/10 text-muted-foreground border-border" },
};

export const Route = createFileRoute("/_authenticated/replies")({
  component: RepliesPage,
});

function RepliesPage() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<Draft | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("reply_drafts")
      .select("*")
      .in("status", ["pending", "edited"])
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setDrafts((data as Draft[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Replies</h1>
          <p className="mt-1 text-muted-foreground">AI-classified inbound replies with suggested drafts. You approve before sending.</p>
        </div>
        <TestReplyDialog onSeeded={load} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[400px_1fr]">
        <div className="space-y-2">
          {loading ? (
            <div className="glass rounded-2xl p-12 text-center">
              <Loader2 className="mx-auto size-6 animate-spin text-primary" />
            </div>
          ) : drafts.length === 0 ? (
            <div className="glass rounded-2xl p-12 text-center">
              <InboxIcon className="mx-auto size-10 text-primary" />
              <h3 className="mt-4 text-lg font-semibold">No pending replies</h3>
              <p className="mt-1 text-sm text-muted-foreground">When leads reply to your campaigns, AI-drafted responses will appear here for your approval.</p>
            </div>
          ) : (
            drafts.map((d) => {
              const cat = CATEGORY_STYLES[d.category] ?? CATEGORY_STYLES.other;
              const isActive = active?.id === d.id;
              return (
                <button
                  key={d.id}
                  onClick={() => setActive(d)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    isActive ? "border-primary bg-primary/5" : "border-border bg-card hover:border-foreground/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${cat.cls}`}>
                      {cat.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(d.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-2 line-clamp-1 text-sm font-semibold">{d.inbound_subject || "(no subject)"}</div>
                  <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{d.inbound_body}</div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          {active ? (
            <DraftDetail key={active.id} draft={active} onChange={(d) => setActive(d)} onDone={() => { setActive(null); load(); }} />
          ) : (
            <div className="glass rounded-2xl p-12 text-center">
              <Sparkles className="mx-auto size-8 text-primary" />
              <h3 className="mt-4 font-semibold">Select a reply</h3>
              <p className="mt-1 text-sm text-muted-foreground">Pick one from the list to review the AI-suggested response.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DraftDetail({
  draft, onChange, onDone,
}: { draft: Draft; onChange: (d: Draft) => void; onDone: () => void }) {
  const [subject, setSubject] = useState(draft.draft_subject ?? "");
  const [body, setBody] = useState(draft.draft_body ?? "");
  const [busy, setBusy] = useState(false);
  const update = useServerFn(updateDraft);
  const approve = useServerFn(approveDraft);
  const dismiss = useServerFn(dismissDraft);
  const cat = CATEGORY_STYLES[draft.category] ?? CATEGORY_STYLES.other;

  useEffect(() => { setSubject(draft.draft_subject ?? ""); setBody(draft.draft_body ?? ""); }, [draft.id]);

  const saveAndApprove = async () => {
    setBusy(true);
    try {
      if (subject !== draft.draft_subject || body !== draft.draft_body) {
        await update({ data: { id: draft.id, draft_subject: subject, draft_body: body } });
      }
      await approve({ data: { id: draft.id } });
      toast.success("Reply marked as sent");
      onDone();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    } finally { setBusy(false); }
  };

  const onDismiss = async () => {
    setBusy(true);
    try {
      await dismiss({ data: { id: draft.id } });
      toast.success("Dismissed");
      onDone();
    } catch (e: any) { toast.error(e?.message ?? "Failed"); }
    finally { setBusy(false); }
  };

  return (
    <div className="glass space-y-5 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${cat.cls}`}>
          {cat.label} · {Math.round(draft.confidence * 100)}%
        </span>
        <Button variant="ghost" size="icon" onClick={onDismiss} disabled={busy}>
          <X className="size-4" />
        </Button>
      </div>

      {draft.reasoning && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs">
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <div><span className="font-medium text-primary">AI:</span> {draft.reasoning}</div>
          </div>
        </div>
      )}

      <div>
        <Label className="text-xs text-muted-foreground">Inbound</Label>
        <div className="mt-1 rounded-lg border border-border bg-background/60 p-3">
          <div className="text-sm font-semibold">{draft.inbound_subject}</div>
          <div className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{draft.inbound_body}</div>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Your reply (editable)</Label>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" />
        <Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono text-sm" />
      </div>

      <div className="flex gap-2">
        <Button onClick={saveAndApprove} disabled={busy || !body.trim()} className="flex-1 gradient-primary text-white">
          {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
          Approve & send
        </Button>
        <Button variant="outline" onClick={onDismiss} disabled={busy}>Dismiss</Button>
      </div>
    </div>
  );
}

// Dev helper: seed a fake inbound reply through the classifier so user can see the flow
function TestReplyDialog({ onSeeded }: { onSeeded: () => void }) {
  const [open, setOpen] = useState(false);
  const [campaignId, setCampaignId] = useState<string>("");
  const [campaigns, setCampaigns] = useState<{ id: string; name: string }[]>([]);
  const [subject, setSubject] = useState("Re: Quick question");
  const [body, setBody] = useState("Hey, sounds interesting — got a deck I can look at? When are you free this week for a quick call?");
  const [busy, setBusy] = useState(false);

  const classify = useServerFn(classifyAndDraftReply);
  const meta = useServerFn(seedSampleReply);

  useEffect(() => {
    if (!open) return;
    supabase.from("campaigns").select("id, name").order("created_at", { ascending: false })
      .then(({ data }) => setCampaigns((data as any) ?? []));
  }, [open]);

  const run = async () => {
    if (!subject.trim() || !body.trim()) return;
    setBusy(true);
    try {
      const m = await meta({ data: { inboundSubject: subject, inboundBody: body, campaignId: campaignId || null } });
      await classify({
        data: {
          inboundSubject: subject,
          inboundBody: body,
          originalSubject: m.originalSubject,
          originalBody: m.originalBody,
          campaignTone: m.tone,
          campaignId: campaignId || null,
        },
      });
      toast.success("AI classified + drafted");
      setOpen(false);
      onSeeded();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><FlaskConical className="mr-2 size-4" />Test with sample reply</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Test reply classifier</DialogTitle>
          <DialogDescription>Paste a sample inbound reply to see how the AI classifies and drafts a response. Useful before live email sending is wired up.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Campaign (optional, for tone context)</Label>
            <Select value={campaignId} onValueChange={setCampaignId}>
              <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
              <SelectContent>
                {campaigns.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Inbound subject</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Inbound body</Label>
            <Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={run} disabled={busy} className="gradient-primary text-white">
            {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}
            Classify & draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
