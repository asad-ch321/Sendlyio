import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Sparkles, PencilLine, Loader2, ArrowLeft } from "lucide-react";

type Mode = "pick" | "manual";

export function CampaignModeDialog({
  open, onOpenChange,
}: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("pick");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const reset = () => { setMode("pick"); setName(""); setCreating(false); };

  const startAgent = () => {
    onOpenChange(false);
    reset();
    navigate({ to: "/campaigns/new" });
  };

  const createManual = async () => {
    if (!name.trim()) return;
    setCreating(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setCreating(false); return; }
    const { data, error } = await supabase
      .from("campaigns")
      .insert({ name: name.trim(), user_id: u.user.id, status: "draft" })
      .select("id").single();
    setCreating(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Campaign created");
    onOpenChange(false);
    reset();
    navigate({ to: "/campaigns/$id", params: { id: data.id } });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="sm:max-w-2xl">
        {mode === "pick" ? (
          <>
            <DialogHeader>
              <DialogTitle>How do you want to build this campaign?</DialogTitle>
              <DialogDescription>Pick AI Agent for guided setup, or Manual to configure everything yourself.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <button
                onClick={startAgent}
                className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 text-left transition hover:border-primary hover:shadow-elegant"
              >
                <div className="absolute inset-0 opacity-0 transition group-hover:opacity-100 gradient-primary" style={{ filter: "blur(40px)", transform: "scale(0.8)" }} />
                <div className="relative">
                  <div className="grid size-10 place-items-center rounded-xl gradient-primary text-white">
                    <Sparkles className="size-5" />
                  </div>
                  <h3 className="mt-3 font-semibold">AI Agent</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Chat with our agent. Answer a few questions and it builds the full sequence + ICP for you.
                  </p>
                  <div className="mt-3 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    Recommended
                  </div>
                </div>
              </button>

              <button
                onClick={() => setMode("manual")}
                className="rounded-2xl border border-border bg-card p-5 text-left transition hover:border-foreground/30"
              >
                <div className="grid size-10 place-items-center rounded-xl bg-muted">
                  <PencilLine className="size-5" />
                </div>
                <h3 className="mt-3 font-semibold">Manual</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Just give it a name. You'll write the subject lines, bodies, and schedule yourself.
                </p>
              </button>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <button
                onClick={() => setMode("pick")}
                className="mb-1 inline-flex w-fit items-center text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="mr-1 size-3" /> Back
              </button>
              <DialogTitle>Name your campaign</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="name">Campaign name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)}
                placeholder="Q2 Outbound — SaaS founders" autoFocus
                onKeyDown={(e) => { if (e.key === "Enter") createManual(); }} />
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={createManual} disabled={creating || !name.trim()} className="gradient-primary text-white">
                {creating && <Loader2 className="mr-2 size-4 animate-spin" />} Create
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
