import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  getWarmupOverview, enableWarmup, pauseWarmup, resumeWarmup,
  disableWarmup, listWarmupProviders,
} from "@/lib/warmup.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Flame, Pause, Play, Settings2, ChevronRight, AlertTriangle, Inbox as InboxIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inboxes")({
  component: InboxesPage,
});

function ScoreRing({ score }: { score: number | null | undefined }) {
  const v = score ?? 0;
  const color = v >= 80 ? "text-success" : v >= 50 ? "text-warning" : "text-destructive";
  const stroke = v >= 80 ? "stroke-success" : v >= 50 ? "stroke-warning" : "stroke-destructive";
  const r = 18, c = 2 * Math.PI * r;
  return (
    <div className="relative size-12 shrink-0">
      <svg viewBox="0 0 44 44" className="size-12 -rotate-90">
        <circle cx="22" cy="22" r={r} className="stroke-muted" strokeWidth="4" fill="none" />
        <circle cx="22" cy="22" r={r} className={stroke} strokeWidth="4" fill="none"
          strokeDasharray={c} strokeDashoffset={c - (c * v) / 100} strokeLinecap="round" />
      </svg>
      <div className={`absolute inset-0 grid place-items-center text-xs font-bold ${color}`}>{v}</div>
    </div>
  );
}

function StatusBadge({ status }: { status?: string | null }) {
  const map: Record<string, { label: string; cls: string }> = {
    warming: { label: "Warming", cls: "bg-success/15 text-success border-success/30" },
    paused: { label: "Paused", cls: "bg-warning/15 text-warning border-warning/30" },
    inactive: { label: "Off", cls: "bg-muted text-muted-foreground border-border" },
    graduated: { label: "Graduated", cls: "bg-primary/15 text-primary border-primary/30" },
    error: { label: "Error", cls: "bg-destructive/15 text-destructive border-destructive/30" },
  };
  const s = map[status ?? "inactive"] ?? map.inactive;
  return <Badge variant="outline" className={s.cls}>{s.label}</Badge>;
}

function EnableWarmupDialog({ inboxId, email }: { inboxId: string; email: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<"mailreach" | "warmup_inbox" | "smartlead">("mailreach");
  const listProviders = useServerFn(listWarmupProviders);
  const enableFn = useServerFn(enableWarmup);

  const { data: providers } = useQuery({
    queryKey: ["warmup-providers"], queryFn: () => listProviders(), enabled: open,
  });

  const mutation = useMutation({
    mutationFn: () => enableFn({ data: { inboxId, provider, dailyTarget: 40 } }),
    onSuccess: (res) => {
      toast.success(res.mock ? "Warmup enabled (preview mode — configure provider API key for real warmup)" : "Warmup enabled");
      qc.invalidateQueries({ queryKey: ["warmup-overview"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><Flame className="size-3.5" /> Enable warmup</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enable warmup for {email}</DialogTitle>
          <DialogDescription>
            Warmup builds inbox reputation by sending and replying to safe emails daily — improving deliverability.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium">Provider</label>
            <Select value={provider} onValueChange={(v) => setProvider(v as any)}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(providers ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.displayName} {!p.configured && <span className="ml-2 text-xs text-muted-foreground">(preview)</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {providers && !providers.find((p) => p.id === provider)?.configured && (
            <div className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
              <AlertTriangle className="size-4 shrink-0" />
              <span>This provider's API key is not configured. Warmup will run in preview mode with mock data until you add the key.</span>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="size-4 animate-spin" />} Enable
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InboxesPage() {
  const qc = useQueryClient();
  const overviewFn = useServerFn(getWarmupOverview);
  const pauseFn = useServerFn(pauseWarmup);
  const resumeFn = useServerFn(resumeWarmup);
  const disableFn = useServerFn(disableWarmup);

  const { data, isLoading } = useQuery({
    queryKey: ["warmup-overview"], queryFn: () => overviewFn(),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["warmup-overview"] });
  const pauseM = useMutation({ mutationFn: (id: string) => pauseFn({ data: { inboxId: id } }), onSuccess: () => { toast.success("Paused"); invalidate(); } });
  const resumeM = useMutation({ mutationFn: (id: string) => resumeFn({ data: { inboxId: id } }), onSuccess: () => { toast.success("Resumed"); invalidate(); } });
  const disableM = useMutation({ mutationFn: (id: string) => disableFn({ data: { inboxId: id } }), onSuccess: () => { toast.success("Warmup disabled"); invalidate(); } });

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Inboxes</h1>
          <p className="mt-1 text-muted-foreground">Connect sending accounts and warm them up for top deliverability.</p>
        </div>
      </div>

      {/* Stats */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Connected inboxes</div>
          <div className="mt-1 text-3xl font-bold">{isLoading ? "—" : data?.total ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Currently warming</div>
          <div className="mt-1 text-3xl font-bold text-success">{isLoading ? "—" : data?.totalWarming ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Avg reputation score</div>
          <div className="mt-1 text-3xl font-bold">{isLoading ? "—" : `${data?.avgScore ?? 0}/100`}</div>
        </Card>
      </div>

      {/* Inbox list */}
      <div className="mt-6 space-y-3">
        {isLoading && (
          <div className="grid place-items-center p-12"><Loader2 className="size-5 animate-spin text-primary" /></div>
        )}

        {!isLoading && (data?.inboxes?.length ?? 0) === 0 && (
          <Card className="p-12 text-center">
            <InboxIcon className="mx-auto size-10 text-muted-foreground" />
            <h3 className="mt-3 font-semibold">No inboxes connected yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Gmail and Outlook OAuth connection is coming soon. Once connected, you can enable warmup here.
            </p>
          </Card>
        )}

        {(data?.inboxes ?? []).map((ibx: any) => (
          <Card key={ibx.id} className="p-4">
            <div className="flex flex-wrap items-center gap-4">
              <ScoreRing score={ibx.warmup_reputation_score} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="font-semibold truncate">{ibx.display_name || ibx.email}</div>
                  <StatusBadge status={ibx.warmup_status} />
                  <Badge variant="outline" className="capitalize">{ibx.provider}</Badge>
                </div>
                <div className="mt-0.5 truncate text-sm text-muted-foreground">{ibx.email}</div>
                {ibx.warmup_status === "warming" && (
                  <div className="mt-2 text-xs text-muted-foreground">
                    Today: <span className="font-semibold text-foreground">{ibx.warmup_current_volume}</span> / {ibx.warmup_daily_target} warmup emails
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ibx.warmup_status === "inactive" && (
                  <EnableWarmupDialog inboxId={ibx.id} email={ibx.email} />
                )}
                {ibx.warmup_status === "warming" && (
                  <Button size="sm" variant="outline" onClick={() => pauseM.mutate(ibx.id)}>
                    <Pause className="size-3.5" /> Pause
                  </Button>
                )}
                {ibx.warmup_status === "paused" && (
                  <Button size="sm" variant="outline" onClick={() => resumeM.mutate(ibx.id)}>
                    <Play className="size-3.5" /> Resume
                  </Button>
                )}
                {ibx.warmup_status !== "inactive" && (
                  <>
                    <Button asChild size="sm" variant="ghost">
                      <Link to="/inboxes/$id/warmup" params={{ id: ibx.id }}>
                        <Settings2 className="size-3.5" /> Details <ChevronRight className="size-3.5" />
                      </Link>
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => disableM.mutate(ibx.id)}>
                      Disable
                    </Button>
                  </>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
