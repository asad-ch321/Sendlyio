import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Sparkles, Puzzle } from "lucide-react";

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

// skills/user_skills aren't in the generated Database types yet — query untyped.
const db = supabase as any;

export function SkillsSection() {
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
    <div className="glass rounded-2xl p-6">
      <div>
        <h2 className="text-lg font-semibold">Skills</h2>
        <p className="mt-1 text-sm text-muted-foreground">Turn extra AI abilities and features on or off for your account.</p>
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="py-8 text-center"><Loader2 className="mx-auto size-5 animate-spin text-primary" /></div>
        ) : skills.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <Puzzle className="mx-auto size-8 text-primary" />
            <p className="mt-2 text-sm text-muted-foreground">New skills will appear here as they're added.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {grouped.map(([category, items]) => (
              <div key={category}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{category}</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {items.map((s) => (
                    <div key={s.id} className="flex flex-col rounded-xl border bg-card/40 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10">
                          {s.type === "ai_prompt"
                            ? <Sparkles className="size-4 text-primary" />
                            : <Puzzle className="size-4 text-primary" />}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {savingId === s.id && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                          <Switch
                            checked={!!enabled[s.id]}
                            onCheckedChange={(v) => toggle(s, v)}
                            disabled={savingId === s.id}
                            aria-label={`Toggle ${s.name}`}
                          />
                        </div>
                      </div>
                      <div className="mt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold leading-tight">{s.name}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            {s.type === "ai_prompt" ? "AI" : "Feature"}
                          </Badge>
                        </div>
                        {s.description && (
                          <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{s.description}</p>
                        )}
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
