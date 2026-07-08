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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Loader2, Send, Slack as SlackIcon } from "lucide-react";

type Conn =
  | { connected: false }
  | { connected: true; team_name: string | null; channel_name: string | null; enabled: boolean; events: string[] };

const EVENT_OPTIONS: { key: string; label: string; desc: string }[] = [
  { key: "reply", label: "New replies", desc: "Someone replies to a campaign email." },
  { key: "inbox_health", label: "Inbox health", desc: "Deliverability warnings and inbox issues." },
  { key: "billing", label: "Billing", desc: "Payments, plan changes, and credit updates." },
];

export function ConnectionsSection() {
  const callStart = useServerFn(startSlackOAuth);
  const callStatus = useServerFn(getSlackConnection);
  const callDisconnect = useServerFn(disconnectSlack);
  const callPrefs = useServerFn(updateSlackPrefs);
  const callTest = useServerFn(sendSlackTest);

  const [conn, setConn] = useState<Conn | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const s = (await callStatus()) as Conn;
      setConn(s);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load Slack status");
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
      window.location.href = url; // hand off to Slack's authorize screen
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
    setConn({ ...conn, enabled: next }); // optimistic
    try {
      await callPrefs({ data: { enabled: next } });
    } catch (e) {
      setConn({ ...conn, enabled: !next }); // revert
      toast.error(e instanceof Error ? e.message : "Failed to update");
    }
  };

  const toggleEvent = async (key: string, on: boolean) => {
    if (!conn?.connected) return;
    const next = on ? [...new Set([...conn.events, key])] : conn.events.filter((e) => e !== key);
    setConn({ ...conn, events: next }); // optimistic
    try {
      await callPrefs({ data: { events: next as any } });
    } catch (e) {
      setConn({ ...conn, events: conn.events }); // revert
      toast.error(e instanceof Error ? e.message : "Failed to update");
    }
  };

  if (!conn) {
    return (
      <div className="glass rounded-2xl p-12 text-center">
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Connections</h2>
        <p className="text-sm text-muted-foreground">
          Connect the tools you already use. Your accounts, your data — Sendlyio just plugs in.
        </p>
      </div>

      <div className="glass rounded-2xl p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <SlackIcon className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold">Slack</h3>
                {conn.connected ? (
                  <Badge variant="secondary" className="gap-1 text-success">
                    <CheckCircle2 className="size-3" /> Connected
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Get real-time alerts for replies, inbox health, and billing right in your channel.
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
              {connecting && <Loader2 className="mr-2 size-4 animate-spin" />}Add to Slack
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
              {EVENT_OPTIONS.map((opt) => (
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
    </div>
  );
}
