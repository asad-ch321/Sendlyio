import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, Pencil, ShieldAlert, Plug, Lightbulb, Check, X, ArrowUpRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/roadmap")({
  component: AdminRoadmapPage,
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

type ReqRow = {
  id: string;
  user_id: string;
  type: "integration" | "feature";
  title: string;
  description: string | null;
  status: "pending" | "approved" | "rejected" | "duplicate";
  created_at: string;
};

const blank = { title: "", description: "", category: "general", status: "planned" as "planned" | "in_progress" | "shipped", target_quarter: "" };

function AdminRoadmapPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState({ ...blank });
  const [saving, setSaving] = useState(false);
  const [requests, setRequests] = useState<ReqRow[]>([]);
  const [reqFilter, setReqFilter] = useState<"pending" | "all">("pending");

  useEffect(() => {
    if (authLoading || !user) return;
    (async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      const admin = (data ?? []).some((r: any) => r.role === "admin");
      setIsAdmin(admin);
    })();
  }, [user, authLoading]);

  const load = async () => {
    const [{ data, error }, { data: reqs, error: reqErr }] = await Promise.all([
      supabase.from("roadmap_items").select("*").order("vote_count", { ascending: false }),
      supabase.from("roadmap_requests").select("*").order("created_at", { ascending: false }).limit(500),
    ]);
    if (error) { toast.error(error.message); return; }
    if (reqErr) { toast.error(reqErr.message); }
    setItems((data ?? []) as Item[]);
    setRequests((reqs ?? []) as ReqRow[]);
    setLoading(false);
  };

  useEffect(() => { if (isAdmin) load(); }, [isAdmin]);

  const setReqStatus = async (id: string, status: ReqRow["status"]) => {
    const { error } = await supabase.from("roadmap_requests").update({ status }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Marked ${status}`);
    load();
  };

  const promoteRequest = async (r: ReqRow) => {
    const { error } = await supabase.from("roadmap_items").insert({
      title: r.title,
      description: r.description,
      category: r.type === "integration" ? "integrations" : "feature",
      status: "planned",
    });
    if (error) { toast.error(error.message); return; }
    await supabase.from("roadmap_requests").update({ status: "approved" }).eq("id", r.id);
    toast.success("Promoted to roadmap");
    load();
  };

  const delRequest = async (id: string) => {
    if (!confirm("Delete this request?")) return;
    const { error } = await supabase.from("roadmap_requests").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    load();
  };


  const openNew = () => { setEditing(null); setForm({ ...blank }); setOpen(true); };
  const openEdit = (item: Item) => {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description ?? "",
      category: item.category,
      status: item.status,
      target_quarter: item.target_quarter ?? "",
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) { toast.error("Title required"); return; }
    setSaving(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category.trim() || "general",
      status: form.status,
      target_quarter: form.target_quarter.trim() || null,
    };
    const { error } = editing
      ? await supabase.from("roadmap_items").update(payload).eq("id", editing.id)
      : await supabase.from("roadmap_items").insert(payload);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(editing ? "Updated" : "Added");
    setOpen(false);
    load();
  };

  const del = async (id: string) => {
    if (!confirm("Delete this roadmap item? All votes will be lost.")) return;
    const { error } = await supabase.from("roadmap_items").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted");
    load();
  };

  const quickStatus = async (item: Item, status: Item["status"]) => {
    const { error } = await supabase.from("roadmap_items").update({ status }).eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    load();
  };

  if (authLoading || isAdmin === null) {
    return <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  }

  if (!isAdmin) {
    return (
      <Card className="mx-auto max-w-md mt-12">
        <CardContent className="py-10 text-center">
          <ShieldAlert className="size-10 mx-auto mb-3 text-destructive" />
          <h2 className="font-bold text-lg">Admins only</h2>
          <p className="text-sm text-muted-foreground mt-1">You don't have access to this page.</p>
          <Button variant="outline" className="mt-4" onClick={() => router.navigate({ to: "/dashboard" })}>Back to dashboard</Button>
        </CardContent>
      </Card>
    );
  }

  const totalVotes = items.reduce((sum, i) => sum + i.vote_count, 0);
  const pendingReqs = requests.filter((r) => r.status === "pending");
  const visibleReqs = reqFilter === "pending" ? pendingReqs : requests;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Manage Roadmap</h1>
          <p className="text-sm text-muted-foreground mt-1">{items.length} items · {totalVotes} total votes · {pendingReqs.length} pending requests</p>
        </div>
        <Button onClick={openNew}><Plus className="size-4 mr-1" /> New Item</Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base">User Requests</CardTitle>
          <Select value={reqFilter} onValueChange={(v) => setReqFilter(v as "pending" | "all")}>
            <SelectTrigger className="w-[140px] h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">Pending ({pendingReqs.length})</SelectItem>
              <SelectItem value="all">All ({requests.length})</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="pt-0">
          {visibleReqs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No requests {reqFilter === "pending" ? "pending review" : "yet"}.</p>
          ) : (
            <div className="space-y-2">
              {visibleReqs.map((r) => (
                <div key={r.id} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <Badge variant="outline" className={r.type === "integration" ? "bg-blue-500/10 text-blue-600 border-blue-500/30" : "bg-amber-500/10 text-amber-600 border-amber-500/30"}>
                    {r.type === "integration" ? <Plug className="size-3 mr-1" /> : <Lightbulb className="size-3 mr-1" />}
                    {r.type}
                  </Badge>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-medium text-sm">{r.title}</h4>
                      {r.status !== "pending" && (
                        <Badge variant="outline" className="text-[10px]">{r.status}</Badge>
                      )}
                    </div>
                    {r.description && <p className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap line-clamp-3">{r.description}</p>}
                    <p className="text-[10px] text-muted-foreground mt-1">{new Date(r.created_at).toLocaleString()}</p>
                  </div>
                  {r.status === "pending" && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="sm" variant="outline" className="h-8" onClick={() => promoteRequest(r)} title="Add to roadmap">
                        <ArrowUpRight className="size-3.5 mr-1" /> Promote
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setReqStatus(r.id, "rejected")} title="Reject">
                        <X className="size-4 text-destructive" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setReqStatus(r.id, "duplicate")} title="Mark duplicate">
                        <Check className="size-4" />
                      </Button>
                    </div>
                  )}
                  {r.status !== "pending" && (
                    <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => delRequest(r.id)}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>


      {loading ? (
        <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : items.length === 0 ? (
        <Card><CardContent className="py-16 text-center text-muted-foreground">No items yet. Add the first one.</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className="min-w-[60px] text-center">
                  <div className="text-xl font-bold">{item.vote_count}</div>
                  <div className="text-[10px] uppercase text-muted-foreground">votes</div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="font-semibold">{item.title}</h3>
                    <Badge variant="outline">{item.category}</Badge>
                    {item.target_quarter && <Badge variant="outline" className="text-xs">{item.target_quarter}</Badge>}
                  </div>
                  {item.description && <p className="text-sm text-muted-foreground line-clamp-2">{item.description}</p>}
                </div>
                <Select value={item.status} onValueChange={(v) => quickStatus(item, v as Item["status"])}>
                  <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="planned">Planned</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="shipped">Shipped</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="ghost" size="icon" onClick={() => openEdit(item)}><Pencil className="size-4" /></Button>
                <Button variant="ghost" size="icon" onClick={() => del(item.id)}><Trash2 className="size-4 text-destructive" /></Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit roadmap item" : "New roadmap item"}</DialogTitle>
            <DialogDescription>Users will vote on this to influence priority.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Gmail OAuth integration" />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What it does and why it matters." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="email, ai, integrations..." />
              </div>
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Item["status"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="planned">Planned</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="shipped">Shipped</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Target quarter (optional)</Label>
              <Input value={form.target_quarter} onChange={(e) => setForm({ ...form, target_quarter: e.target.value })} placeholder="Q1 2026" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="size-4 mr-1 animate-spin" />}
              {editing ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
