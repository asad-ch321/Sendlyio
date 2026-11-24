import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  startSlackOAuth,
  getSlackConnection,
  disconnectSlack,
  updateSlackPrefs,
  sendSlackTest,
} from "@/lib/slack.functions";
import {
  startHubspotOAuth,
  getHubspotConnection,
  disconnectHubspot,
  updateHubspotPrefs,
  testHubspot,
} from "@/lib/hubspot.functions";
import {
  startCalendlyOAuth,
  getCalendlyConnection,
  disconnectCalendly,
  updateCalendlyPrefs,
  testCalendly,
} from "@/lib/calendly.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { McpServersSection } from "@/components/settings/McpServersSection";

/** Official multi-color Slack mark (brand asset). */
function SlackLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 122.8 122.8" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <path d="M25.8 77.6c0 7.1-5.8 12.9-12.9 12.9S0 84.7 0 77.6s5.8-12.9 12.9-12.9h12.9v12.9zm6.5 0c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9v32.3c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V77.6z" fill="#E01E5A" />
      <path d="M45.2 25.8c-7.1 0-12.9-5.8-12.9-12.9S38.1 0 45.2 0s12.9 5.8 12.9 12.9v12.9H45.2zm0 6.5c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H12.9C5.8 58.1 0 52.3 0 45.2s5.8-12.9 12.9-12.9h32.3z" fill="#36C5F0" />
      <path d="M97 45.2c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9-5.8 12.9-12.9 12.9H97V45.2zm-6.5 0c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V12.9C64.7 5.8 70.5 0 77.6 0s12.9 5.8 12.9 12.9v32.3z" fill="#2EB67D" />
      <path d="M77.6 97c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9-12.9-5.8-12.9-12.9V97h12.9zm0-6.5c-7.1 0-12.9-5.8-12.9-12.9s5.8-12.9 12.9-12.9h32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H77.6z" fill="#ECB22E" />
    </svg>
  );
}

/** Official HubSpot sprocket mark (brand asset). */
function HubspotLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="#FF7A59"
        d="M18.164 7.93V5.084a2.198 2.198 0 0 0 1.267-1.978v-.067A2.2 2.2 0 0 0 17.238.845h-.067a2.2 2.2 0 0 0-2.193 2.194v.067a2.196 2.196 0 0 0 1.252 1.973l.013.006v2.852a6.22 6.22 0 0 0-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 1 0 3.3 6.95l-.006.096 7.697 5.99a6.176 6.176 0 0 0-1.037 3.446c0 1.322.416 2.546 1.125 3.55l-.013-.019-2.34 2.34a1.995 1.995 0 0 0-.577-.093h-.002a2.033 2.033 0 1 0 2.036 2.033v-.001c0-.204-.031-.4-.088-.586l.004.014 2.31-2.31a6.229 6.229 0 1 0 4.482-11.202l-.058-.006zm-1.078 9.293a3.196 3.196 0 1 1 .001-6.392 3.196 3.196 0 0 1 0 6.392z"
      />
    </svg>
  );
}

/** Official Calendly mark (brand asset). */
function CalendlyLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="#006BFF"
        d="M19.655 14.262c.281 0 .557.023.828.064 0 .005-.005.01-.005.014-.105.267-.234.534-.381.786l-1.219 2.106c-1.112 1.936-3.177 3.127-5.411 3.127h-2.432c-2.23 0-4.294-1.191-5.412-3.127l-1.218-2.106a6.251 6.251 0 0 1 0-6.252l1.218-2.106C6.736 4.832 8.8 3.641 11.035 3.641h2.432c2.23 0 4.294 1.191 5.411 3.127l1.219 2.106c.147.252.271.519.381.786 0 .004.005.009.005.014-.267.041-.543.064-.828.064-1.816 0-2.501-.607-3.291-1.306-.764-.676-1.711-1.517-3.44-1.517h-1.029c-1.251 0-2.387.455-3.2 1.278-.796.805-1.233 1.904-1.233 3.099v1.411c0 1.196.437 2.295 1.233 3.099.813.823 1.949 1.278 3.2 1.278h1.034c1.729 0 2.676-.841 3.439-1.517.791-.703 1.471-1.306 3.287-1.301Zm.005-3.237c.399 0 .794-.036 1.179-.11-.002-.004-.002-.01-.002-.014-.073-.414-.193-.823-.349-1.218.731-.12 1.407-.396 1.986-.819 0-.004-.005-.013-.005-.018-.331-1.085-.832-2.101-1.489-3.03-.649-.915-1.435-1.719-2.331-2.395-1.867-1.398-4.088-2.138-6.428-2.138-1.448 0-2.855.28-4.175.841-1.273.543-2.423 1.315-3.407 2.299S2.878 6.552 2.341 7.83c-.557 1.324-.842 2.726-.842 4.175 0 1.448.281 2.855.842 4.174.542 1.274 1.314 2.423 2.298 3.407s2.129 1.761 3.407 2.299c1.324.556 2.727.841 4.175.841 2.34 0 4.561-.74 6.428-2.137a10.815 10.815 0 0 0 2.331-2.396c.652-.929 1.158-1.949 1.489-3.03 0-.004.005-.014.005-.018-.579-.423-1.255-.699-1.986-.819.161-.395.276-.804.349-1.218.005-.009.005-.014.005-.023.869.166 1.692.506 2.404 1.035.685.505.552 1.075.446 1.416C22.184 20.437 17.619 24 12.221 24c-6.625 0-12-5.375-12-12s5.37-12 12-12c5.398 0 9.963 3.563 11.471 8.464.106.341.239.915-.446 1.421-.717.529-1.535.873-2.404 1.034.128.716.128 1.45 0 2.166-.387-.074-.782-.11-1.182-.11-4.184 0-3.968 2.823-6.736 2.823h-1.029c-1.899 0-3.15-1.357-3.15-3.095v-1.411c0-1.738 1.251-3.094 3.15-3.094h1.034c2.768 0 2.552 2.823 6.731 2.827Z"
      />
    </svg>
  );
}

// ── Slack card ──────────────────────────────────────────────────────────────

type SlackConn =
  | { connected: false }
  | { connected: true; team_name: string | null; channel_name: string | null; enabled: boolean; events: string[] };

const SLACK_EVENTS: { key: string; label: string; desc: string }[] = [
  { key: "reply", label: "New replies", desc: "Someone replies to a campaign email." },
  { key: "inbox_health", label: "Inbox health", desc: "Deliverability warnings and inbox issues." },
  { key: "billing", label: "Billing", desc: "Payments, plan changes, and credit updates." },
];

function SlackCard() {
  const callStart = useServerFn(startSlackOAuth);
  const callStatus = useServerFn(getSlackConnection);
  const callDisconnect = useServerFn(disconnectSlack);
  const callPrefs = useServerFn(updateSlackPrefs);
  const callTest = useServerFn(sendSlackTest);

  const [conn, setConn] = useState<SlackConn | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setConn((await callStatus()) as SlackConn);
    } catch {
      setConn({ connected: false });
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setConnecting(true);
    try {
      const { url } = await callStart();
      window.location.href = url;
    } catch (e) {
      setConnecting(false);
      toast.error(e instanceof Error ? e.message : "Could not start Slack connection");
    }
  };
  const disconnect = async () => {
    setBusy(true);
    try {
      await callDisconnect();
      toast.success("Slack disconnected");
      setConn({ connected: false });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to disconnect");
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    try {
      await callTest();
      toast.success("Test message sent — check your Slack channel");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Test failed");
    } finally {
      setBusy(false);
    }
  };
  const toggleEnabled = async (next: boolean) => {
    if (!conn?.connected) return;
    setConn({ ...conn, enabled: next });
    try {
      await callPrefs({ data: { enabled: next } });
    } catch {
      setConn({ ...conn, enabled: !next });
      toast.error("Failed to update");
    }
  };
  const toggleEvent = async (key: string, on: boolean) => {
    if (!conn?.connected) return;
    const next = on ? [...new Set([...conn.events, key])] : conn.events.filter((e) => e !== key);
    const prev = conn.events;
    setConn({ ...conn, events: next });
    try {
      await callPrefs({ data: { events: next as any } });
    } catch {
      setConn({ ...conn, events: prev });
      toast.error("Failed to update");
    }
  };

  if (!conn) {
    return (
      <div className="glass rounded-2xl p-8 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-white ring-1 ring-border">
            <SlackLogo className="size-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">Slack</h3>
              {conn.connected && (
                <Badge variant="secondary" className="gap-1 text-success">
                  <CheckCircle2 className="size-3" /> Connected
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Real-time alerts for replies, inbox health, and billing right in your channel.
            </p>
            {conn.connected && (conn.team_name || conn.channel_name) && (
              <p className="mt-1 text-xs text-muted-foreground">
                {conn.team_name ? <span className="font-medium">{conn.team_name}</span> : null}
                {conn.channel_name ? <> · #{conn.channel_name}</> : null}
              </p>
            )}
          </div>
        </div>
        {!conn.connected && (
          <Button onClick={connect} disabled={connecting} className="gradient-primary text-white shrink-0">
            {connecting && <Loader2 className="mr-2 size-4 animate-spin" />}Connect
          </Button>
        )}
      </div>

      {conn.connected && (
        <div className="mt-5 space-y-5 border-t pt-5">
          <div className="flex items-center justify-between">
            <div>
              <Label>Slack notifications</Label>
              <p className="text-xs text-muted-foreground">Master switch for all Slack alerts.</p>
            </div>
            <Switch checked={conn.enabled} onCheckedChange={toggleEnabled} aria-label="Toggle Slack notifications" />
          </div>
          <div className="space-y-3">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">Send to Slack for</Label>
            {SLACK_EVENTS.map((opt) => (
              <div key={opt.key} className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">{opt.label}</p>
                  <p className="text-xs text-muted-foreground">{opt.desc}</p>
                </div>
                <Switch
                  checked={conn.events.includes(opt.key)}
                  disabled={!conn.enabled}
                  onCheckedChange={(v) => toggleEvent(opt.key, v)}
                  aria-label={`Toggle ${opt.label} to Slack`}
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={test} disabled={busy}>
              {busy ? <Loader2 className="mr-2 size-3 animate-spin" /> : <Send className="mr-2 size-3" />}
              Send test message
            </Button>
            <Button variant="ghost" size="sm" onClick={disconnect} disabled={busy} className="text-destructive hover:text-destructive">
              Disconnect
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── HubSpot card ─────────────────────────────────────────────────────────────

type HubspotConn =
  | { connected: false }
  | {
      connected: true;
      portal_id: string | null;
      enabled: boolean;
      sync_categories: string[];
      create_deals: boolean;
    };

const HUBSPOT_CATEGORIES: { key: string; label: string; desc: string }[] = [
  { key: "interested", label: "Interested replies", desc: "Positive replies — wants a call, pricing, more info." },
  { key: "question", label: "Questions", desc: "Prospect asks something before deciding." },
  { key: "not_interested", label: "Not interested", desc: "Polite no — still worth logging in the CRM." },
];

function HubspotCard() {
  const callStart = useServerFn(startHubspotOAuth);
  const callStatus = useServerFn(getHubspotConnection);
  const callDisconnect = useServerFn(disconnectHubspot);
  const callPrefs = useServerFn(updateHubspotPrefs);
  const callTest = useServerFn(testHubspot);

  const [conn, setConn] = useState<HubspotConn | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setConn((await callStatus()) as HubspotConn);
    } catch {
      setConn({ connected: false });
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setConnecting(true);
    try {
      const { url } = await callStart();
      window.location.href = url;
    } catch (e) {
      setConnecting(false);
      toast.error(e instanceof Error ? e.message : "Could not start HubSpot connection");
    }
  };
  const disconnect = async () => {
    setBusy(true);
    try {
      await callDisconnect();
      toast.success("HubSpot disconnected");
      setConn({ connected: false });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to disconnect");
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    try {
      await callTest();
      toast.success("HubSpot connection is working");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Test failed");
    } finally {
      setBusy(false);
    }
  };
  const toggleEnabled = async (next: boolean) => {
    if (!conn?.connected) return;
    setConn({ ...conn, enabled: next });
    try {
      await callPrefs({ data: { enabled: next } });
    } catch {
      setConn({ ...conn, enabled: !next });
      toast.error("Failed to update");
    }
  };
  const toggleCategory = async (key: string, on: boolean) => {
    if (!conn?.connected) return;
    const next = on
      ? [...new Set([...conn.sync_categories, key])]
      : conn.sync_categories.filter((c) => c !== key);
    const prev = conn.sync_categories;
    setConn({ ...conn, sync_categories: next });
    try {
      await callPrefs({ data: { sync_categories: next as any } });
    } catch {
      setConn({ ...conn, sync_categories: prev });
      toast.error("Failed to update");
    }
  };
  const toggleDeals = async (next: boolean) => {
    if (!conn?.connected) return;
    setConn({ ...conn, create_deals: next });
    try {
      await callPrefs({ data: { create_deals: next } });
    } catch {
      setConn({ ...conn, create_deals: !next });
      toast.error("Failed to update");
    }
  };

  if (!conn) {
    return (
      <div className="glass rounded-2xl p-8 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-white ring-1 ring-border">
            <HubspotLogo className="size-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">HubSpot</h3>
              {conn.connected && (
                <Badge variant="secondary" className="gap-1 text-success">
                  <CheckCircle2 className="size-3" /> Connected
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Auto-create contacts and log replies in your CRM when prospects respond.
            </p>
            {conn.connected && conn.portal_id && (
              <p className="mt-1 text-xs text-muted-foreground">Portal ID: {conn.portal_id}</p>
            )}
          </div>
        </div>
        {!conn.connected && (
          <Button onClick={connect} disabled={connecting} className="gradient-primary text-white shrink-0">
            {connecting && <Loader2 className="mr-2 size-4 animate-spin" />}Connect
          </Button>
        )}
      </div>

      {conn.connected && (
        <div className="mt-5 space-y-5 border-t pt-5">
          <div className="flex items-center justify-between">
            <div>
              <Label>HubSpot sync</Label>
              <p className="text-xs text-muted-foreground">Master switch for pushing replies to HubSpot.</p>
            </div>
            <Switch checked={conn.enabled} onCheckedChange={toggleEnabled} aria-label="Toggle HubSpot sync" />
          </div>
          <div className="space-y-3">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">Sync to HubSpot for</Label>
            {HUBSPOT_CATEGORIES.map((opt) => (
              <div key={opt.key} className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">{opt.label}</p>
                  <p className="text-xs text-muted-foreground">{opt.desc}</p>
                </div>
                <Switch
                  checked={conn.sync_categories.includes(opt.key)}
                  disabled={!conn.enabled}
                  onCheckedChange={(v) => toggleCategory(opt.key, v)}
                  aria-label={`Toggle ${opt.label} to HubSpot`}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-4 border-t pt-4">
            <div>
              <p className="text-sm font-medium">Create a deal for interested replies</p>
              <p className="text-xs text-muted-foreground">Adds a deal in your default pipeline, linked to the contact.</p>
            </div>
            <Switch
              checked={conn.create_deals}
              disabled={!conn.enabled}
              onCheckedChange={toggleDeals}
              aria-label="Toggle deal creation"
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={test} disabled={busy}>
              {busy ? <Loader2 className="mr-2 size-3 animate-spin" /> : <Send className="mr-2 size-3" />}
              Test connection
            </Button>
            <Button variant="ghost" size="sm" onClick={disconnect} disabled={busy} className="text-destructive hover:text-destructive">
              Disconnect
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Calendly card ────────────────────────────────────────────────────────────

type CalendlyConn =
  | { connected: false }
  | { connected: true; enabled: boolean; webhook_active: boolean };

function CalendlyCard() {
  const callStart = useServerFn(startCalendlyOAuth);
  const callStatus = useServerFn(getCalendlyConnection);
  const callDisconnect = useServerFn(disconnectCalendly);
  const callPrefs = useServerFn(updateCalendlyPrefs);
  const callTest = useServerFn(testCalendly);

  const [conn, setConn] = useState<CalendlyConn | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setConn((await callStatus()) as CalendlyConn);
    } catch {
      setConn({ connected: false });
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setConnecting(true);
    try {
      const { url } = await callStart();
      window.location.href = url;
    } catch (e) {
      setConnecting(false);
      toast.error(e instanceof Error ? e.message : "Could not start Calendly connection");
    }
  };
  const disconnect = async () => {
    setBusy(true);
    try {
      await callDisconnect();
      toast.success("Calendly disconnected");
      setConn({ connected: false });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to disconnect");
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    try {
      await callTest();
      toast.success("Calendly connection is working");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Test failed");
    } finally {
      setBusy(false);
    }
  };
  const toggleEnabled = async (next: boolean) => {
    if (!conn?.connected) return;
    setConn({ ...conn, enabled: next });
    try {
      await callPrefs({ data: { enabled: next } });
    } catch {
      setConn({ ...conn, enabled: !next });
      toast.error("Failed to update");
    }
  };

  if (!conn) {
    return (
      <div className="glass rounded-2xl p-8 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-10 place-items-center rounded-lg bg-white ring-1 ring-border">
            <CalendlyLogo className="size-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">Calendly</h3>
              {conn.connected && (
                <Badge variant="secondary" className="gap-1 text-success">
                  <CheckCircle2 className="size-3" /> Connected
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              When a prospect books a meeting, the lead is marked hot and you get an alert (also in Slack).
            </p>
            {conn.connected && !conn.webhook_active && (
              <p className="mt-1 text-xs text-warning">
                Booking webhook didn't register — try reconnecting.
              </p>
            )}
          </div>
        </div>
        {!conn.connected && (
          <Button onClick={connect} disabled={connecting} className="gradient-primary text-white shrink-0">
            {connecting && <Loader2 className="mr-2 size-4 animate-spin" />}Connect
          </Button>
        )}
      </div>

      {conn.connected && (
        <div className="mt-5 space-y-5 border-t pt-5">
          <div className="flex items-center justify-between">
            <div>
              <Label>Booking sync</Label>
              <p className="text-xs text-muted-foreground">Mark leads hot and notify on new bookings.</p>
            </div>
            <Switch checked={conn.enabled} onCheckedChange={toggleEnabled} aria-label="Toggle Calendly booking sync" />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={test} disabled={busy}>
              {busy ? <Loader2 className="mr-2 size-3 animate-spin" /> : <Send className="mr-2 size-3" />}
              Test connection
            </Button>
            <Button variant="ghost" size="sm" onClick={disconnect} disabled={busy} className="text-destructive hover:text-destructive">
              Disconnect
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Slack, HubSpot and Calendly are hidden for now: their developer apps belong to
 * the previous owner. The code and tables stay; set this to true (and add the
 * new apps' client IDs/secrets in Vercel) to bring them back.
 */
const SHOW_CRM_CONNECTORS = false;

export function ConnectionsSection() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Connections</h2>
        <p className="text-sm text-muted-foreground">
          Connect the tools you already use. Your accounts, your data — Sendlyio just plugs in.
        </p>
      </div>
      {SHOW_CRM_CONNECTORS && (
        <>
          <SlackCard />
          <HubspotCard />
          <CalendlyCard />
        </>
      )}
      <McpServersSection />
    </div>
  );
}
