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
import { Plus, Upload, Loader2, X, Download, ListPlus } from "lucide-react";
import { z } from "zod";
import ExcelJS from "exceljs";
import { verifyLeadsByIds } from "@/lib/verify.functions";

export type Campaign = { id: string; name: string };

/** Leads whose email verified as risky / role-based are held back from sending (approved = false). */
export function heldBackCount(breakdown: Record<string, number> | null | undefined): number {
  if (!breakdown) return 0;
  return (breakdown.risky ?? 0) + (breakdown.role ?? 0);
}

/** Tell the user when verification held leads back, so they can add them by hand if they trust them. */
export function notifyHeldBack(breakdown: Record<string, number> | null | undefined) {
  const n = heldBackCount(breakdown);
  if (n === 0) return;
  toast.warning(
    `${n} lead${n === 1 ? " was" : "s were"} not added automatically — the email looks risky and may bounce.`,
    {
      description:
        "If you trust these contacts, add them yourself: on the Leads page filter by “Needs approval”, select them and click Approve.",
      duration: 15000,
    },
  );
}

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
    const { data: ins, error } = await supabase.from("leads").insert({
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
    }).select("id").single();
    if (error) { setSaving(false); return toast.error(error.message); }
    toast.success("Lead added");
    // Verify the new lead's email right away (best-effort).
    if (ins?.id) {
      try {
        const res: any = await verifyLeadsByIds({ data: { leadIds: [ins.id] } });
        notifyHeldBack(res?.breakdown);
      } catch { /* non-blocking */ }
    }
    setSaving(false);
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

// The fields a column can be mapped to in the import wizard.
const FIELD_TARGETS: { value: string; label: string }[] = [
  { value: "email", label: "Email (required)" },
  { value: "first_name", label: "First name" },
  { value: "last_name", label: "Last name" },
  { value: "full_name", label: "Full name (auto-split)" },
  { value: "company", label: "Company" },
  { value: "title", label: "Title" },
  { value: "website", label: "Website" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "custom", label: "Custom field" },
  { value: "ignore", label: "Don't import" },
];
// Targets that may be assigned to at most one column.
const UNIQUE_TARGETS = new Set(["email", "first_name", "last_name", "full_name", "company", "title", "website", "linkedin"]);

// Best-guess initial mapping: header -> target (user can override every row).
function suggestMapping(headers: string[]): Record<string, string> {
  const used = new Set<string>();
  const m: Record<string, string> = {};
  for (const h of headers) {
    const c = canonicalField(h);
    if (UNIQUE_TARGETS.has(c) && !used.has(c)) { m[h] = c; used.add(c); }
    else m[h] = "custom";
  }
  return m;
}

export function ImportCsvDialog({
  campaigns, onDone, lockedCampaignId,
}: {
  campaigns: Campaign[]; onDone: () => void; lockedCampaignId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [campaignId, setCampaignId] = useState<string>(lockedCampaignId ?? "none");
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [listName, setListName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setRows([]);
    setHeaders([]);
    setMapping({});
    setListName("");
    setCampaignId(lockedCampaignId ?? "none");
    if (fileRef.current) fileRef.current.value = "";
  };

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
    let parsed: Record<string, string>[] = [];
    try {
      if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
        parsed = await parseXlsx(await file.arrayBuffer());
      } else {
        parsed = parseCsv(await file.text());
      }
    } catch (e) {
      return toast.error(`Could not read file: ${(e as Error).message}`);
    }
    if (parsed.length === 0) return toast.error("File is empty");
    const hdrs = Object.keys(parsed[0]);
    setRows(parsed);
    setHeaders(hdrs);
    setMapping(suggestMapping(hdrs));
    // default the list name to the file name (without extension)
    setListName(file.name.replace(/\.[^.]+$/, "").trim().slice(0, 100));
    toast.success(`${parsed.length} rows loaded — set what each column is below`);
  };

  // Assign a target to a column; keep unique targets unique by bumping any clash to "custom".
  const setTarget = (header: string, target: string) => {
    setMapping((prev) => {
      const next = { ...prev, [header]: target };
      if (UNIQUE_TARGETS.has(target)) {
        for (const h of Object.keys(next)) {
          if (h !== header && next[h] === target) next[h] = "custom";
        }
      }
      return next;
    });
  };

  const emailMapped = Object.values(mapping).includes("email");

  const doImport = async () => {
    if (rows.length === 0) return;
    if (!emailMapped) return toast.error('Set one column to "Email" first');
    setImporting(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setImporting(false); return; }

    // Save the upload as a named list so the whole batch can be managed together.
    let listId: string | null = null;
    const trimmedListName = listName.trim();
    if (trimmedListName) {
      const { data: list, error: listErr } = await (supabase as any)
        .from("lead_lists")
        .insert({ user_id: u.user.id, name: trimmedListName.slice(0, 100) })
        .select("id")
        .single();
      if (listErr) { setImporting(false); return toast.error(listErr.message); }
      listId = list?.id ?? null;
    }

    let skippedNoEmail = 0;
    let skippedBadEmail = 0;
    let valid = rows
      .map((r) => {
        const lead: Record<string, string> = {
          email: "", first_name: "", last_name: "", company: "", title: "", website: "", linkedin: "",
        };
        const custom: Record<string, string> = {};
        for (const h of headers) {
          const t = mapping[h] ?? "custom";
          const v = (r[h] ?? "").trim();
          if (t === "ignore") continue;
          if (t === "custom") { if (v) custom[h] = v; continue; }
          if (t === "full_name") {
            if (v && !lead.first_name) {
              const parts = v.split(/\s+/);
              lead.first_name = parts.shift() ?? "";
              if (parts.length && !lead.last_name) lead.last_name = parts.join(" ");
            }
            continue;
          }
          lead[t] = v;
        }
        const email = lead.email.toLowerCase();
        if (!email) { skippedNoEmail++; return null; }
        if (!EMAIL_RE.test(email) || email.length > 255) { skippedBadEmail++; return null; }
        return {
          user_id: u.user!.id,
          email,
          first_name: lead.first_name.slice(0, 100) || null,
          last_name: lead.last_name.slice(0, 100) || null,
          company: lead.company.slice(0, 150) || null,
          title: lead.title.slice(0, 150) || null,
          website: normalizeUrl(lead.website) || null,
          linkedin: normalizeUrl(lead.linkedin) || null,
          custom_fields: custom,
          campaign_id: campaignId === "none" ? null : campaignId,
          list_id: listId,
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
        parts.length ? `No valid rows · ${parts.join(", ")}` : "No valid rows · check the Email column"
      );
    }

    // Dedupe: skip emails already in the user's leads or Excluded Contacts (no double-emailing).
    let skippedDuplicate = 0;
    {
      const candidateEmails = [...new Set(valid.map((v) => v.email))];
      const db = supabase as any;
      const [{ data: existingLeads }, { data: existingSupp }] = await Promise.all([
        db.from("leads").select("email").eq("user_id", u.user.id).in("email", candidateEmails),
        db.from("suppressions").select("email").eq("user_id", u.user.id).in("email", candidateEmails),
      ]);
      const have = new Set<string>([
        ...((existingLeads ?? []) as { email: string }[]).map((r) => (r.email ?? "").toLowerCase()),
        ...((existingSupp ?? []) as { email: string }[]).map((r) => (r.email ?? "").toLowerCase()),
      ]);
      if (have.size) {
        const before = valid.length;
        valid = valid.filter((v) => !have.has(v.email));
        skippedDuplicate = before - valid.length;
      }
    }

    if (valid.length === 0) {
      setImporting(false);
      return toast.error(`Nothing to import — all ${skippedDuplicate} were already in your leads / Excluded Contacts.`);
    }

    const chunkSize = 200;
    let inserted = 0;
    const insertedIds: string[] = [];
    for (let i = 0; i < valid.length; i += chunkSize) {
      const chunk = valid.slice(i, i + chunkSize);
      const { data: ins, error } = await (supabase as any).from("leads").insert(chunk).select("id");
      if (error) { toast.error(error.message); break; }
      inserted += chunk.length;
      for (const row of (ins ?? []) as { id: string }[]) insertedIds.push(row.id);
    }
    const skipNotes: string[] = [];
    if (skippedDuplicate) skipNotes.push(`${skippedDuplicate} already existed`);
    const badRows = skippedNoEmail + skippedBadEmail;
    if (badRows) skipNotes.push(`${badRows} bad/empty email`);
    toast.success(`Imported ${inserted} leads${skipNotes.length ? ` · skipped ${skipNotes.join(", ")}` : ""}`);

    // Verify emails right away so the list shows valid/invalid immediately.
    if (insertedIds.length > 0) {
      try {
        const res: any = await verifyLeadsByIds({ data: { leadIds: insertedIds.slice(0, 1000) } });
        if (res?.configured === false) {
          toast.message("Imported unverified — email verification isn’t set up (no Reoon key).");
        } else if (res?.total > 0) {
          const b = res.breakdown ?? {};
          const bad = (b.invalid ?? 0) + (b.disposable ?? 0);
          toast.success(`Verified ${res.total} email${res.total === 1 ? "" : "s"} · ${b.valid ?? 0} valid${bad ? `, ${bad} bad` : ""}`);
          notifyHeldBack(b);
        }
        if (res?.skipped > 0) {
          toast.error(`Out of credits — ${res.skipped} contact${res.skipped === 1 ? "" : "s"} not processed. Top up in Billing to continue.`);
        }
      } catch {
        toast.message("Imported — but email verification couldn’t run just now. You can re-verify later.");
      }
    }

    setImporting(false);
    setOpen(false);
    reset();
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button variant="outline"><Upload className="mr-2 size-4" />Import</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import leads</DialogTitle>
          <DialogDescription>
            Upload a <code className="rounded bg-muted px-1">.csv</code> or <code className="rounded bg-muted px-1">.xlsx</code> file, then choose what each column is. Only an <code className="rounded bg-muted px-1">email</code> column is required.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {rows.length === 0 ? (
            <>
              {/* Step 1 — pick a file */}
              <div className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium">Don’t have a file ready?</p>
                  <Button type="button" size="sm" variant="outline" onClick={downloadTemplate}>
                    <Download className="mr-1 size-3" />Download template
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Upload any CSV/Excel — the first row should be your column headers. On the next step you’ll set what each column means (Email, Name, Company…). Only <code className="rounded bg-muted px-1">email</code> is required.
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
            </>
          ) : (
            <>
              {/* Step 2 — map columns */}
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{rows.length} rows · set each column</p>
                <Button type="button" size="sm" variant="ghost" onClick={reset}>Choose another file</Button>
              </div>
              <div className="max-h-72 divide-y divide-border/50 overflow-y-auto rounded-lg border border-border/60">
                {headers.map((h) => {
                  const sample = rows.find((r) => (r[h] ?? "").trim())?.[h] ?? "";
                  return (
                    <div key={h} className="flex items-center gap-3 p-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{h}</div>
                        <div className="truncate text-xs text-muted-foreground">e.g. {sample || "—"}</div>
                      </div>
                      <Select value={mapping[h] ?? "custom"} onValueChange={(v) => setTarget(h, v)}>
                        <SelectTrigger className="w-48 shrink-0"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {FIELD_TARGETS.map((t) => (
                            <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
              {!emailMapped && (
                <p className="text-xs text-destructive">Set one column to “Email” to continue.</p>
              )}
              <div className="space-y-2">
                <Label>List name</Label>
                <Input
                  value={listName}
                  onChange={(e) => setListName(e.target.value)}
                  placeholder="e.g. Agency owners — June"
                />
                <p className="text-[11px] text-muted-foreground">
                  Saves this upload as a named list so you can add the whole batch to a campaign in one click later. Leave blank to skip.
                </p>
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
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={doImport} disabled={importing || rows.length === 0 || !emailMapped} className="gradient-primary text-white">
            {importing && <Loader2 className="mr-2 size-4 animate-spin" />}Import {rows.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Pick a previously-imported named list and drop the whole list into a campaign in one click.
export function AddFromListDialog({ campaignId, onDone }: { campaignId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [lists, setLists] = useState<{ id: string; name: string; count: number }[]>([]);

  const loadLists = async () => {
    setLoading(true);
    const db = supabase as any;
    const [{ data: ll }, { data: leadRows }] = await Promise.all([
      db.from("lead_lists").select("id, name").order("created_at", { ascending: false }),
      db.from("leads").select("list_id").not("list_id", "is", null),
    ]);
    const counts: Record<string, number> = {};
    for (const r of (leadRows ?? []) as { list_id: string | null }[]) {
      if (r.list_id) counts[r.list_id] = (counts[r.list_id] ?? 0) + 1;
    }
    setLists(((ll ?? []) as { id: string; name: string }[]).map((l) => ({ ...l, count: counts[l.id] ?? 0 })));
    setLoading(false);
  };

  const addList = async (listId: string) => {
    setAdding(listId);
    const { error } = await (supabase as any).from("leads").update({ campaign_id: campaignId }).eq("list_id", listId);
    setAdding(null);
    if (error) return toast.error(error.message);
    toast.success("List added to this campaign");
    setOpen(false);
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) loadLists(); }}>
      <DialogTrigger asChild>
        <Button variant="outline"><ListPlus className="mr-2 size-4" />Add from list</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a saved list</DialogTitle>
          <DialogDescription>
            Pick a list you imported earlier — every lead in it joins this campaign in one click.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="py-8 text-center"><Loader2 className="mx-auto size-5 animate-spin text-primary" /></div>
        ) : lists.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No saved lists yet. Import a CSV/Excel and give it a list name first.
          </p>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {lists.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{l.name}</div>
                  <div className="text-xs text-muted-foreground">{l.count} lead{l.count === 1 ? "" : "s"}</div>
                </div>
                <Button size="sm" disabled={adding !== null} onClick={() => addList(l.id)} className="gradient-primary text-white">
                  {adding === l.id && <Loader2 className="mr-1 size-3 animate-spin" />}Add
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
