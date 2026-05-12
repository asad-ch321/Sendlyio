import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/leads")({
  component: () => (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Leads</h1>
      <p className="mt-2 text-muted-foreground">Upload and manage your prospect lists.</p>
      <div className="glass mt-6 rounded-2xl p-12 text-center text-sm text-muted-foreground">Coming up next.</div>
    </div>
  ),
});
