import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { listSuppressions, addSuppression, removeSuppression, bulkAddSuppressions } from "@/lib/suppressions.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, MailX, Plus, Trash2, Upload } from "lucide-react";
import { useRef } from "react";

export const Route = createFileRoute("/_authenticated/suppressions")({
  component: SuppressionsPage,
});

function SuppressionsPage() {
  const qc = useQueryClient();
  const fetchFn = useServerFn(listSuppressions);
  const addFn = useServerFn(addSuppression);
  const removeFn = useServerFn(removeSuppression);
  const bulkFn = useServerFn(bulkAddSuppressions);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["suppressions"], queryFn: () => fetchFn(),
  });

  const [email, setEmail] = useState("");

  const add = useMutation({
    mutationFn: () => addFn({ data: { email, reason: "manual" } }),
    onSuccess: () => { toast.success("Contact excluded"); setEmail(""); qc.invalidateQueries({ queryKey: ["suppressions"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ data: { id } }),
    onSuccess: () => { toast.success("Removed"); qc.invalidateQueries({ queryKey: ["suppressions"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const bulk = useMutation({
    mutationFn: (items: { email: string; reason: "unsubscribe" | "bounce" | "complaint" | "manual" }[]) =>
      bulkFn({ data: { items } }),
    onSuccess: (r) => {
      toast.success(`Imported ${r.added} contacts`);
      qc.invalidateQueries({ queryKey: ["suppressions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleCsv = async (file: File) => {
    const text = await file.text();
    const validReasons = new Set(["unsubscribe", "bounce", "complaint", "manual"]);
    const items: { email: string; reason: "unsubscribe" | "bounce" | "complaint" | "manual" }[] = [];
    let skipped = 0;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.toLowerCase().startsWith("email")) continue;
      const parts = line.split(/[,;]/).map((s) => s.trim().replace(/^"|"$/g, ""));
      const email = parts[0]?.toLowerCase();
      const reasonRaw = (parts[1] || "manual").toLowerCase();
      const reason = (validReasons.has(reasonRaw) ? reasonRaw : "manual") as "manual";
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
        skipped++;
        continue;
      }
      items.push({ email, reason });
    }
    if (items.length === 0) {
      toast.error(`No valid emails found (${skipped} skipped)`);
      return;
    }
    if (skipped > 0) toast.message(`${skipped} invalid rows skipped`);
    bulk.mutate(items);
  };

  const reasonColor = (r: string) =>
    r === "bounce" ? "bg-destructive/15 text-destructive border-destructive/30"
    : r === "complaint" ? "bg-warning/15 text-warning border-warning/30"
    : r === "unsubscribe" ? "bg-muted text-muted-foreground border-border"
    : "bg-primary/10 text-primary border-primary/30";

  return (
    <div className="mx-auto max-w-4xl">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Excluded Contacts</h1>
        <p className="mt-1 text-muted-foreground">Email addresses that will never receive your campaigns. The reason badge shows why each contact was excluded.</p>
      </div>

      <Card className="mt-6 p-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => { e.preventDefault(); if (email) add.mutate(); }}
        >
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-sm font-medium">Add manually</label>
            <Input type="email" placeholder="bad-lead@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" disabled={!email || add.isPending}>
            {add.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}Add
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleCsv(f);
              if (fileRef.current) fileRef.current.value = "";
            }}
          />
          <Button type="button" variant="outline" disabled={bulk.isPending} onClick={() => fileRef.current?.click()}>
            {bulk.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Upload className="mr-2 size-4" />}
            Import CSV
          </Button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">
          CSV format: one email per line, or <code>email,reason</code> (reasons: unsubscribe, bounce, complaint, manual).
        </p>
      </Card>

      <div className="mt-6 space-y-2">
        {isLoading && <div className="grid place-items-center p-12"><Loader2 className="size-5 animate-spin text-primary" /></div>}
        {!isLoading && (data?.length ?? 0) === 0 && (
          <Card className="p-12 text-center">
            <MailX className="mx-auto size-10 text-muted-foreground" />
            <h3 className="mt-3 font-semibold">No excluded contacts yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Unsubscribes, bounces, and complaints will land here automatically.</p>
          </Card>
        )}
        {(data ?? []).map((s: any) => (
          <Card key={s.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-sm">{s.email}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {new Date(s.created_at).toLocaleDateString()}
              </div>
            </div>
            <Badge variant="outline" className={reasonColor(s.reason)}>{s.reason}</Badge>
            <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove.mutate(s.id)}>
              <Trash2 className="size-4" />
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
