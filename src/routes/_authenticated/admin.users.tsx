import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listUsers, setUserAdmin } from "@/lib/admin.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/_admin/users")({
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const fetchUsers = useServerFn(listUsers);
  const setAdmin = useServerFn(setUserAdmin);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => fetchUsers(),
  });

  const m = useMutation({
    mutationFn: (args: { userId: string; makeAdmin: boolean }) => setAdmin({ data: args }),
    onSuccess: (_d, args) => {
      toast.success(args.makeAdmin ? "Promoted to admin" : "Removed admin role");
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
      qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  if (isLoading) {
    return <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  }
  if (!data || data.length === 0) {
    return <Card><CardContent className="py-16 text-center text-muted-foreground">No users yet.</CardContent></Card>;
  }

  return (
    <Card>
      <CardContent className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30">
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Email</th>
              <th className="px-4 py-2 font-medium">Signed up</th>
              <th className="px-4 py-2 font-medium">Plan</th>
              <th className="px-4 py-2 font-medium">Onboarded</th>
              <th className="px-4 py-2 font-medium">Roles</th>
              <th className="px-4 py-2 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.map((u) => {
              const isAdmin = u.roles.includes("admin");
              return (
                <tr key={u.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{u.email ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{format(new Date(u.created_at), "MMM d, yyyy")}</td>
                  <td className="px-4 py-3"><Badge variant="outline">{u.plan}</Badge></td>
                  <td className="px-4 py-3 text-xs">{u.onboarded ? "Yes" : "No"}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1 flex-wrap">
                      {u.roles.map((r) => (
                        <Badge key={r} variant={r === "admin" ? "default" : "secondary"}>{r}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isAdmin ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={m.isPending}
                        onClick={() => {
                          if (confirm(`Remove admin role from ${u.email}?`)) {
                            m.mutate({ userId: u.id, makeAdmin: false });
                          }
                        }}
                      >
                        <ShieldOff className="size-3 mr-1" /> Remove admin
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={m.isPending}
                        onClick={() => m.mutate({ userId: u.id, makeAdmin: true })}
                      >
                        <ShieldCheck className="size-3 mr-1" /> Make admin
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
