import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Upload, Loader2, Users, Search, Trash2, Download, ExternalLink, Linkedin, X } from "lucide-react";
import { z } from "zod";
import ExcelJS from "exceljs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeUrl = (v: string): string => {
  const s = v.trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s.slice(0, 500);
  return ("https://" + s).slice(0, 500);
};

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

type Campaign = { id: string; name: string };

export const Route = createFileRoute("/_authenticated/leads")({
  component: LeadsPage,
});

const RESERVED = new Set(["email", "first_name", "firstname", "last_name", "lastname", "company", "title", "website", "url", "linkedin"]);

const urlOrEmpty = z.string().trim().max(500).refine(
  (v) => v === "" || /^https?:\/\/.+/i.test(v),
  { message: "Must start with http:// or https://" },
);

const leadSchema = z.object({
  email: z.string().trim().email("Invalid email").max(255),
  first_name: z.string().trim().min(1, "First name is required").max(100),
  last_name: z.string().trim().max(100).optional().or(z.literal("")),
  company: z.string().trim().max(150).optional().or(z.literal("")),
  title: z.string().trim().max(150).optional().or(z.literal("")),
  website: urlOrEmpty.optional(),
  linkedin: urlOrEmpty.optional(),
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

type CustomField = { key: string; value: string };

function CustomFieldsEditor({ fields, onChange }: { fields: CustomField[]; onChange: (f: CustomField[]) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Custom fields</Label>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange([...fields, { key: "", value: "" }])}>
          <Plus className="mr-1 size-3" />Add field
        </Button>
      </div>
      {fields.length === 0 ? (
        <p className="text-xs text-muted-foreground">Add any extra data you want to merge into emails (e.g. {`{{industry}}`}).</p>
      ) : (
        <div className="space-y-2">
          {fields.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                placeholder="key (e.g. industry)"
                value={f.key}
                onChange={(e) => {
                  const next = [...fields];
                  next[i] = { ...next[i], key: e.target.value };
                  onChange(next);
                }}
                className="flex-1"
              />
              <Input
                placeholder="value"
                value={f.value}
                onChange={(e) => {
                  const next = [...fields];
                  next[i] = { ...next[i], value: e.target.value };
                  onChange(next);
                }}
                className="flex-[2]"
              />
              <Button type="button" size="icon" variant="ghost" onClick={() => onChange(fields.filter((_, j) => j !== i))}>
                <X className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AddLeadDialog({ campaigns, onDone }: { campaigns: Campaign[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    email: "", first_name: "", last_name: "", company: "", title: "", website: "", linkedin: "",
  });
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [campaignId, setCampaignId] = useState<string>("none");

  const reset = () => {
    setForm({ email: "", first_name: "", last_name: "", company: "", title: "", website: "", linkedin: "" });
    setCustomFields([]);
    setCampaignId("none");
  };

  const save = async () => {
    const parsed = leadSchema.safeParse(form);
    if (!parsed.success) {
      return toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
    }
    const customObj: Record<string, string> = {};
    for (const f of customFields) {
      const k = f.key.trim();
      if (!k) continue;
      if (RESERVED.has(k.toLowerCase())) {
        return toast.error(`"${k}" is a reserved field — use the standard field instead`);
      }
      customObj[k] = f.value;
    }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setSaving(false); return; }
    const { error } = await supabase.from("leads").insert({
      user_id: u.user.id,
      email: parsed.data.email,
      first_name: parsed.data.first_name || null,
      last_name: parsed.data.last_name || null,
      company: parsed.data.company || null,
      title: parsed.data.title || null,
      website: parsed.data.website || null,
      linkedin: parsed.data.linkedin || null,
      custom_fields: customObj,
      campaign_id: campaignId === "none" ? null : campaignId,
      status: "pending",
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Lead added");
    setOpen(false);
    reset();
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button className="gradient-primary text-white"><Plus className="mr-2 size-4" />Add lead</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add lead</DialogTitle>
          <DialogDescription>Add a single prospect manually.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email *</Label>
            <Input id="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fn">First name *</Label>
              <Input id="fn" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ln">Last name</Label>
              <Input id="ln" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="co">Company</Label>
              <Input id="co" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ti">Title</Label>
              <Input id="ti" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="web">Website</Label>
            <Input id="web" placeholder="https://acme.com" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="li">LinkedIn URL</Label>
            <Input id="li" placeholder="https://linkedin.com/in/..." value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} />
          </div>
          <CustomFieldsEditor fields={customFields} onChange={setCustomFields} />
          <div className="space-y-1.5">
            <Label>Campaign</Label>
            <Select value={campaignId} onValueChange={setCampaignId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No campaign</SelectItem>
                {campaigns.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving} className="gradient-primary text-white">
            {saving && <Loader2 className="mr-2 size-4 animate-spin" />}Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function parseCsv(text: string): Record<string, string>[] {
  // strip UTF-8 BOM
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  // auto-detect delimiter (comma, semicolon, tab)
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = firstLine.includes(";") && !firstLine.includes(",")
    ? ";"
    : firstLine.includes("\t") && !firstLine.includes(",")
    ? "\t"
    : ",";
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const splitRow = (row: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (inQ) {
        if (ch === '"' && row[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') { inQ = false; }
        else { cur += ch; }
      } else {
        if (ch === '"') inQ = true;
        else if (ch === delim) { out.push(cur); cur = ""; }
        else cur += ch;
      }
    }
    out.push(cur);
    return out.map((c) => c.trim());
  };
  const headers = splitRow(lines[0]).map((h) => h.toLowerCase().replace(/^\ufeff/, "").replace(/\s+/g, "_"));
  return lines.slice(1).map((line) => {
    const cells = splitRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = cells[i] ?? ""; });
    return obj;
  });
}

async function parseXlsx(buffer: ArrayBuffer): Promise<Record<string, string>[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col - 1] = String(cell.value ?? "").toLowerCase().replace(/^\ufeff/, "").trim().replace(/\s+/g, "_");
  });
  const out: Record<string, string>[] = [];
  const cellToString = (v: unknown): string => {
    if (v == null) return "";
    if (typeof v === "object") {
      const o = v as { text?: string; result?: unknown; richText?: { text: string }[]; hyperlink?: string };
      if (Array.isArray(o.richText)) return o.richText.map((r) => r.text).join("");
      if (o.text) return o.text;
      if (o.result != null) return String(o.result);
      if (o.hyperlink) return o.hyperlink;
      if (v instanceof Date) return v.toISOString();
    }
    return String(v);
  };
  for (let i = 2; i <= ws.rowCount; i++) {
    const row = ws.getRow(i);
    const obj: Record<string, string> = {};
    let hasAny = false;
    headers.forEach((h, idx) => {
      if (!h) return;
      const val = cellToString(row.getCell(idx + 1).value).trim();
      obj[h] = val;
      if (val) hasAny = true;
    });
    if (hasAny) out.push(obj);
  }
  return out;
}

function ImportCsvDialog({ campaigns, onDone }: { campaigns: Campaign[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [campaignId, setCampaignId] = useState<string>("none");
  const [preview, setPreview] = useState<Record<string, string>[]>([]);
  const [extraColumns, setExtraColumns] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) return toast.error("Max file size 5MB");
    const name = file.name.toLowerCase();
    let rows: Record<string, string>[] = [];
    try {
      if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
        rows = await parseXlsx(await file.arrayBuffer());
      } else {
        rows = parseCsv(await file.text());
      }
    } catch (e) {
      return toast.error(`Could not read file: ${(e as Error).message}`);
    }
    if (rows.length === 0) return toast.error("File is empty");
    const headerKeys = Object.keys(rows[0]);
    // accept common header variants for email
    const emailKey = headerKeys.find((k) => ["email", "email_address", "e-mail", "emailaddress"].includes(k));
    if (!emailKey) {
      return toast.error(`No 'email' column found. Headers: ${headerKeys.slice(0, 6).join(", ")}`);
    }
    // normalize: always expose as 'email'
    if (emailKey !== "email") {
      rows = rows.map((r) => ({ ...r, email: r[emailKey] }));
    }
    setPreview(rows.slice(0, 1000));
    const extras = Object.keys(rows[0]).filter((k) => !RESERVED.has(k));
    setExtraColumns(extras);
    toast.success(`${rows.length} rows parsed${extras.length ? ` · ${extras.length} custom column${extras.length > 1 ? "s" : ""}` : ""}`);
  };

  const doImport = async () => {
    if (preview.length === 0) return;
    setImporting(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setImporting(false); return; }
    let skippedNoEmail = 0;
    let skippedBadEmail = 0;
    const valid = preview
      .map((r) => {
        const email = (r.email ?? "").trim().toLowerCase();
        if (!email) { skippedNoEmail++; return null; }
        if (!EMAIL_RE.test(email) || email.length > 255) { skippedBadEmail++; return null; }
        const custom: Record<string, string> = {};
        for (const k of extraColumns) {
          if (r[k]) custom[k] = r[k];
        }
        const firstName = (r.first_name ?? r.firstname ?? "").trim().slice(0, 100);
        const lastName = (r.last_name ?? r.lastname ?? "").trim().slice(0, 100);
        return {
          user_id: u.user!.id,
          email,
          first_name: firstName || null,
          last_name: lastName || null,
          company: (r.company ?? "").trim().slice(0, 150) || null,
          title: (r.title ?? "").trim().slice(0, 150) || null,
          website: normalizeUrl(r.website ?? r.url ?? "") || null,
          linkedin: normalizeUrl(r.linkedin ?? "") || null,
          custom_fields: custom,
          campaign_id: campaignId === "none" ? null : campaignId,
          status: "pending",
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (valid.length === 0) {
      setImporting(false);
      const parts: string[] = [];
      if (skippedNoEmail) parts.push(`${skippedNoEmail} rows had empty email`);
      if (skippedBadEmail) parts.push(`${skippedBadEmail} rows had invalid email`);
      return toast.error(
        parts.length ? `No valid rows · ${parts.join(", ")}` : "No valid rows · check your 'email' column"
      );
    }

    const chunkSize = 200;
    let inserted = 0;
    for (let i = 0; i < valid.length; i += chunkSize) {
      const chunk = valid.slice(i, i + chunkSize);
      const { error } = await supabase.from("leads").insert(chunk);
      if (error) { toast.error(error.message); break; }
      inserted += chunk.length;
    }
    setImporting(false);
    const skipped = preview.length - valid.length;
    toast.success(`Imported ${inserted} leads${skipped > 0 ? ` · ${skipped} skipped` : ""}`);
    setOpen(false);
    setPreview([]);
    setExtraColumns([]);
    setCampaignId("none");
    if (fileRef.current) fileRef.current.value = "";
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Upload className="mr-2 size-4" />Import</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import leads</DialogTitle>
          <DialogDescription>
            Upload a <code className="rounded bg-muted px-1">.csv</code> or <code className="rounded bg-muted px-1">.xlsx</code> file. Required column: <code className="rounded bg-muted px-1">email</code>. Recognized: first_name, last_name, company, title, website, linkedin. Other columns become custom fields.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>File (CSV or Excel)</Label>
            <Input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }}
            />
          </div>
          <div className="space-y-2">
            <Label>Assign to campaign</Label>
            <Select value={campaignId} onValueChange={setCampaignId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No campaign</SelectItem>
                {campaigns.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {preview.length > 0 && (
            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs space-y-1">
              <div className="font-mono text-muted-foreground">
                Preview: {preview.length} rows · first email: {preview[0].email}
              </div>
              {extraColumns.length > 0 && (
                <div className="font-mono text-muted-foreground">
                  Custom fields: {extraColumns.join(", ")}
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={doImport} disabled={importing || preview.length === 0} className="gradient-primary text-white">
            {importing && <Loader2 className="mr-2 size-4 animate-spin" />}Import {preview.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
