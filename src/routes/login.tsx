import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { TurnstileWidget, turnstileEnabled } from "@/components/TurnstileWidget";
import { GoogleLogo } from "@/components/brand-logos";
import logoUrl from "@/assets/sendlyio-logo.png";


export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () => ({
    meta: [
      { title: "Sign in — Sendlyio" },
      { name: "description", content: "Sign in to Sendlyio to manage your AI cold email campaigns, connected inboxes, and pipeline analytics." },
      { property: "og:title", content: "Sign in — Sendlyio" },
      { property: "og:description", content: "Sign in to Sendlyio to manage your AI cold email campaigns, connected inboxes, and pipeline analytics." },
      { property: "og:url", content: "https://sendlyio.com/login" },
    ],
    links: [{ rel: "canonical", href: "https://sendlyio.com/login" }],
  }),
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);
  const resetCaptcha = () => { setCaptchaToken(""); setCaptchaKey((k) => k + 1); };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (turnstileEnabled && !captchaToken) {
      return toast.error("Please complete the captcha");
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    });
    setLoading(false);
    if (error) { resetCaptcha(); return toast.error(error.message); }
    toast.success("Welcome back!");
    navigate({ to: "/dashboard" });
  };

  const handleOAuth = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) toast.error(error.message);
  };


  return <AuthShell title="Welcome back" subtitle="Sign in to your Sendlyio account">
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <TurnstileWidget key={captchaKey} onVerify={setCaptchaToken} onExpire={() => setCaptchaToken("")} />
      <Button type="submit" className="w-full gradient-primary text-primary-foreground border-0" disabled={loading}>
        {loading && <Loader2 className="mr-2 size-4 animate-spin" />}Sign in
      </Button>
    </form>
    <div className="my-4 flex items-center gap-3">
      <div className="h-px flex-1 bg-border" />
      <span className="text-xs text-muted-foreground">OR</span>
      <div className="h-px flex-1 bg-border" />
    </div>
    <div className="space-y-2">
      <Button type="button" variant="outline" className="w-full" onClick={() => handleOAuth()}>
        <GoogleLogo className="mr-2 size-4" />
        Continue with Google
      </Button>
    </div>

    <p className="mt-6 text-center text-sm text-muted-foreground">
      Don't have an account? <Link to="/signup" className="font-medium text-primary hover:underline">Sign up</Link>
    </p>
  </AuthShell>;
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="ambient-bg" aria-hidden />
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-8 flex items-center justify-center gap-2">
            <img src={logoUrl} alt="Sendlyio" className="h-14 w-auto" />
            <span className="text-lg font-extrabold tracking-tight">Sendlyio</span>
          </Link>
          <div className="glass-strong rounded-2xl p-8">
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
