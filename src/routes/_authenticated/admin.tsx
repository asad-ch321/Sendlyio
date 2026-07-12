import { createFileRoute, Outlet, Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Loader2, ShieldAlert, ShieldCheck, LayoutDashboard, FileText, Mail, Users, Map, Bell, Wand2, Bug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminLayout,
});

const tabs = [
  { url: "/admin", label: "Overview", description: "Key metrics and recent activity", icon: LayoutDashboard, exact: true },
  { url: "/admin/users", label: "Users", description: "Accounts, roles, plans and usage", icon: Users },
  { url: "/admin/blog", label: "Blog", description: "Write and publish blog posts", icon: FileText },
  { url: "/admin/contact", label: "Contact", description: "Contact form submissions", icon: Mail },
  { url: "/admin/roadmap", label: "Roadmap", description: "Roadmap items and requests", icon: Map },
  { url: "/admin/notifications", label: "Notifications", description: "Broadcast to your users", icon: Bell },
  { url: "/admin/skills", label: "Skills", description: "AI skills library", icon: Wand2 },
  { url: "/admin/bugs", label: "Bug reports", description: "User-reported bugs", icon: Bug },
];

function isTabActive(tab: (typeof tabs)[number], path: string) {
  return tab.exact ? path === tab.url : path === tab.url || path.startsWith(tab.url + "/");
}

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

  const active = tabs.find((t) => isTabActive(t, path)) ?? tabs[0];

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-col gap-6 md:flex-row md:gap-8">
        {/* ── Admin secondary sidebar ── */}
        <aside className="md:w-60 md:shrink-0">
          <div className="mb-4 flex items-center gap-2 px-1">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <ShieldCheck className="size-4" />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight">Admin</div>
              <div className="text-[11px] text-muted-foreground">Control panel</div>
            </div>
          </div>
          <nav
            className={cn(
              "flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0",
              // hide scrollbar on the mobile horizontal rail
              "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            )}
          >
            {tabs.map((t) => {
              const isActive = isTabActive(t, path);
              return (
                <Link
                  key={t.url}
                  to={t.url}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    "md:w-full",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <t.icon className="size-4 shrink-0" />
                  <span className="whitespace-nowrap">{t.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* ── Content ── */}
        <div className="min-w-0 flex-1 space-y-6">
          <div className="border-b border-border pb-4">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight">{active.label}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">{active.description}</p>
          </div>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
