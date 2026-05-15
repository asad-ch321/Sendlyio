import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { z } from "zod";
import { lookupUnsubscribeToken, confirmUnsubscribe } from "@/lib/suppressions.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loader2, MailX, CheckCircle2, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/unsubscribe")({
  validateSearch: (s) => z.object({ token: z.string().min(10).max(200) }).parse(s),
  component: UnsubscribePage,
});

function UnsubscribePage() {
  const { token } = useSearch({ from: "/unsubscribe" });
  const lookup = useServerFn(lookupUnsubscribeToken);
  const confirm = useServerFn(confirmUnsubscribe);
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "done" | "error">("loading");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const r = await lookup({ data: { token } });
        if (!r) { setState("error"); setErrorMsg("This link is invalid or has expired."); return; }
        setEmail(r.email);
        setState("ready");
      } catch (e: any) {
        setState("error"); setErrorMsg(e?.message ?? "Something went wrong");
      }
    })();
  }, [token]);

  const onConfirm = async () => {
    setSubmitting(true);
    try {
      await confirm({ data: { token } });
      setState("done");
    } catch (e: any) {
      setState("error"); setErrorMsg(e?.message ?? "Could not unsubscribe");
    } finally { setSubmitting(false); }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-background p-6">
      <Card className="w-full max-w-md p-8 text-center">
        {state === "loading" && (
          <><Loader2 className="mx-auto size-8 animate-spin text-primary" /><p className="mt-4 text-sm text-muted-foreground">Loading…</p></>
        )}
        {state === "ready" && (
          <>
            <MailX className="mx-auto size-10 text-muted-foreground" />
            <h1 className="mt-4 text-xl font-bold">Unsubscribe</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              You're about to unsubscribe <span className="font-semibold text-foreground">{email}</span> from future emails.
            </p>
            <Button onClick={onConfirm} disabled={submitting} className="mt-6 w-full" variant="destructive">
              {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}Confirm unsubscribe
            </Button>
          </>
        )}
        {state === "done" && (
          <>
            <CheckCircle2 className="mx-auto size-10 text-success" />
            <h1 className="mt-4 text-xl font-bold">You're unsubscribed</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {email} won't receive any more emails from this sender.
            </p>
          </>
        )}
        {state === "error" && (
          <>
            <AlertTriangle className="mx-auto size-10 text-destructive" />
            <h1 className="mt-4 text-xl font-bold">Couldn't process</h1>
            <p className="mt-2 text-sm text-muted-foreground">{errorMsg}</p>
          </>
        )}
      </Card>
    </div>
  );
}
