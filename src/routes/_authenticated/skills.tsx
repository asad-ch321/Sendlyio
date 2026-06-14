import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Sparkles, Puzzle, Wand2 } from "lucide-react";

type Skill = {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  category: string | null;
  type: "ai_prompt" | "feature";
  default_enabled: boolean;
  sort_order: number;
};

export const Route = createFileRoute("/_authenticated/skills")({
  component: SkillsPage,
});

// Skills/user_skills aren't in the generated Database types yet — query untyped.
const db = supabase as any;

function SkillsPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [{ data: sk, error }, { data: us }] = await Promise.all([
      db.from("skills").select("*").eq("is_published", true).order("sort_order", { ascending: true }),
      db.from("user_skills").select("skill_id, enabled"),
    ]);
    if (error) toast.error(error.message);
    const list = (sk ?? []) as Skill[];
    const overrides = new Map<string, boolean>((us ?? []).map((u: any) => [u.skill_id, u.enabled]));
    const eff: Record<string, boolean> = {};
    for (const s of list) eff[s.id] = overrides.has(s.id) ? !!overrides.get(s.id) : s.default_enabled;
    setSkills(list);
    setEnabled(eff);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const toggle = async (skill: Skill, next: boolean) => {
    setSavingId(skill.id);
    setEnabled((prev) => ({ ...prev, [skill.id]: next })); // optimistic
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setSavingId(null); return; }
    const { error } = await db.from("user_skills").upsert(
      { user_id: u.user.id, skill_id: skill.id, enabled: next, updated_at: new Date().toISOString() },
      { onConflict: "user_id,skill_id" },
    );
    setSavingId(null);
    if (error) {
      setEnabled((prev) => ({ ...prev, [skill.id]: !next })); // revert
      return toast.error(error.message);
    }
    toast.success(`${skill.name} ${next ? "enabled" : "disabled"}`);
  };

  const grouped = useMemo(() => {
    const m = new Map<string, Skill[]>();
    for (const s of skills) {
      const k = s.category ?? "Other";
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(s);
    }
    return [...m.entries()];
  }, [skills]);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl gradient-primary">
          <Wand2 className="size-5 text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Skills</h1>
          <p className="mt-1 text-muted-foreground">Turn extra AI abilities and features on or off for your account.</p>
        </div>
      </div>

      <div className="mt-8">
        {loading ? (
          <div className="glass rounded-2xl p-12 text-center"><Loader2 className="mx-auto size-6 animate-spin text-primary" /></div>
        ) : skills.length === 0 ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Puzzle className="mx-auto size-10 text-primary" />
            <h3 className="mt-4 text-lg font-semibold">No skills yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">New skills will appear here as they're added.</p>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(([category, items]) => (
              <div key={category}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{category}</h2>
                <div className="space-y-3">
                  {items.map((s) => (
                    <div key={s.id} className="glass flex items-start gap-4 rounded-2xl p-5">
                      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10">
                        {s.type === "ai_prompt"
                          ? <Sparkles className="size-5 text-primary" />
                          : <Puzzle className="size-5 text-primary" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{s.name}</h3>
                          <Badge variant="secondary" className="text-[10px]">
                            {s.type === "ai_prompt" ? "AI" : "Feature"}
                          </Badge>
                        </div>
                        {s.description && (
                          <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2 pt-1">
                        {savingId === s.id && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                        <Switch
                          checked={!!enabled[s.id]}
                          onCheckedChange={(v) => toggle(s, v)}
                          disabled={savingId === s.id}
                          aria-label={`Toggle ${s.name}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
