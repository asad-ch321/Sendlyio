import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Gift, Loader2, Check, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { redeemAppsumoCode, type RedeemResult } from "@/lib/appsumo.functions";

export const Route = createFileRoute("/_authenticated/redeem")({
  component: RedeemPage,
});

function RedeemPage() {
  const [code, setCode] = useState("");
  const [done, setDone] = useState<{ creditsAdded: number; balance: number } | null>(null);
  const redeem = useServerFn(redeemAppsumoCode);

  const mut = useMutation({
    mutationFn: (c: string): Promise<RedeemResult> => redeem({ data: { code: c } }),
    onSuccess: (res) => {
      if (res.ok) {
        setDone({ creditsAdded: res.creditsAdded, balance: res.balance });
        toast.success(`Redeemed! ${res.creditsAdded} credits added.`);
      } else if (res.reason === "used") {
        toast.error("This code has already been redeemed.");
      } else if (res.reason === "invalid") {
        toast.error("That code isn't valid. Double-check and try again.");
      } else {
        toast.error("Something went wrong. Please try again.");
      }
    },
    onError: () => toast.error("Something went wrong. Please try again."),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (c.length < 4) {
      toast.error("Enter your AppSumo code.");
      return;
    }
    mut.mutate(c);
  };

  return (
    <div className="mx-auto max-w-lg">
      <div className="glass rounded-2xl p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-xl bg-primary/10">
            <Gift className="size-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Redeem your code</h1>
            <p className="text-sm text-muted-foreground">Activate your AppSumo lifetime deal.</p>
          </div>
        </div>

        {done ? (
          <div className="rounded-xl border border-success/40 bg-success/10 p-6 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-success/20">
              <Check className="size-6 text-success" />
            </div>
            <h2 className="text-lg font-bold">You're all set! 🎉</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {done.creditsAdded.toLocaleString()} credits added — you now have{" "}
              <span className="font-semibold text-foreground">{done.balance.toLocaleString()}</span>.
              You'll receive {done.creditsAdded.toLocaleString()} more every month.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Have more codes? Paste another below to stack them.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button asChild>
                <Link to="/dashboard">Go to dashboard <ArrowRight className="ml-1 size-4" /></Link>
              </Button>
              <Button variant="outline" onClick={() => { setDone(null); setCode(""); }}>
                Redeem another code
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="code" className="mb-1.5 block text-sm font-medium">AppSumo code</label>
              <Input
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. AS-SEND-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                className="font-mono uppercase"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Paste the code from your AppSumo purchase. Each code adds 150 monthly credits + 1 inbox.
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={mut.isPending}>
              {mut.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Redeem code
            </Button>
          </form>
        )}
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Stack up to 5 codes to grow your monthly credits and connected inboxes. Need help?{" "}
        <Link to="/contact" className="underline">Contact support</Link>.
      </p>
    </div>
  );
}
