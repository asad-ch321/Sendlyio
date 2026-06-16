import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listBugReports, updateBugReportStatus } from "@/lib/bugs.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckCircle2, RotateCcw, ExternalLink } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/bugs")({
  component: BugsPage,
});

function BugsPage() {
  const list = useServerFn(listBugReports);
  const setStatus = useServerFn(updateBugReportStatus);

  const q = useQuery({ queryKey: ["admin", "bugs"], queryFn: () => list() });

  const mark = async (id: string, status: "open" | "resolved") => {
    try {
      await setStatus({ data: { id, status } });
      toast.success(status === "resolved" ? "Marked resolved" : "Reopened");
      q.refetch();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Bug reports</h2>
        <p className="text-sm text-muted-foreground mt-1">
          User-submitted bug reports from the dashboard. Newest first.
        </p>
      </div>

      {q.isLoading ? (
        <Loader2 className="size-5 animate-spin" />
      ) : q.error ? (
        <p className="text-sm text-destructive">{(q.error as Error).message}</p>
      ) : !q.data?.length ? (
        <p className="text-sm text-muted-foreground">No bug reports yet.</p>
      ) : (
        <div className="space-y-3">
          {q.data.map((b) => (
            <div key={b.id} className="glass rounded-xl p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant={b.status === "resolved" ? "secondary" : "default"}>{b.status}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {b.email ?? b.user_id} · {new Date(b.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm whitespace-pre-wrap break-words">{b.message}</p>
                {b.image_url && (
                  <a href={b.image_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2">
                    <img src={b.image_url} alt="screenshot" className="max-h-40 rounded-lg border" />
                  </a>
                )}
                {b.image_url && (
                  <a href={b.image_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary">
                    <ExternalLink className="size-3" /> Open screenshot
                  </a>
                )}
              </div>
              <div className="shrink-0">
                {b.status === "resolved" ? (
                  <Button variant="outline" size="sm" onClick={() => mark(b.id, "open")}>
                    <RotateCcw className="mr-2 size-4" /> Reopen
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => mark(b.id, "resolved")}>
                    <CheckCircle2 className="mr-2 size-4" /> Resolve
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
