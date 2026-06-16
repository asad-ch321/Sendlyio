import { createFileRoute, Outlet, Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Loader2, ShieldAlert, LayoutDashboard, FileText, Mail, Users, Map, Bell, Wand2, Bug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminLayout,
});

const tabs = [
  { url: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { url: "/admin/blog", label: "Blog", icon: FileText },
  { url: "/admin/contact", label: "Contact", icon: Mail },
  { url: "/admin/users", label: "Users", icon: Users },
  { url: "/admin/roadmap", label: "Roadmap", icon: Map },
  { url: "/admin/notifications", label: "Notifications", icon: Bell },
  { url: "/admin/skills", label: "Skills", icon: Wand2 },
  { url: "/admin/bugs", label: "Bug reports", icon: Bug },
];

function AdminLayout() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle().then(({ data }) => {
      setIsAdmin(!!data);
    });
  }, [user, loading]);

  if (loading || isAdmin === null) {
    return (
      <div className="grid place-items-center py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <Card className="mx-auto max-w-md mt-12">
        <CardContent className="py-10 text-center">
          <ShieldAlert className="size-10 mx-auto mb-3 text-destructive" />
          <h2 className="font-bold text-lg">Admins only</h2>
          <p className="text-sm text-muted-foreground mt-1">You don't have access to this page.</p>
          <Button variant="outline" className="mt-4" onClick={() => router.navigate({ to: "/dashboard" })}>Back to dashboard</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Admin</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage content, users, and product roadmap.</p>
      </div>
      <div className="flex flex-wrap gap-1 border-b border-border">
        {tabs.map((t) => {
          const active = t.exact ? path === t.url : path === t.url || path.startsWith(t.url + "/");
          return (
            <Link
              key={t.url}
              to={t.url}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </Link>
          );
        })}
      </div>
      <Outlet />
    </div>
  );
}
