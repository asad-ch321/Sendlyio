import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useState, useEffect, useMemo, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import {
  getOnboardingState,
  saveOnboardingStep,
  completeOnboarding,
  generateStrategyPreview,
} from "@/lib/onboarding.functions";
import { connectSmtpInbox } from "@/lib/inboxes.functions";
import { startGoogleOAuth } from "@/lib/google-oauth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Loader2, ArrowLeft, ArrowRight, Sparkles, X, Mail, Server, Check } from "lucide-react";

export const Route = createFileRoute("/onboarding")({ component: OnboardingWizard });

const STEPS = ["Business", "Audience", "Tone", "Mailbox", "Preview"] as const;
const TOTAL = STEPS.length;

function OnboardingWizard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();
  const getState = useServerFn(getOnboardingState);

  const stateQ = useQuery({
    queryKey: ["onboarding-state"],
    queryFn: () => getState(),
    enabled: !!user,
  });

  const [step, setStep] = useState(1);

  // Form state
  const [biz, setBiz] = useState({ company_name: "", website: "", description: "", industry: "" });
  const [senderName, setSenderName] = useState("");
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [icp, setIcp] = useState<{ role: string; company_size: string; geography: string; pain_points: string[] }>({
    role: "",
    company_size: "",
    geography: "",
    pain_points: [],
  });
  const [tone, setTone] = useState<{ tone: "formal" | "friendly" | "direct" | "playful"; length: "short" | "medium" | "long"; language: string }>({
    tone: "friendly",
    length: "short",
    language: "English",
  });

  // Hydrate from saved state
  useEffect(() => {
    const s = stateQ.data;
    if (!s) return;
    if (s.onboarded) {
      navigate({ to: "/dashboard" });
      return;
    }
    const savedStep = Math.min(Math.max(s.step + 1, 1), TOTAL);
    setStep(savedStep);
    if (s.business_info?.company_name) setBiz({ ...biz, ...s.business_info });
    if (s.sender_name) setSenderName(s.sender_name);
    if (s.timezone) setTimezone(s.timezone);
    if (s.icp?.role) setIcp({ ...icp, ...s.icp, pain_points: s.icp.pain_points ?? [] });
    if (s.tone_preferences?.tone) setTone({ ...tone, ...s.tone_preferences });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateQ.data]);

  if (authLoading || stateQ.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!user) {
    navigate({ to: "/login" });
    return null;
  }

  const goNext = async () => {
    await qc.invalidateQueries({ queryKey: ["onboarding-state"] });
    router.invalidate();
    setStep((s) => Math.min(s + 1, TOTAL));
  };
  const goBack = () => setStep((s) => Math.max(s - 1, 1));

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="ambient-bg" aria-hidden />
      <div className="relative z-10 mx-auto max-w-2xl px-4 py-10 md:py-16">
        <ProgressHeader step={step} />
        <Card className="glass-strong mt-6 rounded-2xl p-6 md:p-8 border-border/50">
          {step === 1 && (
            <Step1
              biz={biz}
              setBiz={setBiz}
              senderName={senderName}
              setSenderName={setSenderName}
              timezone={timezone}
              setTimezone={setTimezone}
              onNext={goNext}
            />
          )}
          {step === 2 && <Step2 icp={icp} setIcp={setIcp} onNext={goNext} onBack={goBack} />}
          {step === 3 && <Step3 tone={tone} setTone={setTone} onNext={goNext} onBack={goBack} />}
          {step === 4 && (
            <Step4
              inboxCount={stateQ.data?.inbox_count ?? 0}
              onNext={goNext}
              onBack={goBack}
              onConnected={() => qc.invalidateQueries({ queryKey: ["onboarding-state"] })}
            />
          )}
          {step === 5 && <Step5 onBack={goBack} />}
        </Card>
      </div>
    </div>
  );
}

function ProgressHeader({ step }: { step: number }) {
  const pct = ((step - 1) / (TOTAL - 1)) * 100;
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Step {step} of {TOTAL}
        </span>
        <span>{STEPS[step - 1]}</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full gradient-primary transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 hidden gap-2 md:flex">
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={`flex-1 text-[11px] uppercase tracking-wide ${i + 1 <= step ? "text-primary" : "text-muted-foreground/60"}`}
          >
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Step 1 ---------------- */
function Step1({
  biz,
  setBiz,
  senderName,
  setSenderName,
  timezone,
  setTimezone,
  onNext,
}: {
  biz: { company_name: string; website: string; description: string; industry: string };
  setBiz: (b: typeof biz) => void;
  senderName: string;
  setSenderName: (v: string) => void;
  timezone: string;
  setTimezone: (v: string) => void;
  onNext: () => void;
}) {
  const save = useServerFn(saveOnboardingStep);
  const m = useMutation({
    mutationFn: () =>
      save({
        data: {
          step: 1,
          data: biz,
          sender_name: senderName,
          timezone,
        },
      }),
    onSuccess: () => onNext(),
    onError: (e: Error) => toast.error(e.message),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!biz.company_name.trim() || !biz.description.trim() || !senderName.trim()) {
      toast.error("Please fill in the required fields");
      return;
    }
    m.mutate();
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Tell us about your business</h2>
        <p className="mt-1 text-sm text-muted-foreground">We'll use this to personalize your AI-generated emails.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sender">Your name *</Label>
          <Input id="sender" value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Alex Chen" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="company">Company name *</Label>
          <Input id="company" value={biz.company_name} onChange={(e) => setBiz({ ...biz, company_name: e.target.value })} placeholder="Acme Inc" required />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="website">Website</Label>
        <Input id="website" type="url" value={biz.website} onChange={(e) => setBiz({ ...biz, website: e.target.value })} placeholder="https://acme.com" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="desc">What does your company do? *</Label>
        <Textarea
          id="desc"
          rows={3}
          maxLength={500}
          value={biz.description}
          onChange={(e) => setBiz({ ...biz, description: e.target.value })}
          placeholder="We help SaaS founders automate cold outreach with AI..."
          required
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="industry">Industry</Label>
          <Input id="industry" value={biz.industry} onChange={(e) => setBiz({ ...biz, industry: e.target.value })} placeholder="SaaS / Marketing / Fintech" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tz">Timezone</Label>
          <Input id="tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="America/New_York" />
        </div>
      </div>
      <div className="flex justify-end pt-2">
        <Button type="submit" className="gradient-primary text-primary-foreground border-0" disabled={m.isPending}>
          {m.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          Continue <ArrowRight className="ml-2 size-4" />
        </Button>
      </div>
    </form>
  );
}

/* ---------------- Step 2 ---------------- */
function Step2({
  icp,
  setIcp,
  onNext,
  onBack,
}: {
  icp: { role: string; company_size: string; geography: string; pain_points: string[] };
  setIcp: (v: typeof icp) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const [painInput, setPainInput] = useState("");
  const save = useServerFn(saveOnboardingStep);
  const m = useMutation({
    mutationFn: () => save({ data: { step: 2, data: icp } }),
    onSuccess: () => onNext(),
    onError: (e: Error) => toast.error(e.message),
  });

  const addPain = () => {
    const v = painInput.trim();
    if (!v) return;
    if (icp.pain_points.length >= 5) {
      toast.error("Max 5 pain points");
      return;
    }
    if (icp.pain_points.includes(v)) return;
    setIcp({ ...icp, pain_points: [...icp.pain_points, v] });
    setPainInput("");
  };
  const removePain = (p: string) => setIcp({ ...icp, pain_points: icp.pain_points.filter((x) => x !== p) });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!icp.role.trim() || icp.pain_points.length === 0) {
      toast.error("Please fill in role and at least one pain point");
      return;
    }
    m.mutate();
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Who are you targeting?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your ideal customer profile — the more specific, the better.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="role">Job title or role *</Label>
        <Input id="role" value={icp.role} onChange={(e) => setIcp({ ...icp, role: e.target.value })} placeholder="VP of Marketing, Head of Sales..." required />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="size">Company size</Label>
          <Input id="size" value={icp.company_size} onChange={(e) => setIcp({ ...icp, company_size: e.target.value })} placeholder="11-50, 100-500..." />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="geo">Geography</Label>
          <Input id="geo" value={icp.geography} onChange={(e) => setIcp({ ...icp, geography: e.target.value })} placeholder="US, Europe, Global..." />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Top pain points * <span className="text-xs text-muted-foreground">(up to 5)</span></Label>
        <div className="flex gap-2">
          <Input
            value={painInput}
            onChange={(e) => setPainInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addPain();
              }
            }}
            placeholder="e.g. Low reply rates on cold outreach"
          />
          <Button type="button" variant="outline" onClick={addPain} disabled={!painInput.trim()}>
            Add
          </Button>
        </div>
        {icp.pain_points.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {icp.pain_points.map((p) => (
              <Badge key={p} variant="secondary" className="gap-1 pr-1">
                {p}
                <button type="button" onClick={() => removePain(p)} className="ml-1 rounded hover:bg-muted-foreground/10 p-0.5">
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft className="mr-2 size-4" /> Back
        </Button>
        <Button type="submit" className="gradient-primary text-primary-foreground border-0" disabled={m.isPending}>
          {m.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          Continue <ArrowRight className="ml-2 size-4" />
        </Button>
      </div>
    </form>
  );
}

/* ---------------- Step 3 ---------------- */
const TONES = [
  { value: "formal", label: "Formal", desc: "Polished, professional, enterprise-friendly." },
  { value: "friendly", label: "Friendly", desc: "Warm, approachable, conversational." },
  { value: "direct", label: "Direct", desc: "Concise, no fluff, straight to the point." },
  { value: "playful", label: "Playful", desc: "Witty, casual, memorable." },
] as const;

function Step3({
  tone,
  setTone,
  onNext,
  onBack,
}: {
  tone: { tone: "formal" | "friendly" | "direct" | "playful"; length: "short" | "medium" | "long"; language: string };
  setTone: (v: typeof tone) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const save = useServerFn(saveOnboardingStep);
  const m = useMutation({
    mutationFn: () => save({ data: { step: 3, data: tone } }),
    onSuccess: () => onNext(),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        m.mutate();
      }}
      className="space-y-5"
    >
      <div>
        <h2 className="text-xl font-bold">Pick your voice</h2>
        <p className="mt-1 text-sm text-muted-foreground">This shapes how your AI emails sound.</p>
      </div>
      <div>
        <Label className="text-xs uppercase tracking-wide text-muted-foreground">Tone</Label>
        <RadioGroup
          value={tone.tone}
          onValueChange={(v) => setTone({ ...tone, tone: v as typeof tone.tone })}
          className="mt-2 grid gap-2 md:grid-cols-2"
        >
          {TONES.map((t) => (
            <label
              key={t.value}
              htmlFor={`tone-${t.value}`}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                tone.tone === t.value ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
              }`}
            >
              <RadioGroupItem id={`tone-${t.value}`} value={t.value} className="mt-0.5" />
              <div>
                <div className="text-sm font-semibold">{t.label}</div>
                <div className="text-xs text-muted-foreground">{t.desc}</div>
              </div>
            </label>
          ))}
        </RadioGroup>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">Email length</Label>
          <RadioGroup value={tone.length} onValueChange={(v) => setTone({ ...tone, length: v as typeof tone.length })} className="mt-2 flex gap-2">
            {(["short", "medium", "long"] as const).map((l) => (
              <label
                key={l}
                htmlFor={`len-${l}`}
                className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-center text-sm capitalize transition ${
                  tone.length === l ? "border-primary bg-primary/5 font-semibold" : "border-border"
                }`}
              >
                <RadioGroupItem id={`len-${l}`} value={l} className="sr-only" />
                {l}
              </label>
            ))}
          </RadioGroup>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lang" className="text-xs uppercase tracking-wide text-muted-foreground">Language</Label>
          <Input id="lang" value={tone.language} onChange={(e) => setTone({ ...tone, language: e.target.value })} placeholder="English" />
        </div>
      </div>
      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft className="mr-2 size-4" /> Back
        </Button>
        <Button type="submit" className="gradient-primary text-primary-foreground border-0" disabled={m.isPending}>
          {m.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          Continue <ArrowRight className="ml-2 size-4" />
        </Button>
      </div>
    </form>
  );
}

/* ---------------- Step 4 ---------------- */
function Step4({
  inboxCount,
  onNext,
  onBack,
  onConnected,
}: {
  inboxCount: number;
  onNext: () => void;
  onBack: () => void;
  onConnected: () => void;
}) {
  const startOAuth = useServerFn(startGoogleOAuth);
  const connectSmtp = useServerFn(connectSmtpInbox);
  const save = useServerFn(saveOnboardingStep);

  const [oauthLoading, setOauthLoading] = useState(false);
  const [smtp, setSmtp] = useState({
    email: "",
    display_name: "",
    smtp_host: "",
    smtp_port: 587,
    smtp_user: "",
    smtp_password: "",
    smtp_secure: false,
    imap_host: "",
    imap_port: 993,
    imap_user: "",
    imap_password: "",
    imap_secure: true,
    daily_limit: 50,
  });

  const handleGmail = async () => {
    setOauthLoading(true);
    try {
      const res = (await startOAuth()) as { url?: string };
      if (res?.url) window.location.href = res.url;
      else toast.error("Failed to start Google OAuth");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOauthLoading(false);
    }
  };

  const smtpM = useMutation({
    mutationFn: () => connectSmtp({ data: smtp }),
    onSuccess: () => {
      toast.success("Inbox connected");
      onConnected();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const advance = useMutation({
    mutationFn: () => save({ data: { step: 4 } }),
    onSuccess: () => onNext(),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Connect a mailbox</h2>
        <p className="mt-1 text-sm text-muted-foreground">This is the email account Sendlyio will send from.</p>
      </div>

      {inboxCount > 0 ? (
        <div className="rounded-lg border border-success/30 bg-success/10 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Check className="size-4 text-success" /> {inboxCount} mailbox{inboxCount > 1 ? "es" : ""} connected
          </div>
          <p className="mt-1 text-xs text-muted-foreground">You can add more later from the Inboxes page.</p>
        </div>
      ) : (
        <Tabs defaultValue="gmail">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="gmail"><Mail className="mr-2 size-4" /> Gmail</TabsTrigger>
            <TabsTrigger value="smtp"><Server className="mr-2 size-4" /> SMTP</TabsTrigger>
          </TabsList>
          <TabsContent value="gmail" className="space-y-3 pt-4">
            <p className="text-sm text-muted-foreground">One click. We'll get permission to send from your Gmail. Highest deliverability.</p>
            <Button onClick={handleGmail} disabled={oauthLoading} className="w-full gradient-primary text-primary-foreground border-0">
              {oauthLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Mail className="mr-2 size-4" />}
              Connect with Google
            </Button>
            <p className="text-[11px] text-muted-foreground">You'll be sent to Google to authorize, then returned here.</p>
          </TabsContent>
          <TabsContent value="smtp" className="space-y-3 pt-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>From email</Label>
                <Input type="email" value={smtp.email} onChange={(e) => setSmtp({ ...smtp, email: e.target.value })} placeholder="you@domain.com" />
              </div>
              <div className="space-y-1.5">
                <Label>Display name</Label>
                <Input value={smtp.display_name} onChange={(e) => setSmtp({ ...smtp, display_name: e.target.value })} placeholder="Alex from Acme" />
              </div>
              <div className="space-y-1.5">
                <Label>SMTP host</Label>
                <Input value={smtp.smtp_host} onChange={(e) => setSmtp({ ...smtp, smtp_host: e.target.value })} placeholder="smtp.domain.com" />
              </div>
              <div className="space-y-1.5">
                <Label>Port</Label>
                <Input type="number" value={smtp.smtp_port} onChange={(e) => setSmtp({ ...smtp, smtp_port: parseInt(e.target.value || "587") })} />
              </div>
              <div className="space-y-1.5">
                <Label>SMTP username</Label>
                <Input value={smtp.smtp_user} onChange={(e) => setSmtp({ ...smtp, smtp_user: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>SMTP password</Label>
                <Input type="password" value={smtp.smtp_password} onChange={(e) => setSmtp({ ...smtp, smtp_password: e.target.value })} />
              </div>
            </div>
            <Button onClick={() => smtpM.mutate()} disabled={smtpM.isPending || !smtp.email || !smtp.smtp_host || !smtp.smtp_user || !smtp.smtp_password} className="w-full">
              {smtpM.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Connect SMTP
            </Button>
          </TabsContent>
        </Tabs>
      )}

      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft className="mr-2 size-4" /> Back
        </Button>
        <div className="flex gap-2">
          {inboxCount === 0 && (
            <Button type="button" variant="ghost" onClick={() => advance.mutate()} disabled={advance.isPending}>
              Skip for now
            </Button>
          )}
          <Button
            type="button"
            onClick={() => advance.mutate()}
            disabled={advance.isPending}
            className="gradient-primary text-primary-foreground border-0"
          >
            {advance.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Continue <ArrowRight className="ml-2 size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Step 5 ---------------- */
function Step5({ onBack }: { onBack: () => void }) {
  const navigate = useNavigate();
  const generate = useServerFn(generateStrategyPreview);
  const finish = useServerFn(completeOnboarding);

  const previewQ = useQuery({
    queryKey: ["onboarding-preview"],
    queryFn: () => generate(),
    refetchOnWindowFocus: false,
    retry: false,
  });

  const finishM = useMutation({
    mutationFn: () => finish(),
    onSuccess: () => {
      toast.success("Welcome aboard! 🎉");
      navigate({ to: "/dashboard" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sequence = previewQ.data?.sequence ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Sparkles className="size-5 text-primary" /> Your AI-crafted strategy
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Here's a 3-step sequence tailored to your business and audience. You can edit, regenerate, or use it as a starting point for your first campaign.
        </p>
      </div>

      {previewQ.isLoading && (
        <div className="rounded-lg border border-border p-8 text-center">
          <Loader2 className="mx-auto size-6 animate-spin text-primary" />
          <p className="mt-3 text-sm text-muted-foreground">Drafting your sequence...</p>
        </div>
      )}

      {previewQ.isError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm font-semibold text-destructive">Couldn't generate preview</p>
          <p className="mt-1 text-xs text-muted-foreground">{(previewQ.error as Error).message}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => previewQ.refetch()}>
            Try again
          </Button>
        </div>
      )}

      {sequence.length > 0 && (
        <div className="space-y-3">
          {sequence.map((s) => (
            <Card key={s.step} className="border-border/60 p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
                <span>Email {s.step}</span>
                <span>{s.delay_days === 0 ? "Day 0" : `+${s.delay_days} days`}</span>
              </div>
              <div className="mt-2 text-sm font-semibold">{s.subject}</div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">{s.body}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft className="mr-2 size-4" /> Back
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => previewQ.refetch()} disabled={previewQ.isFetching}>
            {previewQ.isFetching ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
            Regenerate
          </Button>
          <Button
            type="button"
            onClick={() => finishM.mutate()}
            disabled={finishM.isPending}
            className="gradient-primary text-primary-foreground border-0"
          >
            {finishM.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Finish setup
          </Button>
        </div>
      </div>
    </div>
  );
}
