import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { ChevronUp, Loader2, Sparkles, Rocket, Plug, Lightbulb, Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/roadmap")({
  component: RoadmapPage,
});

type Item = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  status: "planned" | "in_progress" | "shipped";
  target_quarter: string | null;
  vote_count: number;
};

const STATUS_META = {
  planned: { label: "Planned", icon: Sparkles, cls: "bg-muted-foreground/10 text-muted-foreground border-border" },
  in_progress: { label: "In Progress", icon: Rocket, cls: "bg-primary/15 text-primary border-primary/30" },
} as const;

function RoadmapPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("all");

  const load = async () => {
    const [{ data: itemsData, error: itemsErr }, { data: votesData }] = await Promise.all([
      supabase.from("roadmap_items").select("*").order("vote_count", { ascending: false }),
      supabase.from("roadmap_votes").select("roadmap_item_id"),
    ]);
    if (itemsErr) { toast.error(itemsErr.message); return; }
    setItems(((itemsData ?? []) as Item[]).filter((i) => i.status !== "shipped"));
    setMyVotes(new Set((votesData ?? []).map((v: any) => v.roadmap_item_id)));
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const categories = useMemo(() => {
    const set = new Set(items.map((i) => i.category));
    return ["all", ...Array.from(set).sort()];
  }, [items]);

  const visible = useMemo(
    () => (category === "all" ? items : items.filter((i) => i.category === category)),
    [items, category]
  );

  const toggleVote = async (item: Item) => {
    if (!user) return;
    const voted = myVotes.has(item.id);
    setBusy(item.id);
    // optimistic
    const nextVotes = new Set(myVotes);
    if (voted) nextVotes.delete(item.id); else nextVotes.add(item.id);
    setMyVotes(nextVotes);
    setItems((prev) => prev.map((p) => p.id === item.id ? { ...p, vote_count: p.vote_count + (voted ? -1 : 1) } : p));

    const { error } = voted
      ? await supabase.from("roadmap_votes").delete().eq("roadmap_item_id", item.id).eq("user_id", user.id)
      : await supabase.from("roadmap_votes").insert({ roadmap_item_id: item.id, user_id: user.id });

    if (error) {
      toast.error(error.message);
      load();
    }
    setBusy(null);
  };

  // ---- Request submission ----
  const [reqOpen, setReqOpen] = useState(false);
  const [reqType, setReqType] = useState<"integration" | "feature">("feature");
  const [reqTitle, setReqTitle] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const openRequest = (t: "integration" | "feature") => {
    setReqType(t);
    setReqTitle("");
    setReqDesc("");
    setReqOpen(true);
  };

  const submitRequest = async () => {
    if (!user) return;
    const title = reqTitle.trim();
    if (title.length < 3) { toast.error("Title must be at least 3 characters"); return; }
    setSubmitting(true);
    const { error } = await supabase.from("roadmap_requests").insert({
      user_id: user.id,
      type: reqType,
      title,
      description: reqDesc.trim() || null,
    });
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Thanks! Your request was submitted.");
    setReqOpen(false);
  };

  const grouped = (status: Item["status"]) =>
    [...visible.filter((i) => i.status === status)].sort((a, b) => b.vote_count - a.vote_count);

  if (loading) {
    return <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Product Roadmap</h1>
          <p className="text-sm text-muted-foreground mt-1">Vote for the features you want most. Top-voted items get built first.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => openRequest("integration")}>
            <Plug className="size-4 mr-1" /> Request Integration
          </Button>
          <Button size="sm" onClick={() => openRequest("feature")}>
            <Lightbulb className="size-4 mr-1" /> Request Feature
          </Button>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>{c === "all" ? "All categories" : c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Dialog open={reqOpen} onOpenChange={setReqOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {reqType === "integration" ? <Plug className="size-4" /> : <Lightbulb className="size-4" />}
              {reqType === "integration" ? "Request an Integration" : "Request a Feature"}
            </DialogTitle>
            <DialogDescription>
              Tell us what you'd like to see. The team reviews every request — popular ones get prioritized.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Title</Label>
              <Input
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder={reqType === "integration" ? "e.g. HubSpot CRM sync" : "e.g. Bulk lead deduplication"}
                maxLength={200}
              />
            </div>
            <div className="space-y-1">
              <Label>Details (optional)</Label>
              <Textarea
                value={reqDesc}
                onChange={(e) => setReqDesc(e.target.value)}
                placeholder="Describe the use case, what should it do, why it matters…"
                rows={5}
                maxLength={4000}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReqOpen(false)} disabled={submitting}>Cancel</Button>
            <Button onClick={submitRequest} disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin mr-1" /> : <Plus className="size-4 mr-1" />}
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {items.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            <Sparkles className="size-10 mx-auto mb-3 opacity-50" />
            <p className="font-medium">No roadmap items yet</p>
            <p className="text-sm mt-1">Check back soon — new features land regularly.</p>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="planned" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="planned">Planned ({grouped("planned").length})</TabsTrigger>
            <TabsTrigger value="in_progress">In Progress ({grouped("in_progress").length})</TabsTrigger>
          </TabsList>
          {(["planned", "in_progress"] as const).map((s) => (
            <TabsContent key={s} value={s} className="mt-4 space-y-3">
              {grouped(s).length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-8">Nothing here yet.</p>
              ) : (
                grouped(s).map((item) => {
                  const voted = myVotes.has(item.id);
                  const meta = STATUS_META[item.status as "planned" | "in_progress"];
                  const StatusIcon = meta.icon;
                  return (
                    <Card key={item.id} className="transition-all hover:border-primary/40">
                      <CardContent className="flex gap-4 p-4">
                        <button
                          onClick={() => toggleVote(item)}
                          disabled={busy === item.id}
                          className={`flex flex-col items-center justify-center min-w-[60px] rounded-lg border px-3 py-2 transition-all ${
                            voted ? "bg-primary/15 border-primary text-primary" : "bg-card border-border hover:border-primary/40"
                          }`}
                          aria-label={voted ? "Remove vote" : "Upvote"}
                        >
                          <ChevronUp className={`size-5 ${voted ? "" : "text-muted-foreground"}`} />
                          <span className="text-sm font-bold">{item.vote_count}</span>
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <h3 className="font-semibold text-base">{item.title}</h3>
                            <Badge variant="outline" className={meta.cls}>
                              <StatusIcon className="size-3 mr-1" /> {meta.label}
                            </Badge>
                            <Badge variant="outline">{item.category}</Badge>
                            {item.target_quarter && (
                              <Badge variant="outline" className="text-xs">{item.target_quarter}</Badge>
                            )}
                          </div>
                          {item.description && (
                            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{item.description}</p>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
