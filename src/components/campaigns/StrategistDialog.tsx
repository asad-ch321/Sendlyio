import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { agentChat, agentCommitCampaign } from "@/lib/agent.functions";
import {
  Dialog, DialogContent, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Sparkles, Send, Loader2, CheckCircle2, Plus } from "lucide-react";

type Msg = { role: "user" | "assistant"; content: string };

/**
 * Popup version of the AI campaign strategist. The agent asks its questions
 * inside the modal; once it proposes a campaign the user creates it (Autopilot)
 * without leaving the page.
 */
export function StrategistDialog({ trigger }: { trigger?: ReactNode }) {
  const navigate = useNavigate();
  const chat = useServerFn(agentChat);
  const commit = useServerFn(agentCommitCampaign);

  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [proposal, setProposal] = useState<any>(null);
  const [options, setOptions] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const greeting: Msg = {
    role: "assistant",
    content:
      "Hi! I'm your AI campaign strategist ✨ Answer a few quick questions and I'll build your whole campaign.\n\nFirst — what's the website for your product or company?",
  };

  // Seed the greeting when the popup opens fresh.
  useEffect(() => {
    if (open && messages.length === 0) setMessages([greeting]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const reset = () => {
    setSessionId(null);
    setMessages([]);
    setInput("");
    setProposal(null);
    setOptions([]);
  };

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
      if (r.proposal) setProposal(r.proposal);
      setOptions(Array.isArray((r as any).options) ? ((r as any).options as string[]) : []);
      setMessages((m) => [...m, { role: "assistant", content: r.assistantMessage || "..." }]);
    } catch (e: any) {
      toast.error(e?.message ?? "Agent error");
      setMessages((m) => [...m, { role: "assistant", content: "Sorry, kuch error aa gayi. Dobara try karein." }]);
    } finally {
      setSending(false);
    }
  };

  const createCampaign = async () => {
    if (!sessionId) return;
    setCommitting(true);
    try {
      const r = await commit({ data: { sessionId } });
      toast.success("Campaign created — Autopilot starting!");
      setOpen(false);
      navigate({ to: "/campaigns/$id", params: { id: r.campaignId } });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to create campaign");
      setCommitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gradient-primary text-white">
            <Sparkles className="mr-2 size-4" />Create with AI
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] w-full max-w-xl flex-col gap-0 overflow-hidden p-0">
        {/* Header */}
        <div className="flex items-center gap-2 border-b border-border px-5 py-3">
          <div className="grid size-7 place-items-center rounded-lg gradient-primary">
            <Sparkles className="size-3.5 text-white" />
          </div>
          <div className="text-sm font-semibold">AI Campaign Strategist</div>
        </div>

        {/* Chat */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              {m.role === "assistant" && (
                <div className="grid size-7 shrink-0 place-items-center rounded-full gradient-primary">
                  <Sparkles className="size-3.5 text-white" />
                </div>
              )}
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                  m.role === "user" ? "bg-primary text-primary-foreground" : "glass border border-border"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex gap-2">
              <div className="grid size-7 shrink-0 place-items-center rounded-full gradient-primary">
                <Sparkles className="size-3.5 text-white" />
              </div>
              <div className="glass flex items-center gap-1.5 rounded-2xl border border-border px-3.5 py-2.5">
                <span className="size-1.5 animate-pulse rounded-full bg-foreground/60" />
                <span className="size-1.5 animate-pulse rounded-full bg-foreground/60" style={{ animationDelay: "150ms" }} />
                <span className="size-1.5 animate-pulse rounded-full bg-foreground/60" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          )}

          {proposal && (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                <CheckCircle2 className="size-4" /> {proposal.campaign_name}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {(proposal.steps?.length ?? 0)}-step sequence ready. Create it and Autopilot takes over —
                verifying, researching, qualifying and writing your emails automatically.
              </p>
            </div>
          )}
        </div>

        {/* Footer: proposal action or chat input */}
        {proposal ? (
          <div className="border-t border-border p-3">
            <Button onClick={createCampaign} disabled={committing} className="w-full gradient-primary text-white">
              {committing ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4" />}
              Create campaign &amp; start Autopilot
            </Button>
          </div>
        ) : (
          <div className="space-y-2 border-t border-border p-3">
            {options.length > 0 && !sending && (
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
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder={options.length > 0 ? "Tap an option above, or type your own…" : "Type your answer… (Enter to send)"}
                className="max-h-32 min-h-9 resize-none"
                disabled={sending}
              />
              <Button onClick={() => send()} disabled={sending || !input.trim()} size="icon" className="gradient-primary text-white">
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Default "New campaign" trigger used on the campaigns list. */
export function NewCampaignButton() {
  return (
    <StrategistDialog
      trigger={
        <Button className="gradient-primary text-white">
          <Plus className="mr-2 size-4" />New campaign
        </Button>
      }
    />
  );
}
