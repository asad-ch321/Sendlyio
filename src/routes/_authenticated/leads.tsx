import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Loader2, Users, Search, Trash2, Download, ExternalLink, Linkedin, AlertTriangle, ShieldCheck, Check, MailX } from "lucide-react";
import { AddLeadDialog, ImportCsvDialog, type Campaign } from "@/components/leads/LeadDialogs";
import { verifyLeadsByIds } from "@/lib/verify.functions";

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
  reoon_status: string | null;
  ai_verdict: string | null;
  verdict_reason: string | null;
  quality_score: number | null;
  list_id: string | null;
  approved: boolean;
  excluded: boolean;
  temperature: string | null;
};

const RISKY_STATUSES = ["risky", "role", "catch_all", "catchall", "accept_all"];
const needsApproval = (l: Lead) =>
  !l.approved && !l.excluded && RISKY_STATUSES.includes((l.reoon_status ?? "").toLowerCase());

type LeadList = { id: string; name: string };

function VerifPill({ status }: { status: string | null }) {
  const s = (status ?? "").toLowerCase();
  if (!s || s === "unknown") {
    return (
      <span title="Email not verified yet — click “Verify now”." className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
        Unverified
      </span>
    );
  }
  const map: Record<string, { label: string; cls: string; warn?: boolean; tip: string }> = {
    valid: { label: "Valid", cls: "border-success/40 bg-success/10 text-success", tip: "Email verified as deliverable." },
    risky: { label: "Catch-all", cls: "border-warning/40 bg-warning/10 text-warning", warn: true, tip: "Catch-all domain: it accepts any address, so this one can't be fully confirmed. Most are real; it will be sent unless the campaign skips catch-all." },
    invalid: { label: "Invalid", cls: "border-destructive/40 bg-destructive/10 text-destructive", warn: true, tip: "Invalid email — it will bounce and is blocked from sending." },
    disposable: { label: "Disposable", cls: "border-destructive/40 bg-destructive/10 text-destructive", warn: true, tip: "Disposable / temporary email — blocked from sending." },
    role: { label: "Role", cls: "border-border bg-muted text-muted-foreground", tip: "Role address (e.g. info@, support@) — lower reply odds." },
  };
  const m = map[s];
  if (!m) return null;
  return (
    <span title={m.tip} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${m.cls}`}>
      {m.warn && <AlertTriangle className="size-3" />}{m.label}
    </span>
  );
}

function TempPill({ temperature }: { temperature: string | null }) {
  const s = (temperature ?? "cold").toLowerCase();
  const map: Record<string, { label: string; cls: string; tip: string }> = {
    hot: { label: "🔥 Hot", cls: "border-destructive/40 bg-destructive/10 text-destructive", tip: "Replied with interest — follow up fast." },
    warm: { label: "Warm", cls: "border-warning/40 bg-warning/10 text-warning", tip: "Opened your email — engaged but no reply yet." },
    cold: { label: "Cold", cls: "border-border bg-muted text-muted-foreground", tip: "No engagement yet." },
    lost: { label: "Lost", cls: "border-border bg-muted/60 text-muted-foreground line-through", tip: "Replied not interested." },
  };
  const m = map[s] ?? map.cold;
  return (
    <span title={m.tip} className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${m.cls}`}>
      {m.label}
    </span>
  );
}

// A lead counts as "unverified" if Reoon never ran (null) or returned no signal.
const isUnverified = (l: Lead) => !l.reoon_status || l.reoon_status.toLowerCase() === "unknown";

export const Route = createFileRoute("/_authenticated/leads")({
  component: LeadsPage,
});

function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [lists, setLists] = useState<LeadList[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCampaign, setFilterCampaign] = useState<string>("all");
  const [filterList, setFilterList] = useState<string>("all");
  const [filterVerif, setFilterVerif] = useState<string>("all");
  const [filterTemp, setFilterTemp] = useState<string>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [verifying, setVerifying] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data: ld, error }, { data: cp }, { data: ll }] = await Promise.all([
      supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(1000),
      supabase.from("campaigns").select("id, name").order("created_at", { ascending: false }),
      (supabase as any).from("lead_lists").select("id, name").order("created_at", { ascending: false }),
    ]);
    if (error) toast.error(error.message);
    setLeads((ld as unknown as Lead[]) ?? []);
    setCampaigns((cp as Campaign[]) ?? []);
    setLists((ll as LeadList[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = leads.filter((l) => {
    if (filterCampaign !== "all" && l.campaign_id !== filterCampaign) return false;
    if (filterList !== "all" && l.list_id !== filterList) return false;
    if (filterVerif === "verified" && isUnverified(l)) return false;
    if (filterVerif === "unverified" && !isUnverified(l)) return false;
    if (filterVerif === "needs_approval" && !needsApproval(l)) return false;
    if (filterTemp !== "all" && (l.temperature ?? "cold").toLowerCase() !== filterTemp) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.email.toLowerCase().includes(q) ||
      (l.first_name ?? "").toLowerCase().includes(q) ||
      (l.last_name ?? "").toLowerCase().includes(q) ||
      (l.company ?? "").toLowerCase().includes(q)
    );
  });

  const allFilteredSelected = filtered.length > 0 && filtered.every((l) => selected.has(l.id));
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const toggleAllFiltered = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filtered.forEach((l) => next.delete(l.id));
      else filtered.forEach((l) => next.add(l.id));
      return next;
    });
  const clearSelection = () => setSelected(new Set());

  const deleteLead = async (id: string) => {
    if (!confirm("Delete this lead?")) return;
    const { error } = await supabase.from("leads").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Lead deleted");
    setLeads((prev) => prev.filter((l) => l.id !== id));
    setSelected((prev) => { const n = new Set(prev); n.delete(id); return n; });
  };

  const bulkAssign = async (value: string) => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    const campaign_id = value === "none" ? null : value;
    const { error } = await supabase.from("leads").update({ campaign_id }).in("id", ids);
    if (error) return toast.error(error.message);
    setLeads((prev) => prev.map((l) => (selected.has(l.id) ? { ...l, campaign_id } : l)));
    const cName = campaigns.find((c) => c.id === value)?.name;
    toast.success(campaign_id ? `${ids.length} lead${ids.length === 1 ? "" : "s"} added to ${cName ?? "campaign"}` : `${ids.length} removed from campaign`);
    clearSelection();
  };

  const bulkApprove = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    const { error } = await (supabase as any).from("leads").update({ approved: true }).in("id", ids);
    if (error) return toast.error(error.message);
    setLeads((prev) => prev.map((l) => (selected.has(l.id) ? { ...l, approved: true } : l)));
    toast.success(`Approved ${ids.length} — now clear to send`);
    clearSelection();
  };

  const bulkExclude = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!confirm(`Move ${ids.length} lead${ids.length === 1 ? "" : "s"} to Excluded Contacts?`)) return;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const emails = leads.filter((l) => selected.has(l.id)).map((l) => l.email);
    const db = supabase as any;
    const { data: existing } = await db.from("suppressions").select("email").eq("user_id", u.user.id).in("email", emails);
    const have = new Set((existing ?? []).map((e: any) => (e.email ?? "").toLowerCase()));
    const rows = emails.filter((e) => !have.has(e.toLowerCase())).map((email) => ({
      user_id: u.user!.id, email, reason: "Excluded from Leads", campaign_id: null,
    }));
    if (rows.length) await db.from("suppressions").insert(rows);
    const { error } = await db.from("leads").update({ excluded: true }).in("id", ids);
    if (error) return toast.error(error.message);
    setLeads((prev) => prev.map((l) => (selected.has(l.id) ? { ...l, excluded: true } : l)));
    toast.success(`Moved ${ids.length} to Excluded Contacts`);
    clearSelection();
  };

  const bulkDelete = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!confirm(`Delete ${ids.length} selected lead${ids.length === 1 ? "" : "s"}?`)) return;
    const { error } = await supabase.from("leads").delete().in("id", ids);
    if (error) return toast.error(error.message);
    setLeads((prev) => prev.filter((l) => !selected.has(l.id)));
    toast.success(`Deleted ${ids.length} lead${ids.length === 1 ? "" : "s"}`);
    clearSelection();
  };

  // Verify a set of leads' emails with Reoon, chunked so big lists don't time out.
  const verifyLeadsNow = async (ids: string[]) => {
    if (ids.length === 0 || verifying) return;
    setVerifying(true);
    const toastId = toast.loading(`Verifying ${ids.length} email${ids.length === 1 ? "" : "s"}…`);
    let done = 0, valid = 0, bad = 0, skipped = 0, notConfigured = false;
    const CHUNK = 100;
    try {
      for (let i = 0; i < ids.length; i += CHUNK) {
        const slice = ids.slice(i, i + CHUNK);
        const res: any = await verifyLeadsByIds({ data: { leadIds: slice } });
        if (res?.configured === false) { notConfigured = true; break; }
        const b = res?.breakdown ?? {};
        valid += b.valid ?? 0;
        bad += (b.invalid ?? 0) + (b.disposable ?? 0);
        done += res?.total ?? 0;
        skipped += res?.skipped ?? 0;
        toast.loading(`Verifying… ${Math.min(i + CHUNK, ids.length)}/${ids.length}`, { id: toastId });
        if (skipped > 0) break; // out of credits — stop early
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Verification failed", { id: toastId });
      setVerifying(false);
      await load();
      return;
    }
    if (notConfigured) {
      toast.error("Email verification isn’t set up (no Reoon key).", { id: toastId });
    } else if (skipped > 0) {
      toast.error(`Out of credits — ${skipped} contact${skipped === 1 ? "" : "s"} not processed. Top up in Billing to continue.`, { id: toastId });
    } else {
      toast.success(`Verified ${done} · ${valid} valid${bad ? `, ${bad} bad` : ""}`, { id: toastId });
    }
    setVerifying(false);
    clearSelection();
    await load();
  };

  const assignCampaign = async (id: string, value: string) => {
    const campaign_id = value === "none" ? null : value;
    const { error } = await supabase.from("leads").update({ campaign_id }).eq("id", id);
    if (error) return toast.error(error.message);
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, campaign_id } : l)));
    toast.success(campaign_id ? "Added to campaign" : "Removed from campaign");
  };

  // Assign every lead in the currently-filtered list to a campaign in one go.
  const assignListToCampaign = async (value: string) => {
    if (filterList === "all") return;
    const campaign_id = value === "none" ? null : value;
    const { error } = await (supabase as any).from("leads").update({ campaign_id }).eq("list_id", filterList);
    if (error) return toast.error(error.message);
    setLeads((prev) => prev.map((l) => (l.list_id === filterList ? { ...l, campaign_id } : l)));
    const cName = campaigns.find((c) => c.id === value)?.name;
    toast.success(campaign_id ? `Whole list added to ${cName ?? "campaign"}` : "List removed from campaign");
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

  const unverifiedIds = filtered.filter(isUnverified).map((l) => l.id);
  const needsApprovalCount = leads.filter(needsApproval).length;

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Leads</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your prospects. Import a list, verify emails, then add them to a campaign.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ImportCsvDialog campaigns={campaigns} onDone={load} />
          <AddLeadDialog campaigns={campaigns} onDone={load} />
        </div>
      </div>

      {/* Toolbar: search + a few filters */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name, email or company…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filterVerif} onValueChange={setFilterVerif}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Verification" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All emails</SelectItem>
            <SelectItem value="verified">Verified</SelectItem>
            <SelectItem value="unverified">Unverified</SelectItem>
            <SelectItem value="needs_approval">Needs approval</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterTemp} onValueChange={setFilterTemp}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="Temperature" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All temps</SelectItem>
            <SelectItem value="hot">🔥 Hot</SelectItem>
            <SelectItem value="warm">Warm</SelectItem>
            <SelectItem value="cold">Cold</SelectItem>
            <SelectItem value="lost">Lost</SelectItem>
          </SelectContent>
        </Select>
        {lists.length > 0 && (
          <Select value={filterList} onValueChange={setFilterList}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="All lists" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All lists</SelectItem>
              {lists.map((l) => (<SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>))}
            </SelectContent>
          </Select>
        )}
        <Select value={filterCampaign} onValueChange={setFilterCampaign}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="All campaigns" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All campaigns</SelectItem>
            {campaigns.map((c) => (<SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>))}
          </SelectContent>
        </Select>
        {unverifiedIds.length > 0 && (
          <Button variant="outline" disabled={verifying} onClick={() => verifyLeadsNow(unverifiedIds)}>
            {verifying ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ShieldCheck className="mr-2 size-4" />}
            Verify {unverifiedIds.length}
          </Button>
        )}
        <Button variant="ghost" size="icon" onClick={exportCsv} title="Export CSV">
          <Download className="size-4" />
        </Button>
      </div>

      {/* Older leads still waiting for approval (held back before catch-all became sendable) */}
      {!loading && needsApprovalCount > 0 && filterVerif !== "needs_approval" && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning/5 p-3">
          <AlertTriangle className="size-4 shrink-0 text-warning" />
          <span className="min-w-0 flex-1 text-sm">
            <span className="font-medium">
              {needsApprovalCount} lead{needsApprovalCount === 1 ? " was" : "s were"} not added automatically
            </span>{" "}
            <span className="text-muted-foreground">
              — we think the email is risky and may bounce. If you trust them, select them and click Approve to add them yourself.
            </span>
          </span>
          <Button size="sm" variant="outline" onClick={() => setFilterVerif("needs_approval")}>
            Review {needsApprovalCount}
          </Button>
        </div>
      )}

      {/* List → campaign helper */}
      {filterList !== "all" && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
          <span className="text-sm font-medium">Add this whole list ({filtered.length}) to a campaign:</span>
          <Select onValueChange={assignListToCampaign}>
            <SelectTrigger className="h-9 w-[220px]"><SelectValue placeholder="Choose campaign…" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No campaign</SelectItem>
              {campaigns.map((c) => (<SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div className="glass mt-3 flex flex-wrap items-center gap-3 rounded-xl p-3">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <Select onValueChange={bulkAssign}>
            <SelectTrigger className="h-9 w-[200px]"><SelectValue placeholder="Add to campaign…" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No campaign</SelectItem>
              {campaigns.map((c) => (<SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" disabled={verifying} onClick={() => verifyLeadsNow(Array.from(selected))}>
            {verifying ? <Loader2 className="mr-1 size-4 animate-spin" /> : <ShieldCheck className="mr-1 size-4" />}Verify
          </Button>
          <Button variant="outline" size="sm" onClick={bulkApprove} className="text-success">
            <Check className="mr-1 size-4" />Approve
          </Button>
          <Button variant="outline" size="sm" onClick={bulkExclude}>
            <MailX className="mr-1 size-4" />Exclude
          </Button>
          <Button variant="outline" size="sm" onClick={bulkDelete} className="text-destructive">
            <Trash2 className="mr-1 size-4" />Delete
          </Button>
          <Button variant="ghost" size="sm" onClick={clearSelection} className="ml-auto">Clear</Button>
        </div>
      )}

      {/* Count */}
      {!loading && leads.length > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          Showing {filtered.length} of {leads.length} leads
        </p>
      )}

      {/* Table */}
      <div className="mt-2">
        {loading ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Loader2 className="mx-auto size-6 animate-spin text-primary" />
          </div>
        ) : leads.length === 0 ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Users className="mx-auto size-10 text-primary" />
            <h3 className="mt-4 text-lg font-semibold">No leads yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Import a CSV/Excel list or add a lead manually.</p>
          </div>
        ) : (
          <div className="glass overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border/50 bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground [&_th]:whitespace-nowrap [&_th]:px-4 [&_th]:py-3 [&_th]:font-medium">
                  <tr>
                    <th className="w-10">
                      <Checkbox checked={allFilteredSelected} onCheckedChange={toggleAllFiltered} aria-label="Select all" />
                    </th>
                    <th>Lead</th>
                    <th>Email</th>
                    <th>Temperature</th>
                    <th>Campaign</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((l) => {
                    const name = [l.first_name, l.last_name].filter(Boolean).join(" ");
                    const sub = [l.company, l.title].filter(Boolean).join(" · ");
                    return (
                      <tr key={l.id} className={`border-b border-border/30 align-middle transition hover:bg-muted/20 ${selected.has(l.id) ? "bg-primary/5" : ""}`}>
                        <td className="px-4 py-3">
                          <Checkbox checked={selected.has(l.id)} onCheckedChange={() => toggleOne(l.id)} aria-label="Select lead" />
                        </td>

                        {/* Lead: name + email + company·title + links */}
                        <td className="px-4 py-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="max-w-[230px] truncate font-medium" title={name || l.email}>{name || l.email}</span>
                              {l.website && (
                                <a href={l.website} target="_blank" rel="noopener noreferrer" title={l.website} className="shrink-0 text-muted-foreground hover:text-primary">
                                  <ExternalLink className="size-3.5" />
                                </a>
                              )}
                              {l.linkedin && (
                                <a href={l.linkedin} target="_blank" rel="noopener noreferrer" title={l.linkedin} className="shrink-0 text-muted-foreground hover:text-primary">
                                  <Linkedin className="size-3.5" />
                                </a>
                              )}
                              {l.status !== "pending" && (
                                <Badge
                                  variant={l.status === "bounced" ? "destructive" : l.status === "sent" || l.status === "replied" ? "default" : "secondary"}
                                  className="px-1.5 py-0 text-[10px]"
                                  title={l.status === "bounced" && l.last_bounce_reason ? l.last_bounce_reason : undefined}
                                >
                                  {l.status}
                                </Badge>
                              )}
                            </div>
                            {name && <div className="max-w-[260px] truncate text-xs text-muted-foreground" title={l.email}>{l.email}</div>}
                            {sub && <div className="max-w-[260px] truncate text-xs text-muted-foreground" title={sub}>{sub}</div>}
                          </div>
                        </td>

                        {/* Email verification */}
                        <td className="px-4 py-3"><VerifPill status={l.reoon_status} /></td>

                        {/* Temperature */}
                        <td className="px-4 py-3"><TempPill temperature={l.temperature} /></td>

                        {/* Campaign */}
                        <td className="px-4 py-3">
                          <Select value={l.campaign_id ?? "none"} onValueChange={(v) => assignCampaign(l.id, v)}>
                            <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="No campaign" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No campaign</SelectItem>
                              {campaigns.map((c) => (<SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>))}
                            </SelectContent>
                          </Select>
                        </td>

                        {/* Delete */}
                        <td className="px-4 py-3 text-right">
                          <Button size="icon" variant="ghost" onClick={() => deleteLead(l.id)} title="Delete lead">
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
