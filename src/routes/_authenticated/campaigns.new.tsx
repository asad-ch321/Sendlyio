import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { agentChat, agentCommitCampaign } from "@/lib/agent.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { ArrowLeft, Sparkles, Send, Loader2, CheckCircle2, Clock } from "lucide-react";
import markUrl from "@/assets/sendlyio-mark.png";

export const Route = createFileRoute("/_authenticated/campaigns/new")({
  component: AgentWizard,
});

type Msg = { role: "user" | "assistant"; content: string };

function AgentWizard() {
  const navigate = useNavigate();
  const chat = useServerFn(agentChat);
  const commit = useServerFn(agentCommitCampaign);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "Hey 👋 I'm Sendly, your strategist here at Sendlyio. Give me a few details about your business and I'll build a complete cold-email campaign for you — researched leads, AI-written emails, schedule and all.\n\nTo kick things off — what's your product or company website?",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [proposal, setProposal] = useState<any>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [plan, setPlan] = useState<Record<string, any>>({});
  const [status, setStatus] = useState<"gathering" | "proposed" | "committed">("gathering");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const send = async (textArg?: string) => {
    const text = (textArg ?? input).trim();
    if (!text || sending) return;
    setInput("");
    setOptions([]);
    setMessages((m) => [...m, { role: "user", content: text }]);
    setSending(true);
    try {
      const r = await chat({ data: { sessionId: sessionId ?? null, userMessage: text } });
      setSessionId(r.sessionId);
      setStatus(r.status as any);
      if (r.proposal) setProposal(r.proposal);
      setOptions(Array.isArray((r as any).options) ? ((r as any).options as string[]) : []);
      const incoming = (r as any).plan;
      if (incoming && typeof incoming === "object") {
        setPlan((prev) => {
          const merged = { ...prev };
          for (const [k, v] of Object.entries(incoming)) {
            if (v !== "" && v != null) merged[k] = v;
          }
          return merged;
        });
      }
      setMessages((m) => [...m, { role: "assistant", content: r.assistantMessage || "..." }]);
    } catch (e: any) {
      toast.error(e?.message ?? "Agent error");
      setMessages((m) => [...m, { role: "assistant", content: "Sorry, something went wrong. Please try again." }]);
    } finally {
      setSending(false);
    }
  };

  const createCampaign = async () => {
    if (!sessionId) return;
    setCommitting(true);
    try {
      const r = await commit({ data: { sessionId } });
      toast.success("Campaign created!");
      navigate({ to: "/campaigns/$id", params: { id: r.campaignId } });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to create campaign");
      setCommitting(false);
    }
  };

  return (
    <div className="mx-auto -m-6 grid h-[calc(100vh-3.5rem)] grid-rows-[auto_1fr] md:-m-8 lg:grid-cols-[1fr_420px] lg:grid-rows-1">
      {/* Chat side */}
      <div className="flex flex-col overflow-hidden border-b border-border lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-border bg-card/40 px-4 py-3 backdrop-blur lg:px-6">
          <Link to="/campaigns" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="mr-1 size-4" /> Back
          </Link>
          <div className="flex items-center gap-2">
            <div className="grid size-7 place-items-center overflow-hidden rounded-lg bg-white ring-1 ring-border"><img src={markUrl} alt="Sendlyio" className="size-5 object-contain" /></div>
            <span className="text-sm font-semibold">Sendlyio Strategist</span>
            <Badge variant="secondary" className="ml-1 capitalize">{status}</Badge>
          </div>
        </div>

        <ScrollArea className="flex-1 px-4 py-4 lg:px-8" ref={scrollRef as any}>
          <div className="mx-auto max-w-2xl space-y-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                {m.role === "assistant" && (
                  <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-border">
                    <img src={markUrl} alt="Sendlyio" className="size-5 object-contain" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "glass border border-border"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex gap-3">
                <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-border">
                  <img src={markUrl} alt="Sendlyio" className="size-5 object-contain" />
                </div>
                <div className="glass flex items-center gap-1.5 rounded-2xl border border-border px-4 py-3">
                  <span className="size-1.5 animate-pulse rounded-full bg-foreground/60" style={{ animationDelay: "0ms" }} />
                  <span className="size-1.5 animate-pulse rounded-full bg-foreground/60" style={{ animationDelay: "150ms" }} />
                  <span className="size-1.5 animate-pulse rounded-full bg-foreground/60" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="border-t border-border bg-card/40 p-3 backdrop-blur lg:p-4">
          <div className="mx-auto max-w-2xl space-y-2">
            {options.length > 0 && !sending && !proposal && (
              <div className="flex flex-wrap gap-2">
                {options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => send(opt)}
                    className="rounded-full border border-primary/40 bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary transition hover:bg-primary/10"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <Textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
                }}
                placeholder={options.length > 0 ? "Tap an option above, or type your own…" : "Type your reply… (Enter to send, Shift+Enter for new line)"}
                className="min-h-10 max-h-40 resize-none"
                disabled={sending}
              />
              <Button onClick={() => send()} disabled={sending || !input.trim()} size="icon" className="gradient-primary text-white">
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Preview side */}
      <aside className="flex flex-col overflow-hidden bg-card/30">
        <div className="flex items-center justify-between border-b border-border px-4 py-3 lg:px-5">
          <div>
            <h3 className="text-sm font-semibold">Campaign preview</h3>
            <p className="text-xs text-muted-foreground">
              {proposal ? "Review and create" : "Fills in as you chat"}
            </p>
          </div>
          {proposal ? (
            <CheckCircle2 className="size-5 text-success" />
          ) : (
            <Clock className="size-5 text-muted-foreground" />
          )}
        </div>

        <ScrollArea className="flex-1 px-4 py-4 lg:px-5">
          {!proposal ? (
            Object.keys(plan).filter((k) => plan[k] !== "" && plan[k] != null).length === 0 ? (
              <div className="grid h-full place-items-center py-20 text-center">
                <div>
                  <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted">
                    <Sparkles className="size-5 text-muted-foreground" />
                  </div>
                  <p className="mt-4 max-w-xs text-sm text-muted-foreground">
                    Answer the questions on the left — your campaign plan builds here as you go.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin text-primary" /> Building your plan…
                </div>
                <div className="space-y-2 text-sm">
                  <Field label="Name" value={plan.name} />
                  <Field label="Goal" value={plan.goal} />
                  <Field label="Ideal customer" value={plan.icp} multiline />
                  <Field label="Value prop" value={plan.value_prop} multiline />
                  <Field label="Tone" value={plan.tone} />
                  <Field label="Follow-ups" value={plan.followups != null && plan.followups !== "" ? String(plan.followups) : undefined} />
                </div>
                <p className="text-xs text-muted-foreground">Keep answering — once there's enough, the full sequence appears here.</p>
              </div>
            )
          ) : (
            <div className="space-y-5">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Name</div>
                <div className="mt-1 text-base font-semibold">{proposal.campaign_name}</div>
              </div>

              <div className="space-y-2 text-sm">
                <Field label="Goal" value={proposal.brief?.goal} />
                <Field label="ICP" value={proposal.brief?.icp} multiline />
                <Field label="Value prop" value={proposal.brief?.value_prop} multiline />
                <Field label="Tone" value={proposal.brief?.tone} />
                <Field label="Schedule" value={
                  `${proposal.brief?.schedule_start_hour ?? 9}:00 – ${proposal.brief?.schedule_end_hour ?? 17}:00 (${proposal.brief?.schedule_timezone ?? "UTC"}) · ${proposal.brief?.daily_send_limit ?? 50}/day`
                } />
              </div>

              <div>
                <div className="mb-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                  Sequence ({proposal.steps?.length ?? 0} steps)
                </div>
                <div className="space-y-3">
                  {(proposal.steps ?? []).map((s: any, i: number) => (
                    <div key={i} className="rounded-xl border border-border bg-background/60 p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="grid size-6 place-items-center rounded-full gradient-primary text-[11px] font-bold text-white">
                            {i + 1}
                          </div>
                          <span className="text-xs font-medium">
                            {i === 0 ? "Initial" : `Follow-up ${i}`}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {s.delay_days === 0 ? "Day 0" : `+${s.delay_days}d`}
                        </span>
                      </div>
                      <div className="mt-2 text-xs font-semibold">{s.subject}</div>
                      <div className="mt-1 line-clamp-4 whitespace-pre-wrap text-xs text-muted-foreground">
                        {s.body}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </ScrollArea>

        {proposal && (
          <div className="border-t border-border p-4">
            <Button
              onClick={createCampaign}
              disabled={committing}
              className="w-full gradient-primary text-white"
            >
              {committing ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4" />}
              Create campaign
            </Button>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              You can edit any step after creation.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}

function Field({ label, value, multiline }: { label: string; value?: string; multiline?: boolean }) {
  if (!value) return null;
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-0.5 ${multiline ? "whitespace-pre-wrap text-sm" : "text-sm"}`}>{value}</div>
    </div>
  );
}
