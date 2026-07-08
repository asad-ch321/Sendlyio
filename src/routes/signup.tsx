import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff } from "lucide-react";
import { AuthShell } from "./login";
import { TurnstileWidget, turnstileEnabled } from "@/components/TurnstileWidget";
import { GoogleLogo } from "@/components/brand-logos";
import { z } from "zod";

const signupSearchSchema = z.object({
  plan: z.string().optional(),
  cycle: z.string().optional(),
});


export const Route = createFileRoute("/signup")({
  component: SignupPage,
  validateSearch: signupSearchSchema,
  head: () => ({
    meta: [
      { title: "Create your free account — Sendlyio" },
      { name: "description", content: "Start sending AI-personalized cold email campaigns with Sendlyio. Free signup, no credit card required." },
      { property: "og:title", content: "Create your free account — Sendlyio" },
      { property: "og:description", content: "Start sending AI-personalized cold email campaigns with Sendlyio. Free signup, no credit card required." },
      { property: "og:url", content: "https://sendlyio.com/signup" },
    ],
    links: [{ rel: "canonical", href: "https://sendlyio.com/signup" }],
  }),
});

function SignupPage() {
  const navigate = useNavigate();
  const { plan, cycle } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);
  const resetCaptcha = () => { setCaptchaToken(""); setCaptchaKey((k) => k + 1); };

  const postSignupRedirect = () => {
    if (plan) {
      navigate({
        to: "/billing",
        search: { plan, cycle: cycle === "annual" ? "annual" : "monthly", autocheckout: "1" },
      });
    } else {
      navigate({ to: "/onboarding" });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      return toast.error("Passwords do not match");
    }
    if (turnstileEnabled && !captchaToken) {
      return toast.error("Please complete the captcha");
    }
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/dashboard`, captchaToken },
    });
    if (error) {
      setLoading(false);
      resetCaptcha();
      return toast.error(error.message);
    }
    setLoading(false);
    toast.success("Account created!");
    postSignupRedirect();
  };

  const handleOAuth = async () => {
    const redirectPath = plan
      ? `/billing?plan=${encodeURIComponent(plan)}&cycle=${cycle === "annual" ? "annual" : "monthly"}&autocheckout=1`
      : "/onboarding";
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${redirectPath}` },
    });
    if (error) toast.error(error.message);
  };


  return <AuthShell title="Create your account" subtitle="Start sending smarter cold emails">
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">Minimum 8 characters.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Confirm password</Label>
        <div className="relative">
          <Input
            id="confirmPassword"
            type={showConfirm ? "text" : "password"}
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowConfirm((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showConfirm ? "Hide password" : "Show password"}
          >
            {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {confirmPassword && password !== confirmPassword && (
          <p className="text-xs text-destructive">Passwords do not match.</p>
        )}
      </div>
      <TurnstileWidget key={captchaKey} onVerify={setCaptchaToken} onExpire={() => setCaptchaToken("")} />
      <Button type="submit" className="w-full gradient-primary text-primary-foreground border-0" disabled={loading}>
        {loading && <Loader2 className="mr-2 size-4 animate-spin" />}Create account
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
      Already have an account? <Link to="/login" className="font-medium text-primary hover:underline">Sign in</Link>
    </p>
  </AuthShell>;
}
