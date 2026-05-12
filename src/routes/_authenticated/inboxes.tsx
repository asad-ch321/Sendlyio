import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/inboxes")({
  component: () => (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Inboxes</h1>
      <p className="mt-2 text-muted-foreground">Connect Gmail / Outlook inboxes for sending.</p>
      <div className="glass mt-6 rounded-2xl p-12 text-center text-sm text-muted-foreground">Gmail OAuth wired up in Phase 2.</div>
    </div>
  ),
});
