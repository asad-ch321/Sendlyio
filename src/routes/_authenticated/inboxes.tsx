import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { listInboxes, connectSmtpInbox, deleteInbox, updateInboxLimits, resumeInbox } from "@/lib/inboxes.functions";
import { getWarmupInfo } from "@/lib/inboxes/warmup-limit";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, Plus, Trash2, Inbox as InboxIcon, Mail, Server, Flame, AlertTriangle, Play, ArrowLeft, ExternalLink, Info } from "lucide-react";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/inboxes")({
  component: InboxesPage,
});

type ProviderId = "gmail" | "outlook" | "yahoo" | "zoho" | "custom";

const PRESETS: Record<ProviderId, { smtp_host: string; smtp_port: number; imap_host: string; imap_port: number; smtp_secure: boolean }> = {
  gmail: { smtp_host: "smtp.gmail.com", smtp_port: 465, imap_host: "imap.gmail.com", imap_port: 993, smtp_secure: true },
  outlook: { smtp_host: "smtp.office365.com", smtp_port: 587, imap_host: "outlook.office365.com", imap_port: 993, smtp_secure: false },
  yahoo: { smtp_host: "smtp.mail.yahoo.com", smtp_port: 465, imap_host: "imap.mail.yahoo.com", imap_port: 993, smtp_secure: true },
  zoho: { smtp_host: "smtp.zoho.com", smtp_port: 465, imap_host: "imap.zoho.com", imap_port: 993, smtp_secure: true },
  custom: { smtp_host: "", smtp_port: 587, imap_host: "", imap_port: 993, smtp_secure: false },
};

const PROVIDERS: { id: ProviderId; name: string; emoji: string; subtitle: string }[] = [
  { id: "gmail", name: "Gmail", emoji: "✉️", subtitle: "Google Workspace ya personal Gmail" },
  { id: "outlook", name: "Outlook", emoji: "📧", subtitle: "Outlook.com / Office 365" },
  { id: "yahoo", name: "Yahoo", emoji: "💌", subtitle: "Yahoo Mail" },
  { id: "zoho", name: "Zoho", emoji: "📬", subtitle: "Zoho Mail" },
  { id: "custom", name: "Custom SMTP", emoji: "🛠️", subtitle: "Koi bhi provider — manual settings" },
];

const GUIDES: Record<ProviderId, { title: string; link?: string; linkLabel?: string; steps: string[]; note?: string }> = {
  gmail: {
    title: "Gmail App Password kese banayein",
    link: "https://myaccount.google.com/apppasswords",
    linkLabel: "Open Google App Passwords",
    steps: [
      "Apne Google account mein 2-Step Verification ON karein (myaccount.google.com/security).",
      "Phir App Passwords page kholein (upar link).",
      "App: 'Mail', Device: 'Other' (Sendlyio) likh ke Generate karein.",
      "16-character password copy karein aur neeche SMTP + IMAP password fields mein paste karein.",
    ],
    note: "Workspace admin ne agar app passwords disable kiye hain to admin se enable karwana hoga.",
  },
  outlook: {
    title: "Outlook App Password kese banayein",
    link: "https://account.microsoft.com/security",
    linkLabel: "Open Microsoft Security",
    steps: [
      "Microsoft account security page kholein (upar link).",
      "'Advanced security options' → 'App passwords' par jayein.",
      "'Create a new app password' click karein aur generate ho hone wala password copy karein.",
      "Neeche SMTP + IMAP password fields mein paste karein.",
    ],
    note: "Personal Outlook accounts ke liye 2FA ON hona zaroori hai. Work/school accounts mein IT admin se SMTP AUTH enable karwana parta hai.",
  },
  yahoo: {
    title: "Yahoo App Password kese banayein",
    link: "https://login.yahoo.com/account/security",
    linkLabel: "Open Yahoo Account Security",
    steps: [
      "Yahoo Account Security page kholein (upar link).",
      "2-step verification ON karein agar nahi hai.",
      "'Generate app password' click karein → 'Other app' select karke Sendlyio name dein.",
      "Generated password copy karke SMTP + IMAP password fields mein paste karein.",
    ],
  },
  zoho: {
    title: "Zoho App Password kese banayein",
    link: "https://accounts.zoho.com/home#security/app_passwords",
    linkLabel: "Open Zoho App Passwords",
    steps: [
      "Zoho Account → Security → App Passwords kholein (upar link).",
      "'Generate New Password' click karein, naam 'Sendlyio' likhein.",
      "Generated password ko SMTP + IMAP password fields mein paste karein.",
    ],
    note: "Free Zoho accounts mein SMTP/IMAP access alag se enable karna parta hai — Mail Settings → IMAP Access se ON karein.",
  },
  custom: {
    title: "Custom SMTP / IMAP setup",
    steps: [
      "Apne email provider ki SMTP aur IMAP settings docs check karein.",
      "SMTP host, port (usually 465 SSL ya 587 STARTTLS) aur IMAP host, port (usually 993 SSL) note karein.",
      "Username usually aapka full email address hota hai. Password aapka mailbox password ya app password.",
      "Neeche fields manually bharein aur Connect dabayein.",
    ],
    note: "Agar test fail ho to host/port aur SSL/TLS toggle dobara check karein.",
  },
};

function ConnectDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const connect = useServerFn(connectSmtpInbox);
  const [step, setStep] = useState<"pick" | "setup">("pick");
  const [provider, setProvider] = useState<ProviderId>("gmail");
  const [form, setForm] = useState({
    email: "", display_name: "", smtp_host: "", smtp_port: 587, smtp_user: "",
    smtp_password: "", smtp_secure: false,
    imap_host: "", imap_port: 993, imap_user: "", imap_password: "", imap_secure: true,
    daily_limit: 50,
  });

  const choose = (p: ProviderId) => {
    setProvider(p);
    const v = PRESETS[p];
    setForm((f) => ({ ...f, ...v }));
    setStep("setup");
  };

  // Reset on close
  useEffect(() => {
    if (!open) {
      setStep("pick");
    }
  }, [open]);

  const m = useMutation({
    mutationFn: () => connect({ data: form }),
    onSuccess: () => {
      toast.success("Inbox connected");
      qc.invalidateQueries({ queryKey: ["inboxes"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const ready = form.email && form.smtp_host && form.smtp_user && form.smtp_password;
  const guide = GUIDES[provider];
  const providerMeta = PROVIDERS.find((p) => p.id === provider)!;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gradient-primary text-white"><Plus className="mr-2 size-4" />Connect inbox</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {step === "pick" ? (
          <>
            <DialogHeader>
              <DialogTitle>Apna email provider chunein</DialogTitle>
              <DialogDescription>
                Jis service se aap emails bhejna chahte hain woh select karein. Next step pe setup guide milegi.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => choose(p.id)}
                  className="group flex flex-col items-start gap-2 rounded-lg border p-4 text-left transition hover:border-primary hover:bg-primary/5"
                >
                  <div className="text-2xl">{p.emoji}</div>
                  <div className="font-semibold group-hover:text-primary">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{p.subtitle}</div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setStep("pick")} className="-ml-2 h-8 px-2">
                  <ArrowLeft className="mr-1 size-4" />Back
                </Button>
              </div>
              <DialogTitle className="flex items-center gap-2">
                <span className="text-xl">{providerMeta.emoji}</span> Connect {providerMeta.name}
              </DialogTitle>
              <DialogDescription>
                SMTP se emails bhejenge aur IMAP se replies detect karenge.
              </DialogDescription>
            </DialogHeader>

            <Alert>
              <Info className="size-4" />
              <AlertTitle>{guide.title}</AlertTitle>
              <AlertDescription>
                <ol className="ml-4 mt-2 list-decimal space-y-1 text-sm">
                  {guide.steps.map((s, i) => <li key={i}>{s}</li>)}
                </ol>
                {guide.link && (
                  <a
                    href={guide.link}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    {guide.linkLabel ?? "Open guide"} <ExternalLink className="size-3" />
                  </a>
                )}
                {guide.note && (
                  <p className="mt-2 text-xs text-muted-foreground">Note: {guide.note}</p>
                )}
              </AlertDescription>
            </Alert>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Email address</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value, smtp_user: e.target.value, imap_user: e.target.value })}
                    placeholder="alex@acme.com"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Display name (optional)</Label>
                  <Input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="Alex Chen" />
                </div>
              </div>

              <div className="rounded-lg border p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold"><Server className="size-4 text-primary" />SMTP (sending)</div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Host</Label>
                    <Input value={form.smtp_host} onChange={(e) => setForm({ ...form, smtp_host: e.target.value })} placeholder="smtp.example.com" disabled={provider !== "custom"} />
                  </div>
                  <div className="space-y-1">
                    <Label>Port</Label>
                    <Input type="number" value={form.smtp_port} onChange={(e) => setForm({ ...form, smtp_port: Number(e.target.value) })} disabled={provider !== "custom"} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Username</Label>
                    <Input value={form.smtp_user} onChange={(e) => setForm({ ...form, smtp_user: e.target.value })} placeholder="usually your email" />
                  </div>
                  <div className="space-y-1">
                    <Label>App password</Label>
                    <Input type="password" value={form.smtp_password} onChange={(e) => setForm({ ...form, smtp_password: e.target.value })} placeholder="paste app password" />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={form.smtp_secure} onCheckedChange={(v) => setForm({ ...form, smtp_secure: v })} disabled={provider !== "custom"} />
                  <Label className="text-sm">Use SSL/TLS (port 465)</Label>
                </div>
              </div>

              <div className="rounded-lg border p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold"><Mail className="size-4 text-primary" />IMAP (reply detection — optional)</div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Host</Label>
                    <Input value={form.imap_host} onChange={(e) => setForm({ ...form, imap_host: e.target.value })} placeholder="imap.example.com" disabled={provider !== "custom"} />
                  </div>
                  <div className="space-y-1">
                    <Label>Port</Label>
                    <Input type="number" value={form.imap_port} onChange={(e) => setForm({ ...form, imap_port: Number(e.target.value) })} disabled={provider !== "custom"} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Username</Label>
                    <Input value={form.imap_user} onChange={(e) => setForm({ ...form, imap_user: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Password</Label>
                    <Input type="password" value={form.imap_password} onChange={(e) => setForm({ ...form, imap_password: e.target.value })} placeholder="usually same app password" />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Daily send limit</Label>
                <Input type="number" min={1} max={2000} value={form.daily_limit} onChange={(e) => setForm({ ...form, daily_limit: Number(e.target.value) })} />
                <p className="text-xs text-muted-foreground">Provider ki daily send cap se neeche rakhein (Gmail: 500, Outlook: 300, Yahoo: 500, Zoho: 200).</p>
              </div>
            </div>

            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={() => m.mutate()} disabled={!ready || m.isPending} className="gradient-primary text-white">
                {m.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}Connect
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}


function InboxesPage() {
  const qc = useQueryClient();
  const fetchInboxes = useServerFn(listInboxes);
  const removeFn = useServerFn(deleteInbox);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "gmail") {
      toast.success("Gmail connected successfully");
      window.history.replaceState({}, "", "/inboxes");
    }
    const err = params.get("oauth_error");
    if (err) {
      toast.error(`Gmail connection failed: ${err}`);
      window.history.replaceState({}, "", "/inboxes");
    }
  }, []);

  const { data: inboxes, isLoading } = useQuery({
    queryKey: ["inboxes"], queryFn: () => fetchInboxes(),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ data: { inboxId: id } }),
    onSuccess: () => { toast.success("Inbox removed"); qc.invalidateQueries({ queryKey: ["inboxes"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Inboxes</h1>
          <p className="mt-1 text-muted-foreground">Connect SMTP/IMAP accounts to send and detect replies.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ConnectGoogleButton />
          <ConnectDialog />
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {isLoading && (
          <div className="grid place-items-center p-12"><Loader2 className="size-5 animate-spin text-primary" /></div>
        )}

        {!isLoading && (inboxes?.length ?? 0) === 0 && (
          <Card className="p-12 text-center">
            <InboxIcon className="mx-auto size-10 text-muted-foreground" />
            <h3 className="mt-3 font-semibold">No inboxes connected yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Connect your first SMTP inbox to start sending.</p>
          </Card>
        )}

        {(inboxes ?? []).map((ibx: any) => {
          const warmup = getWarmupInfo(ibx);
          return (
          <Card key={ibx.id} className="p-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
                <Mail className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="truncate font-semibold">{ibx.display_name || ibx.email}</div>
                  <Badge variant="outline" className="capitalize">{ibx.provider}</Badge>
                  {ibx.status === "paused" ? (
                    <Badge variant="outline" className="border-destructive/40 text-destructive text-xs" title={ibx.last_error ?? "Paused"}>
                      <AlertTriangle className="mr-1 size-3" />Paused
                    </Badge>
                  ) : (
                    <Badge variant={ibx.status === "active" ? "default" : "secondary"}>{ibx.status}</Badge>
                  )}
                  {warmup.isOverride ? (
                    <Badge variant="outline" className="text-xs">Ramp off</Badge>
                  ) : warmup.phase !== "matured" ? (
                    <Badge variant="outline" className="border-amber-500/40 text-amber-600 text-xs">
                      Warmup day {warmup.dayNumber}/14
                    </Badge>
                  ) : null}
                  {ibx.provider === "smtp" && !ibx.imap_host && (
                    <Badge variant="outline" className="border-amber-500/40 text-amber-600 text-xs" title="Add IMAP host/user/password in inbox settings to enable reply detection.">
                      Reply detection disabled — add IMAP credentials
                    </Badge>
                  )}
                </div>
                <div className="mt-0.5 truncate text-sm text-muted-foreground">{ibx.email}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Today: <span className="font-semibold text-foreground">{ibx.sent_today}</span> / {warmup.effectiveLimit}
                  {!warmup.isOverride && warmup.effectiveLimit < (ibx.daily_limit ?? 0) && (
                    <span className="ml-1 text-amber-600">(ramped from {ibx.daily_limit})</span>
                  )}
                </div>
                {ibx.status === "paused" && ibx.last_error && (
                  <div className="mt-1 text-xs text-destructive">{ibx.last_error}</div>
                )}
              </div>
              {ibx.status === "paused" && <ResumeButton inboxId={ibx.id} />}
              <RampToggle inbox={ibx} />
              <Button asChild size="sm" variant="outline">
                <Link to="/inboxes/$id/warmup" params={{ id: ibx.id }}>
                  <Flame className="mr-2 size-4 text-primary" />Warmup
                </Link>
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove.mutate(ibx.id)}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          </Card>
        );})}

      </div>
    </div>
  );
}

function ResumeButton({ inboxId }: { inboxId: string }) {
  const qc = useQueryClient();
  const resume = useServerFn(resumeInbox);
  const m = useMutation({
    mutationFn: () => resume({ data: { inboxId } }),
    onSuccess: () => {
      toast.success("Inbox resumed");
      qc.invalidateQueries({ queryKey: ["inboxes"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Button size="sm" variant="outline" onClick={() => m.mutate()} disabled={m.isPending}>
      {m.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Play className="mr-2 size-4" />}
      Resume
    </Button>
  );
}

function RampToggle({ inbox }: { inbox: any }) {
  const qc = useQueryClient();
  const update = useServerFn(updateInboxLimits);
  const m = useMutation({
    mutationFn: (override: boolean) =>
      update({ data: { inboxId: inbox.id, daily_limit_override: override } }),
    onSuccess: () => {
      toast.success(inbox.daily_limit_override ? "Warmup ramp enabled" : "Warmup ramp skipped");
      qc.invalidateQueries({ queryKey: ["inboxes"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="flex items-center gap-2 text-xs">
      <Switch
        checked={!!inbox.daily_limit_override}
        onCheckedChange={(v) => m.mutate(v)}
        disabled={m.isPending}
        aria-label="Skip warmup ramp"
      />
      <span className="text-muted-foreground">Skip ramp</span>
    </div>
  );
}

