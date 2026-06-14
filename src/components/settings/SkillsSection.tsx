import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Sparkles, Puzzle, Upload, Trash2, FileText } from "lucide-react";
import JSZip from "jszip";

type Skill = {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  category: string | null;
  type: "ai_prompt" | "feature";
  default_enabled: boolean;
  sort_order: number;
  owner_user_id: string | null;
};

// skills/user_skills aren't in the generated Database types yet — query untyped.
const db = supabase as any;

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** Parse a SKILL.md (YAML frontmatter `name` + `description`, then body = content). */
function parseSkillMd(text: string): { name: string; description: string; content: string } {
  let name = "";
  let description = "";
  let content = text.trim();
  const fm = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
  if (fm) {
    const yaml = fm[1];
    content = fm[2].trim();
    const nm = yaml.match(/^name:\s*(.+)$/m);
    if (nm) name = nm[1].trim().replace(/^["']|["']$/g, "");
    const dm = yaml.match(/^description:\s*(.+)$/m);
    if (dm) description = dm[1].trim().replace(/^["']|["']$/g, "");
  }
  return { name, description, content };
}

export function SkillsSection() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [{ data: au }, { data: sk, error }, { data: us }] = await Promise.all([
      supabase.auth.getUser(),
      db.from("skills").select("*").order("sort_order", { ascending: true }),
      db.from("user_skills").select("skill_id, enabled"),
    ]);
    if (error) toast.error(error.message);
    setUserId(au.user?.id ?? null);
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

  const removeOwn = async (skill: Skill) => {
    if (!confirm(`Delete your custom skill "${skill.name}"?`)) return;
    const { error } = await db.from("skills").delete().eq("id", skill.id);
    if (error) return toast.error(error.message);
    setSkills((prev) => prev.filter((x) => x.id !== skill.id));
    toast.success("Custom skill deleted");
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Skills</h2>
          <p className="mt-1 text-sm text-muted-foreground">Turn extra AI abilities on or off — or upload your own.</p>
        </div>
        <UploadSkillDialog userId={userId} onUploaded={load} nextSort={skills.length + 1} />
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="py-8 text-center"><Loader2 className="mx-auto size-5 animate-spin text-primary" /></div>
        ) : skills.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <Puzzle className="mx-auto size-8 text-primary" />
            <p className="mt-2 text-sm text-muted-foreground">No skills yet — upload one with the button above.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {grouped.map(([category, items]) => (
              <div key={category}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{category}</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {items.map((s) => {
                    const isOwn = !!s.owner_user_id && s.owner_user_id === userId;
                    return (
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
                            {isOwn && <Badge className="text-[10px]">Custom</Badge>}
                          </div>
                          {s.description && (
                            <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{s.description}</p>
                          )}
                        </div>
                        {isOwn && (
                          <button
                            type="button"
                            onClick={() => removeOwn(s)}
                            className="mt-3 inline-flex items-center gap-1 self-start text-xs text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-3" /> Delete
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function UploadSkillDialog({ userId, onUploaded, nextSort }: { userId: string | null; onUploaded: () => void; nextSort: number }) {
  const [open, setOpen] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parsed, setParsed] = useState<{ name: string; description: string; content: string; fileName: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => { setParsed(null); if (fileRef.current) fileRef.current.value = ""; };

  const onFile = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) return toast.error("Max file size 5MB");
    setParsing(true);
    try {
      const lower = file.name.toLowerCase();
      let md = "";
      if (lower.endsWith(".skill") || lower.endsWith(".zip")) {
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        const entry = Object.values(zip.files).find(
          (f) => !f.dir && f.name.toLowerCase().endsWith("skill.md"),
        );
        if (!entry) { setParsing(false); return toast.error("No SKILL.md found inside the package"); }
        md = await entry.async("string");
      } else {
        md = await file.text();
      }
      const p = parseSkillMd(md);
      const name = p.name || file.name.replace(/\.(skill|zip|md|markdown|txt)$/i, "");
      if (!name.trim()) { setParsing(false); return toast.error("Couldn't read a skill name from the file"); }
      setParsed({ name: name.trim(), description: p.description, content: p.content, fileName: file.name });
    } catch (e: any) {
      toast.error(`Couldn't read the file: ${e?.message ?? e}`);
    } finally {
      setParsing(false);
    }
  };

  const upload = async () => {
    if (!userId || !parsed) return;
    const base = slugify(parsed.name) || "skill";
    const id = `${base}-${userId.slice(0, 8)}`;
    setSaving(true);
    const { error } = await db.from("skills").insert({
      id,
      name: parsed.name.slice(0, 120),
      description: (parsed.description || "Custom uploaded skill").slice(0, 400),
      category: "My skills",
      type: "ai_prompt",
      content: parsed.content ? parsed.content.slice(0, 20000) : null,
      default_enabled: true,
      is_published: true,
      sort_order: nextSort,
      owner_user_id: userId,
    });
    setSaving(false);
    if (error) {
      if (String(error.code) === "23505") return toast.error("You already uploaded a skill with this name");
      return toast.error(error.message);
    }
    toast.success("Skill uploaded");
    setOpen(false);
    reset();
    onUploaded();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><Upload className="mr-2 size-4" />Upload skill</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Upload a skill</DialogTitle>
          <DialogDescription>
            Upload a <code className="rounded bg-muted px-1">.skill</code> package or a <code className="rounded bg-muted px-1">SKILL.md</code> file. It becomes a personal skill on your account.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Skill file</Label>
            <Input
              ref={fileRef}
              type="file"
              accept=".skill,.zip,.md,.markdown,.txt"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }}
            />
          </div>
          {parsing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Reading file…
            </div>
          )}
          {parsed && (
            <div className="rounded-lg border bg-card/40 p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FileText className="size-3.5" /> {parsed.fileName}
              </div>
              <div className="mt-2 text-sm font-semibold">{parsed.name}</div>
              {parsed.description && <p className="mt-1 text-xs text-muted-foreground">{parsed.description}</p>}
              <p className="mt-2 text-[11px] text-muted-foreground">
                {parsed.content ? `${parsed.content.length.toLocaleString()} chars of instructions detected.` : "No instructions body found — it'll still be added."}
              </p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={upload} disabled={saving || !parsed} className="gradient-primary text-white">
            {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Upload className="mr-2 size-4" />}Add skill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
