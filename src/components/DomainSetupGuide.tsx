import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { checkDomainAuth, type DomainAuthResult } from "@/lib/domain.functions";
import { listInboxes } from "@/lib/inboxes.functions";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  CheckCircle2, XCircle, ShieldCheck, Loader2, Search, Mail, AlertTriangle,
  Gauge, ExternalLink,
} from "lucide-react";

/**
 * Self-contained domain email-authentication guide + live checker.
 * Embedded on the dashboard so users verify SPF / DKIM / DMARC / MX on their
 * SENDING domain — the biggest single factor in cold-email deliverability.
 */
export function DomainSetupGuide({ defaultDomain }: { defaultDomain?: string }) {
  const check = useServerFn(checkDomainAuth);
  const fetchInboxes = useServerFn(listInboxes);

  // Auto-suggest the domain from the user's first connected inbox.
  const { data: inboxes } = useQuery({
    queryKey: ["inboxes"],
    queryFn: () => fetchInboxes(),
  });

  const inboxDomain =
    defaultDomain ||
    (inboxes?.[0]?.email ? String(inboxes[0].email).split("@")[1] : "") ||
    "";

  const [domain, setDomain] = useState(inboxDomain);
  const [selector, setSelector] = useState("");
  const [result, setResult] = useState<DomainAuthResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefill once the inbox domain loads.
  useEffect(() => {
    if (!domain && inboxDomain) setDomain(inboxDomain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inboxDomain]);

  const run = async () => {
    const d = domain.trim();
    if (!d) return;
    setLoading(true);
    setError(null);
    try {
      const sel = selector.trim();
      const r = await check({ data: { domain: d, ...(sel ? { selector: sel } : {}) } });
      setResult(r);
    } catch (e: any) {
      setError(e?.message ?? "Couldn't check that domain. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-5 text-primary" />
        <h2 className="font-semibold">Domain setup &amp; deliverability</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        For your cold emails to land in the inbox (not spam), your sending domain needs
        three DNS records: <strong>SPF</strong>, <strong>DKIM</strong> and <strong>DMARC</strong>.
        Check yours below.
      </p>

      {/* Checker */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") run(); }}
            placeholder="yourdomain.com"
            className="pl-9"
          />
        </div>
        <Button onClick={run} disabled={loading || !domain.trim()} className="gradient-primary text-white">
          {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Search className="mr-2 size-4" />}
          Check my domain
        </Button>
      </div>

      <div className="mt-2">
        <Input
          value={selector}
          onChange={(e) => setSelector(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") run(); }}
          placeholder="DKIM selector (optional, e.g. google or lark2606191055)"
          className="h-9 text-sm"
        />
        <p className="mt-1 text-[11px] text-muted-foreground">
          Some providers (e.g. Lark/Feishu, custom setups) use a non-standard DKIM selector we
          can't auto-detect. If DKIM shows "Missing" but you've set it up, enter your selector here
          (the part before <code>._domainkey</code> in your provider's DKIM record) and check again.
        </p>
      </div>

      {error && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-destructive">
          <AlertTriangle className="size-4" /> {error}
        </p>
      )}

      {/* Results */}
      {result && (
        <div className="mt-4 space-y-2">
          <RecordRow
            label="SPF"
            ok={result.spf.ok}
            desc="Authorizes which servers can send mail for your domain"
            value={result.spf.value}
          />
          <RecordRow
            label="DKIM"
            ok={result.dkim.ok}
            desc={result.dkim.selector ? `Detected (selector: ${result.dkim.selector})` : "Cryptographically signs your mail"}
            value={result.dkim.ok ? "Found" : null}
            warnIfMissing="Not detected at common selectors — if your provider uses a custom DKIM selector, verify it in your provider's admin."
          />
          <RecordRow
            label="DMARC"
            ok={result.dmarc.ok}
            desc={result.dmarc.policy ? `Policy: p=${result.dmarc.policy}` : "Tells receivers what to do with failed mail"}
            value={result.dmarc.value}
          />
          <RecordRow
            label="MX"
            ok={result.mx.ok}
            desc="Mail server records"
            value={result.mx.hosts.join(", ") || null}
          />

          <div className={`mt-3 rounded-xl border p-3 text-sm ${result.score >= 3 ? "border-success/40 bg-success/5" : "border-amber-500/40 bg-amber-500/5"}`}>
            {result.score >= 3 ? (
              <span className="flex items-center gap-1.5 font-medium text-success">
                <CheckCircle2 className="size-4" /> {result.domain} is well-authenticated. You're good to send.
              </span>
            ) : (
              <span className="flex items-center gap-1.5 font-medium text-amber-600">
                <AlertTriangle className="size-4" /> {result.domain} is missing key records. Follow the steps below before sending — otherwise your emails may land in spam.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Inbox placement / spam-rate monitoring via Google Postmaster Tools */}
      <Card className="mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Gauge className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <div className="font-semibold">Track your spam rate &amp; reputation</div>
            <p className="text-xs text-muted-foreground">
              DNS records prove your domain is set up — but only Gmail can tell you how often your
              mail actually lands in spam. Add {domain.trim() ? <strong>{domain.trim()}</strong> : "your sending domain"} to
              Google Postmaster Tools (free) to see your spam rate, domain &amp; IP reputation, and
              authentication pass rates. One-time setup: add the domain there and verify it.
            </p>
          </div>
        </div>
        <Button
          asChild
          variant="outline"
          className="shrink-0"
        >
          <a
            href="https://postmaster.google.com/managedomains"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Google Postmaster
            <ExternalLink className="ml-2 size-4" />
          </a>
        </Button>
      </Card>

      {/* How-to */}
      <Accordion type="single" collapsible className="mt-4">
        <AccordionItem value="how">
          <AccordionTrigger className="text-sm">How do I set these up?</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-4 text-sm text-muted-foreground">
              <p>
                You add these as DNS records where your domain is registered (e.g. GoDaddy,
                Namecheap, Cloudflare, Spaceship). Most email providers (Google Workspace,
                Microsoft 365, Zoho, etc.) give you the exact values in their admin panel —
                copy them into your DNS, then re-check above.
              </p>

              <Step n={1} title="SPF (TXT record)">
                Add one TXT record on your root domain authorizing your email provider.
                Example for Google Workspace:
                <Code>v=spf1 include:_spf.google.com ~all</Code>
                Use your provider's exact <code>include:</code> value (Microsoft 365:
                <code> include:spf.protection.outlook.com</code>, Zoho:
                <code> include:zoho.com</code>). Only <strong>one</strong> SPF record per domain.
              </Step>

              <Step n={2} title="DKIM (TXT/CNAME record)">
                Turn on DKIM in your email provider's admin (Gmail: Admin Console → Apps → Gmail →
                Authenticate email; Outlook: Microsoft 365 Defender → Email authentication).
                It gives you a <strong>selector</strong> and a record value — add it to your DNS,
                then click "Authenticate / Start". This signs every email so receivers know it's
                really from you.
              </Step>

              <Step n={3} title="DMARC (TXT record)">
                Add a TXT record on the host <code>_dmarc.yourdomain.com</code>. Start safe:
                <Code>v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com; fo=1</Code>
                Keep <code>p=none</code> for a few weeks while you watch the reports, then move to
                <code> p=quarantine</code> and eventually <code>p=reject</code> for full protection.
              </Step>

              <p className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                DNS changes can take a few minutes to a few hours to take effect. Re-run the check
                above until all three turn green.
              </p>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

function RecordRow({
  label, ok, desc, value, warnIfMissing,
}: { label: string; ok: boolean; desc: string; value: string | null; warnIfMissing?: string }) {
  return (
    <Card className="flex items-start gap-3 p-3">
      {ok ? (
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
      ) : (
        <XCircle className="mt-0.5 size-5 shrink-0 text-amber-600" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{label}</span>
          <span className={`text-xs font-medium ${ok ? "text-success" : "text-amber-600"}`}>
            {ok ? "Found" : "Missing"}
          </span>
        </div>
        <div className="text-xs text-muted-foreground">{desc}</div>
        {value && (
          <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground" title={value}>
            {value}
          </div>
        )}
        {!ok && warnIfMissing && (
          <div className="mt-1 text-[11px] text-amber-600">{warnIfMissing}</div>
        )}
      </div>
    </Card>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
        <span className="grid size-5 place-items-center rounded-full gradient-primary text-[11px] font-bold text-white">{n}</span>
        {title}
      </div>
      <div className="pl-7 leading-relaxed">{children}</div>
    </div>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <div className="my-1.5 break-all rounded-md bg-muted px-2 py-1.5 font-mono text-[11px] text-foreground">
      {children}
    </div>
  );
}
