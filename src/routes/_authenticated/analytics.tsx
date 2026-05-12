import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/analytics")({
  component: () => (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Analytics</h1>
      <p className="mt-2 text-muted-foreground">Track open, reply, and meeting rates.</p>
      <div className="glass mt-6 rounded-2xl p-12 text-center text-sm text-muted-foreground">Coming up next.</div>
    </div>
  ),
});
