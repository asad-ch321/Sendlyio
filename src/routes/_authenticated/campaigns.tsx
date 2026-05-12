import { createFileRoute } from "@tanstack/react-router";

const Stub = (title: string, msg: string) => () => (
  <div className="mx-auto max-w-7xl">
    <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
    <p className="mt-2 text-muted-foreground">{msg}</p>
    <div className="glass mt-6 rounded-2xl p-12 text-center text-sm text-muted-foreground">
      Coming up next — full UI being built in the next iteration.
    </div>
  </div>
);

export const Route = createFileRoute("/_authenticated/campaigns")({ component: Stub("Campaigns", "Create and manage your outreach sequences.") });
