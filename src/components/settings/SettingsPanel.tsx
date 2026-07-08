import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Loader2, Check, ChevronsUpDown, User, Lock, Bell, Trash2, LogOut, Palette, Sun, Moon, Monitor, Wand2, Brain, Plug } from "lucide-react";
import { SkillsSection } from "@/components/settings/SkillsSection";
import { ConnectionsSection } from "@/components/settings/ConnectionsSection";
import { cn } from "@/lib/utils";
import { useTheme, type Theme } from "@/components/theme-provider";

const TIMEZONES: string[] =
  typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Asia/Karachi", "Asia/Dubai", "Asia/Kolkata", "Asia/Tokyo"];

type TabKey = "profile" | "business" | "skills" | "connections" | "security" | "appearance" | "notifications";

const TABS: { value: TabKey; label: string; icon: typeof User }[] = [
  { value: "profile", label: "Profile", icon: User },
  { value: "business", label: "Business memory", icon: Brain },
  { value: "skills", label: "Skills", icon: Wand2 },
  { value: "connections", label: "Connections", icon: Plug },
  { value: "security", label: "Security", icon: Lock },
  { value: "appearance", label: "Appearance", icon: Palette },
  { value: "notifications", label: "Notifications", icon: Bell },
];

export interface SettingsPanelProps {
  onClose?: () => void;
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({
    sender_name: "",
    timezone: "UTC",
    company_website: "",
    company_description: "",
  });
  const [tzOpen, setTzOpen] = useState(false);
  const [biz, setBiz] = useState({ product: "", icp: "", value_prop: "", tone: "", audience: "", pains: "" });
  const [bizSaving, setBizSaving] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [emailNotifSaving, setEmailNotifSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  const [active, setActive] = useState<TabKey>("profile");

  // Handle the return from an OAuth connection flow (e.g. Slack): open the
  // Connections tab, surface the result, and clean the query string.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("tab") === "connections") setActive("connections");
    const slack = sp.get("slack");
    if (slack === "connected") toast.success("Slack connected 🎉");
    else if (slack === "denied") toast.error("Slack connection was cancelled");
    else if (slack === "error") toast.error("Slack connection failed — please try again");
    const hubspot = sp.get("hubspot");
    if (hubspot === "connected") toast.success("HubSpot connected 🎉");
    else if (hubspot === "denied") toast.error("HubSpot connection was cancelled");
    else if (hubspot === "error") toast.error("HubSpot connection failed — please try again");
    const calendly = sp.get("calendly");
    if (calendly === "connected") toast.success("Calendly connected 🎉");
    else if (calendly === "connected_no_webhook")
      toast.warning("Calendly connected, but the booking webhook didn't register — try reconnecting.");
    else if (calendly === "denied") toast.error("Calendly connection was cancelled");
    else if (calendly === "error") toast.error("Calendly connection failed — please try again");
    if (sp.has("tab") || sp.has("slack") || sp.has("hubspot") || sp.has("calendly")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await (supabase as any)
        .from("profiles")
        .select("sender_name, timezone, company_website, company_description, email_notifications, business_memory")
        .eq("id", user.id)
        .maybeSingle();
      if (error) toast.error(error.message);
      if (data) {
        setProfile({
          sender_name: data.sender_name ?? "",
          timezone: data.timezone ?? "UTC",
          company_website: data.company_website ?? "",
          company_description: data.company_description ?? "",
        });
        setEmailNotifications((data as any).email_notifications ?? true);
        const m = (data.business_memory ?? {}) as Record<string, string>;
        setBiz({
          product: m.product ?? "",
          icp: m.icp ?? "",
          value_prop: m.value_prop ?? "",
          tone: m.tone ?? "",
          audience: m.audience ?? "",
          pains: m.pains ?? "",
        });
      }
      setLoading(false);
    })();
  }, [user]);

  const saveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        sender_name: profile.sender_name.trim() || null,
        timezone: profile.timezone,
        company_website: profile.company_website.trim() || null,
        company_description: profile.company_description.trim() || null,
      })
      .eq("id", user.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Profile saved");
  };

  const saveBusiness = async () => {
    if (!user) return;
    setBizSaving(true);
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(biz)) {
      const t = (v ?? "").trim();
      if (t) clean[k] = t;
    }
    const { error } = await (supabase as any)
      .from("profiles")
      .update({ business_memory: clean })
      .eq("id", user.id);
    setBizSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Business memory saved — the AI will use it");
  };

  const toggleEmailNotifications = async (next: boolean) => {
    if (!user) return;
    setEmailNotifications(next); // optimistic
    setEmailNotifSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ email_notifications: next } as any)
      .eq("id", user.id);
    setEmailNotifSaving(false);
    if (error) {
      setEmailNotifications(!next); // revert
      return toast.error(error.message);
    }
    toast.success(next ? "Email notifications on" : "Email notifications off");
  };

  const updatePassword = async () => {
    if (!user?.email) return toast.error("Not signed in");
    if (!currentPassword) return toast.error("Enter your current password");
    if (newPassword.length < 8) return toast.error("New password must be at least 8 characters");
    if (newPassword !== confirmPassword) return toast.error("Passwords do not match");
    if (newPassword === currentPassword) return toast.error("New password must be different from current");
    setPwSaving(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (signInError) {
      setPwSaving(false);
      return toast.error("Current password is incorrect");
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPwSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    onClose?.();
    navigate({ to: "/login" });
  };

  const deleteAccount = async () => {
    if (!user) return;
    const { error } = await supabase.from("profiles").delete().eq("id", user.id);
    if (error) return toast.error(error.message);
    await supabase.auth.signOut();
    toast.success("Account data cleared. Contact support to fully remove your login.");
    onClose?.();
    navigate({ to: "/login" });
  };

  if (loading) {
    return (
      <div className="grid place-items-center p-12">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <Tabs value={active} onValueChange={(v) => setActive(v as TabKey)} className="flex flex-col md:flex-row md:gap-6 h-full">
      {/* Mobile: horizontal tabs */}
      <TabsList className="md:hidden glass w-full overflow-x-auto justify-start">
        {TABS.map(({ value, label, icon: Icon }) => (
          <TabsTrigger key={value} value={value} className="shrink-0">
            <Icon className="mr-2 size-4" />{label}
          </TabsTrigger>
        ))}
      </TabsList>

      {/* Desktop: vertical tabs */}
      <div className="hidden md:flex md:w-56 shrink-0 flex-col gap-1">
        {TABS.map(({ value, label, icon: Icon }) => {
          const isActive = active === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setActive(value)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-left transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-w-0 mt-4 md:mt-0">
        <TabsContent value="profile" className="mt-0">
          <div className="glass rounded-2xl p-6 space-y-5">
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={user?.email ?? ""} disabled />
              <p className="text-xs text-muted-foreground">Login email — cannot be changed here.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name">Sender name</Label>
              <Input id="name" value={profile.sender_name} onChange={(e) => setProfile({ ...profile, sender_name: e.target.value })} placeholder="Alex Chen" />
              <p className="text-xs text-muted-foreground">Used in AI-generated email signatures.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Timezone</Label>
              <Popover open={tzOpen} onOpenChange={setTzOpen}>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" role="combobox" className="w-full justify-between font-normal">
                    {profile.timezone || "Select timezone..."}
                    <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search timezone..." />
                    <CommandList>
                      <CommandEmpty>No timezone found.</CommandEmpty>
                      <CommandGroup>
                        {TIMEZONES.map((tz) => (
                          <CommandItem key={tz} value={tz} onSelect={(v) => { setProfile({ ...profile, timezone: v }); setTzOpen(false); }}>
                            <Check className={cn("mr-2 size-4", profile.timezone === tz ? "opacity-100" : "opacity-0")} />
                            {tz}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="web">Company website</Label>
              <Input id="web" type="url" value={profile.company_website} onChange={(e) => setProfile({ ...profile, company_website: e.target.value })} placeholder="https://acme.com" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="desc">Company description</Label>
              <Textarea
                id="desc"
                rows={4}
                value={profile.company_description}
                onChange={(e) => setProfile({ ...profile, company_description: e.target.value })}
                placeholder="What does your company do? AI uses this to personalize emails."
              />
              <p className="text-xs text-muted-foreground">Shared with AI when generating emails.</p>
            </div>
            <div className="flex justify-end">
              <Button onClick={saveProfile} disabled={saving} className="gradient-primary text-white">
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}Save changes
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="business" className="mt-0">
          <div className="space-y-4">
            <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
              <p className="text-sm font-medium">Agent memory</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tell the AI strategist about your business once. It remembers this across every campaign — so it stops re-asking and reuses your ICP, value prop, and tone. It also updates this automatically as you build campaigns.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-product">What you sell (product / service)</Label>
              <Textarea id="b-product" rows={2} value={biz.product} onChange={(e) => setBiz({ ...biz, product: e.target.value })} placeholder="e.g. An AI cold-email tool that finds verified leads and runs campaigns on autopilot." />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-icp">Ideal customer (ICP)</Label>
              <Textarea id="b-icp" rows={2} value={biz.icp} onChange={(e) => setBiz({ ...biz, icp: e.target.value })} placeholder="e.g. Founders & heads of sales at B2B agencies and SaaS startups, 5–50 staff, US/EU." />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-vp">Value proposition</Label>
              <Textarea id="b-vp" rows={2} value={biz.value_prop} onChange={(e) => setBiz({ ...biz, value_prop: e.target.value })} placeholder="e.g. 3–4x more replies and 80% less admin time on outreach." />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="b-tone">Preferred tone</Label>
                <Input id="b-tone" value={biz.tone} onChange={(e) => setBiz({ ...biz, tone: e.target.value })} placeholder="Friendly / Direct / Professional" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b-aud">Target audience</Label>
                <Input id="b-aud" value={biz.audience} onChange={(e) => setBiz({ ...biz, audience: e.target.value })} placeholder="Agencies, SaaS, ecommerce…" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-pain">Common pain points you solve</Label>
              <Textarea id="b-pain" rows={2} value={biz.pains} onChange={(e) => setBiz({ ...biz, pains: e.target.value })} placeholder="e.g. Manual follow-ups slip, low reply rates, no time to prospect." />
            </div>
            <div className="flex justify-end">
              <Button onClick={saveBusiness} disabled={bizSaving} className="gradient-primary text-white">
                {bizSaving && <Loader2 className="mr-2 size-4 animate-spin" />}Save memory
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="skills" className="mt-0">
          <SkillsSection />
        </TabsContent>

        <TabsContent value="connections" className="mt-0">
          <ConnectionsSection />
        </TabsContent>

        <TabsContent value="security" className="mt-0 space-y-4">
          <div className="glass rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="font-semibold">Change password</h3>
              <p className="text-sm text-muted-foreground">Verify your current password, then choose a new one (8+ characters).</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="op">Current password</Label>
              <Input id="op" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np">New password</Label>
              <Input id="np" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp">Confirm password</Label>
              <Input id="cp" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="text-xs text-destructive">Passwords do not match.</p>
              )}
            </div>
            <div className="flex justify-end">
              <Button
                onClick={updatePassword}
                disabled={pwSaving || !currentPassword || !newPassword || newPassword !== confirmPassword}
                className="gradient-primary text-white"
              >
                {pwSaving && <Loader2 className="mr-2 size-4 animate-spin" />}Update password
              </Button>
            </div>
          </div>

          <div className="glass rounded-2xl p-6">
            <h3 className="font-semibold">Sessions</h3>
            <p className="mt-1 text-sm text-muted-foreground">Sign out from this device.</p>
            <Button variant="outline" className="mt-4" onClick={signOut}>
              <LogOut className="mr-2 size-4" />Sign out
            </Button>
          </div>

          <div className="glass rounded-2xl border border-destructive/30 p-6">
            <h3 className="font-semibold text-destructive">Danger zone</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Permanently delete your profile and associated data. This cannot be undone.
            </p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="mt-4">
                  <Trash2 className="mr-2 size-4" />Delete account
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will erase your profile, campaigns, leads, inboxes, and emails. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={deleteAccount} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Delete forever
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </TabsContent>

        <TabsContent value="appearance" className="mt-0">
          <div className="glass rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-semibold">Theme</h3>
              <p className="text-sm text-muted-foreground">Choose how Sendlyio looks. System matches your device.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {([
                { value: "light", label: "Light", icon: Sun },
                { value: "dark", label: "Dark", icon: Moon },
                { value: "system", label: "System", icon: Monitor },
              ] as { value: Theme; label: string; icon: typeof Sun }[]).map(({ value, label, icon: Icon }) => {
                const isActive = theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => { setTheme(value); toast.success(`Theme: ${label}`); }}
                    className={cn(
                      "relative flex flex-col items-center gap-2 rounded-xl border-2 p-5 transition-all hover:bg-muted/50",
                      isActive ? "border-primary bg-primary/5" : "border-border",
                    )}
                  >
                    {isActive && <Check className="absolute right-2 top-2 size-4 text-primary" />}
                    <Icon className="size-6" />
                    <span className="text-sm font-medium">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="notifications" className="mt-0">
          <div className="glass rounded-2xl p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-semibold">Email notifications</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Get an email for high-value alerts — new replies, inbox health warnings, and billing.
                  Other updates stay in the in-app bell only. You'll always see everything in-app.
                </p>
              </div>
              <Switch
                checked={emailNotifications}
                disabled={emailNotifSaving}
                onCheckedChange={toggleEmailNotifications}
                aria-label="Toggle email notifications"
              />
            </div>
          </div>
        </TabsContent>
      </div>
    </Tabs>
  );
}
