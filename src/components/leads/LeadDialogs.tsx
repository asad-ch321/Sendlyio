import { useRef, useState } from "react";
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
import { toast } from "sonner";
import { Plus, Upload, Loader2, X, Download } from "lucide-react";
import { z } from "zod";
import ExcelJS from "exceljs";

export type Campaign = { id: string; name: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeUrl = (v: string): string => {
  const s = v.trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s.slice(0, 500);
  return ("https://" + s).slice(0, 500);
};

export const RESERVED = new Set(["email", "first_name", "firstname", "last_name", "lastname", "company", "title", "website", "url", "linkedin"]);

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

export function AddLeadDialog({
  campaigns, onDone, lockedCampaignId,
}: {
  campaigns: Campaign[]; onDone: () => void; lockedCampaignId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    email: "", first_name: "", last_name: "", company: "", title: "", website: "", linkedin: "",
  });
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [campaignId, setCampaignId] = useState<string>(lockedCampaignId ?? "none");

  const reset = () => {
    setForm({ email: "", first_name: "", last_name: "", company: "", title: "", website: "", linkedin: "" });
    setCustomFields([]);
    setCampaignId(lockedCampaignId ?? "none");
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
          {!lockedCampaignId && (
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
          )}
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

// Map common header variants (incl. prospect_/contact_/lead_ prefixed exports)
// onto our canonical field names. Anything unmapped stays as-is (custom field).
const FIELD_ALIASES: Record<string, string> = {
  email: "email", email_address: "email", "e-mail": "email", e_mail: "email",
  emailaddress: "email", work_email: "email", business_email: "email", personal_email: "email",
  first_name: "first_name", firstname: "first_name", fname: "first_name", given_name: "first_name",
  last_name: "last_name", lastname: "last_name", lname: "last_name", surname: "last_name", family_name: "last_name",
  full_name: "full_name", fullname: "full_name", name: "full_name",
  company: "company", company_name: "company", organization: "company", organisation: "company",
  org: "company", account: "company", account_name: "company", employer: "company",
  title: "title", job_title: "title", jobtitle: "title", position: "title", role: "title",
  website: "website", url: "website", company_website: "website", domain: "website", site: "website", web: "website",
  linkedin: "linkedin", linkedin_url: "linkedin", linkedin_profile: "linkedin", li: "linkedin",
};

function canonicalField(raw: string): string {
  let h = raw.toLowerCase().trim().replace(/\s+/g, "_");
  h = h.replace(/^(prospect|contact|lead|person|people)_/, "");
  if (FIELD_ALIASES[h]) return FIELD_ALIASES[h];
  if (h.includes("email")) return "email";
  return h;
}

// Remap each row's keys to canonical field names + split full_name -> first/last.
function normalizeRows(rows: Record<string, string>[]): Record<string, string>[] {
  return rows.map((r) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      const ck = canonicalField(k);
      // don't let an empty aliased column clobber an already-populated canonical one
      if (out[ck] == null || out[ck] === "") out[ck] = v;
    }
    if (out.full_name && !out.first_name) {
      const parts = out.full_name.trim().split(/\s+/);
      out.first_name = parts.shift() ?? "";
      if (parts.length && !out.last_name) out.last_name = parts.join(" ");
    }
    delete out.full_name;
    return out;
  });
}

export function ImportCsvDialog({
  campaigns, onDone, lockedCampaignId,
}: {
  campaigns: Campaign[]; onDone: () => void; lockedCampaignId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [campaignId, setCampaignId] = useState<string>(lockedCampaignId ?? "none");
  const [preview, setPreview] = useState<Record<string, string>[]>([]);
  const [extraColumns, setExtraColumns] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const downloadTemplate = () => {
    const csv =
      "email,first_name,last_name,company,title,website,linkedin\n" +
      "jane@acme.com,Jane,Doe,Acme Inc,Head of Sales,https://acme.com,https://linkedin.com/in/janedoe\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sendlyio-leads-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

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
    const rawHeaders = Object.keys(rows[0]);
    // map common header variants (prospect_email, full_name, job_title, …) onto our fields
    rows = normalizeRows(rows);
    if (!Object.prototype.hasOwnProperty.call(rows[0], "email")) {
      return toast.error(`No 'email' column found. Columns in your file: ${rawHeaders.join(", ")}`);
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
    setCampaignId(lockedCampaignId ?? "none");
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
            Upload a <code className="rounded bg-muted px-1">.csv</code> or <code className="rounded bg-muted px-1">.xlsx</code> file. Required: an <code className="rounded bg-muted px-1">email</code> column. Common names are auto-detected (e.g. <code className="rounded bg-muted px-1">prospect_email</code>, <code className="rounded bg-muted px-1">full_name</code>, <code className="rounded bg-muted px-1">job_title</code>, <code className="rounded bg-muted px-1">company_website</code>). Other columns become custom fields.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {/* Expected format guide */}
          <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium">Expected format — first row = column headers</p>
              <Button type="button" size="sm" variant="outline" onClick={downloadTemplate}>
                <Download className="mr-1 size-3" />Download template
              </Button>
            </div>
            <div className="overflow-x-auto rounded-md border border-border/50">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-muted/50 text-left">
                    <th className="border-b border-r border-border/50 px-2 py-1 font-semibold">email <span className="text-destructive">*</span></th>
                    <th className="border-b border-r border-border/50 px-2 py-1 font-medium text-muted-foreground">first_name</th>
                    <th className="border-b border-r border-border/50 px-2 py-1 font-medium text-muted-foreground">last_name</th>
                    <th className="border-b border-r border-border/50 px-2 py-1 font-medium text-muted-foreground">company</th>
                    <th className="border-b border-r border-border/50 px-2 py-1 font-medium text-muted-foreground">title</th>
                    <th className="border-b border-border/50 px-2 py-1 font-medium text-muted-foreground">website</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="text-muted-foreground">
                    <td className="border-r border-border/50 px-2 py-1">jane@acme.com</td>
                    <td className="border-r border-border/50 px-2 py-1">Jane</td>
                    <td className="border-r border-border/50 px-2 py-1">Doe</td>
                    <td className="border-r border-border/50 px-2 py-1">Acme Inc</td>
                    <td className="border-r border-border/50 px-2 py-1">Head of Sales</td>
                    <td className="px-2 py-1">https://acme.com</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Only <code className="rounded bg-muted px-1">email</code> is required (must be a real email address). Common variants are auto-mapped (e.g. <code className="rounded bg-muted px-1">prospect_email</code>, <code className="rounded bg-muted px-1">full_name</code>, <code className="rounded bg-muted px-1">job_title</code>, <code className="rounded bg-muted px-1">company_website</code>). Any other column becomes a custom field.
            </p>
          </div>
          <div className="space-y-2">
            <Label>File (CSV or Excel)</Label>
            <Input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }}
            />
          </div>
          {!lockedCampaignId && (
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
          )}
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
