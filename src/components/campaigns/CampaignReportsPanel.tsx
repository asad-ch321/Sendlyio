import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Download, FileText, Loader2 } from "lucide-react";
import {
  generateCampaignReport,
  listCampaignReports,
  getCampaignReportUrl,
} from "@/lib/reports.functions";

export function CampaignReportsPanel({ campaignId }: { campaignId: string }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listCampaignReports);
  const genFn = useServerFn(generateCampaignReport);
  const urlFn = useServerFn(getCampaignReportUrl);

  const { data: reports, isLoading } = useQuery({
    queryKey: ["campaign-reports", campaignId],
    queryFn: () => listFn({ data: { campaignId } }),
  });

  const generate = useMutation({
    mutationFn: () => genFn({ data: { campaignId, rangeDays: 30 } }),
    onSuccess: () => {
      toast.success("Report generated");
      qc.invalidateQueries({ queryKey: ["campaign-reports", campaignId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const download = useMutation({
    mutationFn: (reportId: string) => urlFn({ data: { reportId } }),
    onSuccess: (r) => {
      window.open(r.url, "_blank", "noopener");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="glass space-y-3 rounded-2xl p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="size-4 text-primary" />
          <h2 className="text-lg font-semibold">Reports</h2>
        </div>
        <Button onClick={() => generate.mutate()} disabled={generate.isPending}>
          {generate.isPending ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <FileText className="mr-2 size-4" />
          )}
          Generate PDF report
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Snapshot of the last 30 days of performance, deliverability, and top replies.
      </p>

      {isLoading ? (
        <div className="grid place-items-center p-6">
          <Loader2 className="size-5 animate-spin text-primary" />
        </div>
      ) : (reports?.length ?? 0) === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No reports yet. Generate one to share with your team.
        </div>
      ) : (
        <div className="space-y-2">
          {(reports ?? []).map((r: any) => {
            const s = r.stats ?? {};
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <div className="font-medium">
                    {new Date(r.generated_at).toLocaleString()}
                  </div>
                  <div className="text-xs text-muted-foreground font-mono">
                    sent {s.sent ?? 0} · opened {s.opened ?? 0} · replied {s.replied ?? 0} · bounced {s.bounced ?? 0}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => download.mutate(r.id)}
                  disabled={download.isPending}
                >
                  <Download className="mr-2 size-4" />Download
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
