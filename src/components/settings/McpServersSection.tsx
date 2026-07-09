import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  addMcpServer,
  listMcpServers,
  deleteMcpServer,
  toggleMcpServer,
  testMcpServer,
} from "@/lib/mcp.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CheckCircle2, AlertTriangle, Loader2, Plus, Trash2, RefreshCw, Server } from "lucide-react";

type McpTool = { name: string; description?: string | null };
type McpServer = {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  status: "ok" | "error" | "unchecked";
  tools: McpTool[];
  last_error: string | null;
  last_checked_at: string | null;
};

function StatusBadge({ status }: { status: McpServer["status"] }) {
  if (status === "ok")
    return (
      <Badge variant="secondary" className="gap-1 text-success">
        <CheckCircle2 className="size-3" /> Connected
      </Badge>
    );
  if (status === "error")
    return (
      <Badge variant="outline" className="gap-1 text-destructive">
        <AlertTriangle className="size-3" /> Error
      </Badge>
    );
  return <Badge variant="outline" className="text-muted-foreground">Not checked</Badge>;
}

export function McpServersSection() {
  const callAdd = useServerFn(addMcpServer);
  const callList = useServerFn(listMcpServers);
  const callDelete = useServerFn(deleteMcpServer);
  const callToggle = useServerFn(toggleMcpServer);
  const callTest = useServerFn(testMcpServer);

  const [servers, setServers] = useState<McpServer[] | null>(null);
  const [form, setForm] = useState({ name: "", url: "", token: "" });
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      setServers((await callList()) as McpServer[]);
    } catch {
      setServers([]);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const add = async () => {
    if (!form.name.trim() || !form.url.trim()) return toast.error("Name and URL are required");
    setAdding(true);
    try {
      const row = (await callAdd({ data: { name: form.name, url: form.url, token: form.token } })) as McpServer;
      setServers((prev) => [...(prev ?? []), row]);
      setForm({ name: "", url: "", token: "" });
      if (row.status === "ok") toast.success(`Connected — ${row.tools.length} tool(s) found`);
      else toast.error(`Added, but couldn't connect: ${row.last_error ?? "unknown error"}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add server");
    } finally {
      setAdding(false);
    }
  };

  const test = async (id: string) => {
    setBusyId(id);
    try {
      const res = (await callTest({ data: { id } })) as { status: McpServer["status"]; tools: McpTool[]; last_error: string | null };
      setServers((prev) => prev?.map((s) => (s.id === id ? { ...s, ...res } : s)) ?? null);
      if (res.status === "ok") toast.success(`Connected — ${res.tools.length} tool(s)`);
      else toast.error(res.last_error ?? "Connection failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Test failed");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = async (id: string, enabled: boolean) => {
    setServers((prev) => prev?.map((s) => (s.id === id ? { ...s, enabled } : s)) ?? null);
    try {
      await callToggle({ data: { id, enabled } });
    } catch {
      setServers((prev) => prev?.map((s) => (s.id === id ? { ...s, enabled: !enabled } : s)) ?? null);
      toast.error("Failed to update");
    }
  };

  const remove = async (id: string) => {
    setBusyId(id);
    try {
      await callDelete({ data: { id } });
      setServers((prev) => prev?.filter((s) => s.id !== id) ?? null);
      toast.success("Server removed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-start gap-3">
        <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <Server className="size-5" />
        </div>
        <div>
          <h3 className="font-semibold">MCP Servers</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect remote MCP servers so the campaign agent can use their tools while it builds your
            campaign. Remote (HTTPS) servers only — local servers aren't supported.
          </p>
        </div>
      </div>

      {/* Add form */}
      <div className="mt-5 grid gap-3 rounded-xl border bg-card/40 p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="mcp-name">Name</Label>
          <Input id="mcp-name" name="mcp-name" autoComplete="off" data-1p-ignore data-lpignore="true" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="My MCP server" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mcp-url">Server URL</Label>
          <Input id="mcp-url" name="mcp-url" type="url" autoComplete="off" data-1p-ignore data-lpignore="true" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://mcp.example.com/mcp" />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="mcp-token">Auth token (optional)</Label>
          <Input id="mcp-token" name="mcp-token" type="password" autoComplete="new-password" data-1p-ignore data-lpignore="true" value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} placeholder="Bearer token, if the server needs one" />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <Button onClick={add} disabled={adding} className="gradient-primary text-white">
            {adding ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
            Add server
          </Button>
        </div>
      </div>

      {/* List */}
      <div className="mt-4 space-y-3">
        {!servers ? (
          <div className="py-6 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-primary" />
          </div>
        ) : servers.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No MCP servers yet.</p>
        ) : (
          servers.map((s) => (
            <div key={s.id} className="rounded-xl border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{s.name}</span>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{s.url}</p>
                  {s.status === "ok" && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {s.tools.length} tool{s.tools.length === 1 ? "" : "s"}
                      {s.tools.length > 0 && `: ${s.tools.slice(0, 6).map((t) => t.name).join(", ")}${s.tools.length > 6 ? "…" : ""}`}
                    </p>
                  )}
                  {s.status === "error" && s.last_error && (
                    <p className="mt-1 text-xs text-destructive">{s.last_error}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Switch checked={s.enabled} onCheckedChange={(v) => toggle(s.id, v)} aria-label="Enable server" />
                  <Button variant="outline" size="icon" className="size-8" onClick={() => test(s.id)} disabled={busyId === s.id} title="Test connection">
                    {busyId === s.id ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                  </Button>
                  <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => remove(s.id)} disabled={busyId === s.id} title="Remove">
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
