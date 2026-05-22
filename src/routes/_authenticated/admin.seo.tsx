import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { submitSitemap, listSitemaps, inspectUrl } from "@/lib/seo.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Send, Search, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/seo")({
  component: SeoPage,
});

function SeoPage() {
  const submit = useServerFn(submitSitemap);
  const list = useServerFn(listSitemaps);
  const inspect = useServerFn(inspectUrl);

  const sitemapsQ = useQuery({ queryKey: ["gsc", "sitemaps"], queryFn: () => list() });
  const [submitting, setSubmitting] = useState(false);
  const [url, setUrl] = useState("https://sendlyio.com/blog/how-to-warm-up-email-domain-2026");
  const [inspecting, setInspecting] = useState(false);
  const [result, setResult] = useState<any>(null);

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      await submit();
      toast.success("Sitemap resubmitted to Google");
      sitemapsQ.refetch();
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    } finally {
      setSubmitting(false);
    }
  };

  const onInspect = async () => {
    setInspecting(true);
    setResult(null);
    try {
      const r = await inspect({ data: { inspectionUrl: url } });
      setResult(r);
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    } finally {
      setInspecting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">SEO & Indexing</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Google Search Console se sitemap auto-submit hota hai jab koi post publish ho.
          Manual reindex aur status check yahan se.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Send className="size-4" /> Sitemap submission
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            URL: <code className="text-xs bg-muted px-1.5 py-0.5 rounded">https://sendlyio.com/sitemap.xml</code>
          </p>
          <Button onClick={onSubmit} disabled={submitting}>
            {submitting ? <Loader2 className="size-4 mr-2 animate-spin" /> : <RefreshCw className="size-4 mr-2" />}
            Resubmit sitemap to Google
          </Button>

          <div className="pt-2">
            <Label className="text-xs">Submitted sitemaps in GSC</Label>
            {sitemapsQ.isLoading ? (
              <Loader2 className="size-4 animate-spin mt-2" />
            ) : sitemapsQ.error ? (
              <p className="text-xs text-destructive mt-1">{(sitemapsQ.error as Error).message}</p>
            ) : (
              <pre className="text-xs bg-muted p-2 rounded mt-1 overflow-auto max-h-48">
                {JSON.stringify(sitemapsQ.data, null, 2)}
              </pre>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Search className="size-4" /> URL Inspection
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>URL to inspect</Label>
            <div className="flex gap-2 mt-1">
              <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://sendlyio.com/blog/..." />
              <Button onClick={onInspect} disabled={inspecting}>
                {inspecting ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Search className="size-4 mr-2" />}
                Inspect
              </Button>
            </div>
          </div>
          {result && (
            <div className="space-y-2">
              {result?.inspectionResult?.indexStatusResult?.verdict === "PASS" ? (
                <p className="text-sm flex items-center gap-2 text-green-500">
                  <CheckCircle2 className="size-4" /> Indexed by Google
                </p>
              ) : (
                <p className="text-sm flex items-center gap-2 text-yellow-500">
                  <AlertCircle className="size-4" />
                  Status: {result?.inspectionResult?.indexStatusResult?.verdict ?? "Unknown"}
                </p>
              )}
              <pre className="text-xs bg-muted p-2 rounded overflow-auto max-h-96">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
