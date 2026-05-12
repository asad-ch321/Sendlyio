import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/billing")({
  component: () => (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Billing</h1>
      <p className="mt-2 text-muted-foreground">Plans powered by Paddle (Phase 3).</p>
      <div className="glass mt-6 rounded-2xl p-12 text-center text-sm text-muted-foreground">Coming up next.</div>
    </div>
  ),
});
