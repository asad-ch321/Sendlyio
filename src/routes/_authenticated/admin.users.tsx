import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listUsers, setUserRole, inviteUser, grantUserPlan } from "@/lib/admin.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { useState } from "react";

type Role = "admin" | "moderator" | "user";
type PlanId = "free" | "trial" | "starter" | "growth" | "agency";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminUsersPage,
});

function currentRole(roles: string[]): Role {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("moderator")) return "moderator";
  return "user";
}

function AdminUsersPage() {
  const fetchUsers = useServerFn(listUsers);
  const setRole = useServerFn(setUserRole);
  const invite = useServerFn(inviteUser);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => fetchUsers(),
  });

  const roleMutation = useMutation({
    mutationFn: (args: { userId: string; role: Role }) => setRole({ data: args }),
    onSuccess: () => {
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
      qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed to update role"),
  });

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("user");

  const inviteMutation = useMutation({
    mutationFn: () => invite({ data: { email: inviteEmail, role: inviteRole } }),
    onSuccess: (res) => {
      toast.success(res.invited ? `Invite sent to ${inviteEmail}` : `Role assigned to ${inviteEmail}`);
      setInviteOpen(false);
      setInviteEmail("");
      setInviteRole("user");
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
      qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed to invite"),
  });

  const grantPlan = useServerFn(grantUserPlan);
  const [planTarget, setPlanTarget] = useState<{ id: string; email: string | null; plan: string } | null>(null);
  const [planChoice, setPlanChoice] = useState<PlanId>("starter");
  const [monthsChoice, setMonthsChoice] = useState<1 | 2 | 3 | 6 | 12>(1);
  const [extendChoice, setExtendChoice] = useState(false);

  const planMutation = useMutation({
    mutationFn: () =>
      grantPlan({
        data: {
          userId: planTarget!.id,
          planId: planChoice,
          months: monthsChoice,
          extend: extendChoice,
        },
      }),
    onSuccess: () => {
      toast.success(`Plan updated for ${planTarget?.email ?? "user"}`);
      setPlanTarget(null);
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed to update plan"),
  });



  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Usage columns reflect each user's current billing period. Credits is the remaining balance.
        </p>
        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogTrigger asChild>
            <Button><UserPlus className="size-4 mr-1" /> Invite user</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Invite user</DialogTitle>
              <DialogDescription>
                An invitation email will be sent. If the user already exists, the role will just be assigned.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div>
                <Label htmlFor="invite-email">Email</Label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="person@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
              </div>
              <div>
                <Label>Role</Label>
                <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as Role)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">User</SelectItem>
                    <SelectItem value="moderator">Moderator</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
              <Button
                disabled={!inviteEmail.trim() || inviteMutation.isPending}
                onClick={() => inviteMutation.mutate()}
              >
                {inviteMutation.isPending && <Loader2 className="size-4 mr-1 animate-spin" />}
                Send invite
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : !data || data.length === 0 ? (
        <Card><CardContent className="py-16 text-center text-muted-foreground">No users yet.</CardContent></Card>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/30">
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-4 py-2 font-medium">Signed up</th>
                  <th className="px-4 py-2 font-medium">Plan</th>
                  <th className="px-4 py-2 font-medium text-right" title="Emails sent this period">Sent</th>
                  <th className="px-4 py-2 font-medium text-right" title="Leads imported this period">Leads</th>
                  <th className="px-4 py-2 font-medium text-right" title="AI generations this period">AI gens</th>
                  <th className="px-4 py-2 font-medium text-right" title="Email verifications this period">Verif.</th>
                  <th className="px-4 py-2 font-medium text-right" title="Remaining credit balance">Credits</th>
                  <th className="px-4 py-2 font-medium">Onboarded</th>
                  <th className="px-4 py-2 font-medium">Role</th>
                </tr>
              </thead>
              <tbody>
                {data.map((u) => {
                  const role = currentRole(u.roles);
                  return (
                    <tr key={u.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium">{u.email ?? "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                        {format(new Date(u.created_at), "MMM d, yyyy")}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{u.plan}</Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => {
                              setPlanTarget({ id: u.id, email: u.email, plan: u.plan });
                              setPlanChoice((u.plan === "free" ? "starter" : (u.plan as PlanId)));
                              setMonthsChoice(1);
                              setExtendChoice(false);
                            }}
                          >
                            Grant
                          </Button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{u.usage.sends.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{u.usage.leads.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{u.usage.aiGens.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{u.usage.verifications.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium">{u.credits.toLocaleString()}</td>
                      <td className="px-4 py-3 text-xs">{u.onboarded ? "Yes" : "No"}</td>
                      <td className="px-4 py-3">
                        <Select
                          value={role}
                          disabled={roleMutation.isPending}
                          onValueChange={(v) => {
                            const next = v as Role;
                            if (next === role) return;
                            if (role === "admin" && next !== "admin") {
                              if (!confirm(`Remove admin role from ${u.email}?`)) return;
                            }
                            roleMutation.mutate({ userId: u.id, role: next });
                          }}
                        >
                          <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="user">User</SelectItem>
                            <SelectItem value="moderator">Moderator</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={planTarget !== null} onOpenChange={(o) => !o && setPlanTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grant plan</DialogTitle>
            <DialogDescription>
              Assign a paid plan to {planTarget?.email ?? "this user"}. This bypasses Paddle billing and is for comps / manual upgrades.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Plan</Label>
              <Select value={planChoice} onValueChange={(v) => setPlanChoice(v as PlanId)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="starter">Starter</SelectItem>
                  <SelectItem value="growth">Growth</SelectItem>
                  <SelectItem value="agency">Agency</SelectItem>
                  <SelectItem value="trial">Trial</SelectItem>
                  <SelectItem value="free">Free (downgrade)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Duration (months)</Label>
              <Select value={String(monthsChoice)} onValueChange={(v) => setMonthsChoice(Number(v) as 1 | 2 | 3 | 6 | 12)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 month</SelectItem>
                  <SelectItem value="2">2 months</SelectItem>
                  <SelectItem value="3">3 months</SelectItem>
                  <SelectItem value="6">6 months</SelectItem>
                  <SelectItem value="12">12 months</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={extendChoice}
                onChange={(e) => setExtendChoice(e.target.checked)}
              />
              Extend from current period end (instead of starting today)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanTarget(null)} disabled={planMutation.isPending}>
              Cancel
            </Button>
            <Button onClick={() => planMutation.mutate()} disabled={planMutation.isPending}>
              {planMutation.isPending ? <Loader2 className="size-4 animate-spin mr-1" /> : null}
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
