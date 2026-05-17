import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getIntegrationStatus,
  type IntegrationStatus,
} from "@/lib/integrations.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  Circle,
  Loader2,
  ExternalLink,
  ShieldCheck,
  Globe,
  Mail,
  Sparkles,
} from "lucide-react";

type IntegrationCardProps = {
  name: string;
  description: string;
  Icon: typeof ShieldCheck;
  connected: boolean;
  setupUrl?: string;
  secretName: string;
  notes?: string;
};

function IntegrationCard({
  name,
  description,
  Icon,
  connected,
  setupUrl,
  secretName,
  notes,
}: IntegrationCardProps) {
  return (
    <div className="rounded-xl border bg-card/40 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{name}</h3>
              {connected ? (
                <Badge variant="secondary" className="gap-1 text-success">
                  <CheckCircle2 className="size-3" /> Connected
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 text-muted-foreground">
                  <Circle className="size-3" /> Not configured
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        {setupUrl && (
          <a
            href={setupUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="text-xs text-primary hover:underline inline-flex items-center gap-1 shrink-0"
          >
            Get key <ExternalLink className="size-3" />
          </a>
        )}
      </div>

      <div className="mt-4 rounded-lg bg-muted/40 p-3 text-xs">
        <div className="font-semibold text-muted-foreground">
          Secret name in Lovable Cloud
        </div>
        <code className="mt-1 block font-mono text-foreground">{secretName}</code>
        {notes && (
          <p className="mt-2 text-muted-foreground">{notes}</p>
        )}
      </div>

      {!connected && (
        <div className="mt-3 text-xs text-muted-foreground">
          To add the key, ask Lovable in chat:{" "}
          <span className="font-mono">"Add my {secretName}"</span>
        </div>
      )}
    </div>
  );
}

export function IntegrationsSection() {
  const callStatus = useServerFn(getIntegrationStatus);
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      const s = await callStatus();
      setStatus(s);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!status) {
    return (
      <div className="glass rounded-2xl p-12 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">API keys & integrations</h2>
          <p className="text-sm text-muted-foreground">
            Connect third-party services that power verification, enrichment, and sending.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={refreshing}>
          {refreshing && <Loader2 className="mr-2 size-3 animate-spin" />}Refresh
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <IntegrationCard
          name="Reoon Email Verifier"
          description="Verifies each lead's deliverability before sending. ~$0.001 per email."
          Icon={ShieldCheck}
          connected={status.reoon}
          setupUrl="https://emailverifier.reoon.com/"
          secretName="REOON_API_KEY"
          notes="Sign up at Reoon, top up credits ($5 minimum), then create an API key."
        />
        <IntegrationCard
          name="Jina AI Reader"
          description="Scrapes lead websites & LinkedIn for AI personalization context."
          Icon={Globe}
          connected={status.jina}
          setupUrl="https://jina.ai/reader"
          secretName="JINA_API_KEY"
          notes="Free tier available — paid plans for higher throughput."
        />
        <IntegrationCard
          name="Gmail (OAuth)"
          description="Send via Gmail and poll replies via Gmail API."
          Icon={Mail}
          connected={status.gmail_oauth}
          secretName="GOOGLE_OAUTH_CLIENT_ID + GOOGLE_OAUTH_CLIENT_SECRET"
          notes="Already configured by Lovable Cloud — connect inboxes from the Inboxes page."
        />
        <IntegrationCard
          name="Lovable AI"
          description="Powers AI verdict, email generation, reply classification."
          Icon={Sparkles}
          connected={status.lovable_ai}
          secretName="LOVABLE_API_KEY"
          notes="Auto-provisioned by Lovable Cloud. Usage billed per request."
        />
      </div>
    </div>
  );
}
