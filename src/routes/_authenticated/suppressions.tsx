import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { listSuppressions, addSuppression, removeSuppression } from "@/lib/suppressions.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, MailX, Plus, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/suppressions")({
  component: SuppressionsPage,
});

function SuppressionsPage() {
  const qc = useQueryClient();
  const fetchFn = useServerFn(listSuppressions);
  const addFn = useServerFn(addSuppression);
  const removeFn = useServerFn(removeSuppression);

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
        </form>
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
