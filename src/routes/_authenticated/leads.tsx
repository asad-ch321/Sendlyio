import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Users, Search, Trash2, Download, ExternalLink, Linkedin } from "lucide-react";
import { AddLeadDialog, ImportCsvDialog, type Campaign } from "@/components/leads/LeadDialogs";

type Lead = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  title: string | null;
  website: string | null;
  linkedin: string | null;
  custom_fields: Record<string, string> | null;
  status: string;
  campaign_id: string | null;
  created_at: string;
  last_bounce_reason: string | null;
};

export const Route = createFileRoute("/_authenticated/leads")({
  component: LeadsPage,
});

function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCampaign, setFilterCampaign] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const load = async () => {
    setLoading(true);
    const [{ data: ld, error }, { data: cp }] = await Promise.all([
      supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(1000),
      supabase.from("campaigns").select("id, name").order("created_at", { ascending: false }),
    ]);
    if (error) toast.error(error.message);
    setLeads((ld as unknown as Lead[]) ?? []);
    setCampaigns((cp as Campaign[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = leads.filter((l) => {
    if (filterCampaign !== "all" && l.campaign_id !== filterCampaign) return false;
    if (filterStatus !== "all" && l.status !== filterStatus) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.email.toLowerCase().includes(q) ||
      (l.first_name ?? "").toLowerCase().includes(q) ||
      (l.last_name ?? "").toLowerCase().includes(q) ||
      (l.company ?? "").toLowerCase().includes(q)
    );
  });

  const deleteLead = async (id: string) => {
    if (!confirm("Delete this lead?")) return;
    const { error } = await supabase.from("leads").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Lead deleted");
    setLeads((prev) => prev.filter((l) => l.id !== id));
  };

  const assignCampaign = async (id: string, value: string) => {
    const campaign_id = value === "none" ? null : value;
    const { error } = await supabase.from("leads").update({ campaign_id }).eq("id", id);
    if (error) return toast.error(error.message);
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, campaign_id } : l)));
    toast.success(campaign_id ? "Added to campaign" : "Removed from campaign");
  };

  const exportCsv = () => {
    if (filtered.length === 0) return toast.error("No leads to export");
    // Collect all custom field keys
    const customKeys = Array.from(
      new Set(filtered.flatMap((l) => Object.keys(l.custom_fields ?? {}))),
    );
    const headers = ["email", "first_name", "last_name", "company", "title", "website", "linkedin", "status", ...customKeys];
    const rows = [
      headers,
      ...filtered.map((l) => [
        l.email, l.first_name ?? "", l.last_name ?? "", l.company ?? "", l.title ?? "",
        l.website ?? "", l.linkedin ?? "", l.status,
        ...customKeys.map((k) => l.custom_fields?.[k] ?? ""),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leads-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Leads</h1>
          <p className="mt-1 text-muted-foreground">Upload and manage your prospect lists.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportCsv}>
            <Download className="mr-2 size-4" />Export
          </Button>
          <ImportCsvDialog campaigns={campaigns} onDone={load} />
          <AddLeadDialog campaigns={campaigns} onDone={load} />
        </div>
      </div>

      <div className="glass mt-6 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="Search by email, name, company..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={filterCampaign} onValueChange={setFilterCampaign}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="All campaigns" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All campaigns</SelectItem>
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="sent">Sent</SelectItem>
              <SelectItem value="replied">Replied</SelectItem>
              <SelectItem value="bounced">Bounced</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground font-mono">
            {filtered.length} / {leads.length}
          </span>
        </div>
      </div>

      <div className="mt-6">
        {loading ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Loader2 className="mx-auto size-6 animate-spin text-primary" />
          </div>
        ) : leads.length === 0 ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Users className="mx-auto size-10 text-primary" />
            <h3 className="mt-4 text-lg font-semibold">No leads yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Import a CSV or add leads manually.</p>
          </div>
        ) : (
          <div className="glass overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border/50 bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Links</th>
                    <th className="px-4 py-3 font-medium">Custom</th>
                    <th className="px-4 py-3 font-medium">Campaign</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((l) => {
                    const customCount = Object.keys(l.custom_fields ?? {}).length;
                    return (
                      <tr key={l.id} className="border-b border-border/30 transition hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium">{l.email}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {[l.first_name, l.last_name].filter(Boolean).join(" ") || "—"}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{l.company ?? "—"}</td>
                        <td className="px-4 py-3 text-muted-foreground">{l.title ?? "—"}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {l.website && (
                              <a href={l.website} target="_blank" rel="noopener noreferrer" title={l.website}
                                className="text-muted-foreground hover:text-primary">
                                <ExternalLink className="size-4" />
                              </a>
                            )}
                            {l.linkedin && (
                              <a href={l.linkedin} target="_blank" rel="noopener noreferrer" title={l.linkedin}
                                className="text-muted-foreground hover:text-primary">
                                <Linkedin className="size-4" />
                              </a>
                            )}
                            {!l.website && !l.linkedin && <span className="text-muted-foreground">—</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground font-mono text-xs">
                          {customCount > 0 ? `${customCount} field${customCount > 1 ? "s" : ""}` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <Select value={l.campaign_id ?? "none"} onValueChange={(v) => assignCampaign(l.id, v)}>
                            <SelectTrigger className="h-8 w-[150px] text-xs">
                              <SelectValue placeholder="No campaign" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No campaign</SelectItem>
                              {campaigns.map((c) => (
                                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              l.status === "sent"
                                ? "default"
                                : l.status === "bounced"
                                  ? "destructive"
                                  : "secondary"
                            }
                            title={l.status === "bounced" && l.last_bounce_reason ? l.last_bounce_reason : undefined}
                          >
                            {l.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button size="icon" variant="ghost" onClick={() => deleteLead(l.id)}>
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
