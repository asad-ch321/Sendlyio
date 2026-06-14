import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, Wand2 } from "lucide-react";

type SkillType = "ai_prompt" | "feature";
type Skill = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  type: SkillType;
  content: string | null;
  feature_key: string | null;
  default_enabled: boolean;
  is_published: boolean;
  sort_order: number;
};

const db = supabase as any;

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);

export const Route = createFileRoute("/_authenticated/admin/skills")({
  component: AdminSkillsPage,
});

function AdminSkillsPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<SkillType>("ai_prompt");
  const [content, setContent] = useState("");
  const [featureKey, setFeatureKey] = useState("");
  const [category, setCategory] = useState("");
  const [defaultEnabled, setDefaultEnabled] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await db.from("skills").select("*").order("sort_order", { ascending: true });
    if (error) toast.error(error.message);
    setSkills((data ?? []) as Skill[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const reset = () => {
    setName(""); setDescription(""); setType("ai_prompt");
    setContent(""); setFeatureKey(""); setCategory(""); setDefaultEnabled(false);
  };

  const create = async () => {
    if (name.trim().length < 2) return toast.error("Name is required");
    if (description.trim().length < 2) return toast.error("Short description is required");
    const id = slugify(name);
    if (!id) return toast.error("Name must contain letters or numbers");
    setSaving(true);
    const { error } = await db.from("skills").insert({
      id,
      name: name.trim(),
      description: description.trim(),
      category: category.trim() || "General",
      type,
      content: type === "ai_prompt" ? (content.trim() || null) : null,
      feature_key: type === "feature" ? (featureKey.trim() || null) : null,
      default_enabled: defaultEnabled,
      is_published: true,
      sort_order: skills.length + 1,
    });
    setSaving(false);
    if (error) {
      if (String(error.code) === "23505") return toast.error("A skill with this name already exists");
      return toast.error(error.message);
    }
    toast.success("Skill created");
    reset();
    load();
  };

  const remove = async (s: Skill) => {
    if (!confirm(`Delete skill "${s.name}"? This removes it for all users.`)) return;
    const { error } = await db.from("skills").delete().eq("id", s.id);
    if (error) return toast.error(error.message);
    toast.success("Skill deleted");
    setSkills((prev) => prev.filter((x) => x.id !== s.id));
  };

  const togglePublished = async (s: Skill, next: boolean) => {
    const { error } = await db.from("skills").update({ is_published: next }).eq("id", s.id);
    if (error) return toast.error(error.message);
    setSkills((prev) => prev.map((x) => (x.id === s.id ? { ...x, is_published: next } : x)));
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <div className="grid size-9 place-items-center rounded-xl gradient-primary"><Wand2 className="size-5 text-white" /></div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Skills</h1>
          <p className="text-sm text-muted-foreground">Add skills users can toggle on/off in their settings.</p>
        </div>
      </div>

      {/* Create form */}
      <div className="glass rounded-2xl p-6">
        <h2 className="text-lg font-semibold">Add a skill</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sk-name">Name *</Label>
            <Input id="sk-name" placeholder="e.g. LinkedIn Research" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as SkillType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ai_prompt">AI ability (prompt)</SelectItem>
                <SelectItem value="feature">App feature</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="sk-desc">Short description *</Label>
          <Input id="sk-desc" placeholder="One line about what this skill does" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        {type === "ai_prompt" ? (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="sk-content">AI instructions (prompt)</Label>
            <Textarea id="sk-content" rows={4} placeholder="What the AI should do when this skill is on…" value={content} onChange={(e) => setContent(e.target.value)} />
          </div>
        ) : (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="sk-fk">Feature key</Label>
            <Input id="sk-fk" placeholder="e.g. warmup" value={featureKey} onChange={(e) => setFeatureKey(e.target.value)} />
          </div>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sk-cat">Category</Label>
            <Input id="sk-cat" placeholder="e.g. AI personalization" value={category} onChange={(e) => setCategory(e.target.value)} />
          </div>
          <div className="flex items-center gap-3 pt-7">
            <Switch checked={defaultEnabled} onCheckedChange={setDefaultEnabled} id="sk-def" />
            <Label htmlFor="sk-def" className="text-sm font-normal text-muted-foreground">On by default for new users</Label>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={reset} disabled={saving}>Clear</Button>
          <Button onClick={create} disabled={saving} className="gradient-primary text-white">
            {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}Add skill
          </Button>
        </div>
      </div>

      {/* Existing skills */}
      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Existing skills</h2>
        {loading ? (
          <div className="glass rounded-2xl p-10 text-center"><Loader2 className="mx-auto size-5 animate-spin text-primary" /></div>
        ) : skills.length === 0 ? (
          <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">No skills yet — add one above.</div>
        ) : (
          <div className="glass divide-y divide-border/40 overflow-hidden rounded-2xl">
            {skills.map((s) => (
              <div key={s.id} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{s.name}</span>
                    <Badge variant="secondary" className="text-[10px]">{s.type === "ai_prompt" ? "AI" : "Feature"}</Badge>
                    {s.category && <span className="text-xs text-muted-foreground">· {s.category}</span>}
                    {s.default_enabled && <Badge className="text-[10px]">default on</Badge>}
                  </div>
                  {s.description && <p className="mt-0.5 truncate text-xs text-muted-foreground">{s.description}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">{s.is_published ? "Published" : "Hidden"}</span>
                    <Switch checked={s.is_published} onCheckedChange={(v) => togglePublished(s, v)} aria-label="Published" />
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => remove(s)}><Trash2 className="size-4 text-destructive" /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
