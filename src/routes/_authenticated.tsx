import { createFileRoute, Outlet, redirect, Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/components/theme-provider";
import {
  SidebarProvider, Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarTrigger, SidebarHeader, SidebarFooter,
} from "@/components/ui/sidebar";
import { LayoutDashboard, Send, Users, Inbox, BarChart3, Settings, CreditCard, Loader2, MessageSquare, Map, ShieldCheck, MailX, MailCheck, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import logoUrl from "@/assets/sendlyio-mark.png";
import { SettingsDrawer } from "@/components/settings/SettingsDrawer";
import { NotificationsBell } from "@/components/notifications/NotificationsBell";
import { identifyUser } from "@/lib/analytics/posthog";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

const nav = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Campaigns", url: "/campaigns", icon: Send },
  { title: "Replies", url: "/replies", icon: MessageSquare },
  { title: "Leads", url: "/leads", icon: Users },
  { title: "Inboxes", url: "/inboxes", icon: Inbox },
  { title: "Domain Setup", url: "/domain-setup", icon: MailCheck },
  { title: "Excluded Contacts", url: "/suppressions", icon: MailX },
  { title: "Analytics", url: "/analytics", icon: BarChart3 },

  { title: "Roadmap", url: "/roadmap", icon: Map },
  { title: "Billing", url: "/billing", icon: CreditCard },
];

function AuthLayout() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });

  const [pendingReplies, setPendingReplies] = useState<number>(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.navigate({ to: "/login" });
      return;
    }
    // Onboarding gate: send unfinished users to /onboarding
    supabase
      .from("profiles")
      .select("onboarded")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data && data.onboarded === false) {
          router.navigate({ to: "/onboarding" });
        }
      });
  }, [user, loading, router]);

  // Tag analytics events with the logged-in user so funnels/retention work.
  useEffect(() => {
    if (user) identifyUser(user.id, { email: user.email });
  }, [user]);

  // Credit balance in the header — refetched on navigation so it reflects spends/top-ups.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    supabase
      .from("profiles")
      .select("credits_balance")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setCredits((data?.credits_balance as number | undefined) ?? 0);
      });
    return () => { cancelled = true; };
  }, [user, path]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const fetchCount = async () => {
      const { count } = await supabase
        .from("reply_drafts")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (!cancelled) setPendingReplies(count ?? 0);
    };
    fetchCount();
    supabase.from("user_roles").select("role").eq("user_id", user.id).then(({ data }) => {
      if (!cancelled) setIsAdmin((data ?? []).some((r: any) => r.role === "admin"));
    });
    const channel = supabase
      .channel("reply_drafts_count")
      .on("postgres_changes", { event: "*", schema: "public", table: "reply_drafts" }, fetchCount)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [user]);

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }




  const { resolvedTheme } = useTheme();

  return (
    <div className={resolvedTheme === "dark" ? "dark" : ""}>
      <div className="bg-background text-foreground min-h-screen">
        <SidebarProvider>
          <div className="ambient-bg" aria-hidden />
          <div className="relative z-10 flex min-h-screen w-full">
        <Sidebar collapsible="icon">
          <SidebarHeader>
            <Link to="/dashboard" className="flex items-center gap-2 px-2 py-1 overflow-hidden">
              <img src={logoUrl} alt="Sendlyio" className="h-11 w-11 shrink-0 object-contain" />
              <span className="text-base font-extrabold tracking-tight truncate group-data-[collapsible=icon]:hidden">Sendlyio</span>
            </Link>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {nav.map((item) => (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton asChild isActive={path === item.url || path.startsWith(item.url + "/")}>
                        <Link to={item.url}>
                          <item.icon />
                          <span>{item.title}</span>
                          {item.url === "/replies" && pendingReplies > 0 && (
                            <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground group-data-[collapsible=icon]:hidden">
                              {pendingReplies}
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                  {isAdmin && (
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild isActive={path === "/admin" || path.startsWith("/admin/")}>
                        <Link to="/admin">
                          <ShieldCheck />
                          <span>Admin</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>
            <div className="px-2 pb-2 text-xs text-muted-foreground truncate group-data-[collapsible=icon]:hidden">{user.email}</div>
            <Button variant="ghost" size="sm" className="justify-start" onClick={() => setSettingsOpen(true)}>
              <Settings className="size-4 shrink-0" /> <span className="group-data-[collapsible=icon]:hidden ml-2">Settings</span>
            </Button>
          </SidebarFooter>
        </Sidebar>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center gap-3 border-b border-border bg-card/40 px-4 backdrop-blur">
            <SidebarTrigger />
            <div className="ml-auto flex items-center gap-3">
              <Link
                to="/billing"
                title={isAdmin ? "Admin — unlimited credits" : "Credits balance — click to top up"}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  !isAdmin && credits !== null && credits < 50
                    ? "border-destructive/50 bg-destructive/10 text-destructive"
                    : "border-border/60 bg-background/40 text-foreground hover:bg-background/70"
                }`}
              >
                <Coins className="size-3.5" />
                {isAdmin ? "∞" : credits === null ? "—" : credits.toLocaleString()}
              </Link>
              <NotificationsBell userId={user.id} />
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-success" />
                <span className="text-xs text-muted-foreground">Systems Optimal</span>
              </div>
            </div>
          </header>
          <main className="flex-1 p-6 md:p-8"><Outlet /></main>
        </div>
      </div>
      <SettingsDrawer open={settingsOpen} onOpenChange={setSettingsOpen} />
        </SidebarProvider>
      </div>
    </div>
  );
}
