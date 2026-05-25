import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import {
  adminSendBroadcast,
  listAdminBroadcasts,
  adminSearchUsers,
} from "@/lib/notifications.functions";
import { Loader2, Send } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/admin/notifications")({
  component: AdminNotificationsPage,
});

type Target = "all" | "user" | "plan";

function AdminNotificationsPage() {
  const qc = useQueryClient();
  const send = useServerFn(adminSendBroadcast);
  const listFn = useServerFn(listAdminBroadcasts);
  const searchFn = useServerFn(adminSearchUsers);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [severity, setSeverity] = useState<"info" | "success" | "warning" | "error">("info");
  const [target, setTarget] = useState<Target>("all");
  const [plan, setPlan] = useState("starter");
  const [userQuery, setUserQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<{ id: string; email: string } | null>(null);
  const [userResults, setUserResults] = useState<{ id: string; email: string }[]>([]);
  const [sending, setSending] = useState(false);

  const { data: history } = useQuery({
    queryKey: ["admin-broadcasts"],
    queryFn: () => listFn(),
  });

  const handleSearch = async (q: string) => {
    setUserQuery(q);
    setSelectedUser(null);
    if (q.length < 2) {
      setUserResults([]);
      return;
    }
    try {
      const res = await searchFn({ data: { q } });
      setUserResults(res.items.filter((u: any) => !!u.email).map((u: any) => ({ id: u.id as string, email: u.email as string })));
    } catch {
      setUserResults([]);
    }
  };

  const handleSend = async () => {
    if (!title.trim()) {
      toast.error("Title required");
      return;
    }
    if (target === "user" && !selectedUser) {
      toast.error("Select a user");
      return;
    }
    setSending(true);
    try {
      const res = await send({
        data: {
          title: title.trim(),
          body: body.trim() || null,
          link: link.trim() || null,
          severity,
          target_type: target,
          target_value: target === "user" ? selectedUser!.id : target === "plan" ? plan : null,
        },
      });
      if (!res.ok) {
        toast.error(res.error || "Failed to send");
      } else {
        toast.success(`Notification sent to ${res.recipients_count} user(s)`);
        setTitle("");
        setBody("");
        setLink("");
        setSelectedUser(null);
        setUserQuery("");
        qc.invalidateQueries({ queryKey: ["admin-broadcasts"] });
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to send");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Send notification</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="New feature: AI replies" />
          </div>
          <div className="space-y-2">
            <Label>Message</Label>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={4} placeholder="Details for the user" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Link (optional)</Label>
              <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/campaigns" />
            </div>
            <div className="space-y-2">
              <Label>Severity</Label>
              <Select value={severity} onValueChange={(v) => setSeverity(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="info">Info</SelectItem>
                  <SelectItem value="success">Success</SelectItem>
                  <SelectItem value="warning">Warning</SelectItem>
                  <SelectItem value="error">Error</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Audience</Label>
            <RadioGroup value={target} onValueChange={(v) => setTarget(v as Target)} className="flex gap-4">
              <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="all" /> All users</label>
              <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="user" /> Specific user</label>
              <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="plan" /> By plan</label>
            </RadioGroup>
          </div>
          {target === "user" && (
            <div className="space-y-2">
              <Label>Search user by email</Label>
              <Input value={userQuery} onChange={(e) => handleSearch(e.target.value)} placeholder="user@example.com" />
              {selectedUser ? (
                <div className="text-xs text-muted-foreground">Selected: <span className="font-mono">{selectedUser.email}</span></div>
              ) : userResults.length > 0 ? (
                <ul className="rounded-md border border-border bg-card divide-y divide-border">
                  {userResults.map((u) => (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => { setSelectedUser(u); setUserResults([]); setUserQuery(u.email); }}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
                      >
                        {u.email}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
          {target === "plan" && (
            <div className="space-y-2">
              <Label>Plan</Label>
              <Select value={plan} onValueChange={setPlan}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="beta">Beta</SelectItem>
                  <SelectItem value="starter">Starter</SelectItem>
                  <SelectItem value="growth">Growth</SelectItem>
                  <SelectItem value="agency">Agency</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <Button onClick={handleSend} disabled={sending} className="w-full gradient-primary text-white">
            {sending ? <Loader2 className="size-4 animate-spin" /> : <><Send className="size-4 mr-2" /> Send notification</>}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          {!history ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : history.items.length === 0 ? (
            <div className="text-sm text-muted-foreground">No broadcasts yet.</div>
          ) : (
            <ul className="space-y-3">
              {history.items.map((b: any) => (
                <li key={b.id} className="rounded-md border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{b.title}</span>
                    <Badge variant="outline" className="capitalize text-xs">{b.severity}</Badge>
                  </div>
                  {b.body && <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{b.body}</p>}
                  <div className="mt-2 flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                    <span>{b.target_type}{b.target_value ? `: ${b.target_value}` : ""}</span>
                    <span>•</span>
                    <span>{b.recipients_count} recipient(s)</span>
                    <span>•</span>
                    <span>{formatDistanceToNow(new Date(b.created_at), { addSuffix: true })}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
