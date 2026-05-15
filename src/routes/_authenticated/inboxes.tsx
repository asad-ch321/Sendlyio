import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Inbox as InboxIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inboxes")({
  component: InboxesPage,
});

function InboxesPage() {
  return (
    <div className="mx-auto max-w-7xl">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Inboxes</h1>
        <p className="mt-1 text-muted-foreground">Connect sending accounts to start your campaigns.</p>
      </div>

      <Card className="mt-6 p-12 text-center">
        <InboxIcon className="mx-auto size-10 text-muted-foreground" />
        <h3 className="mt-3 font-semibold">No inboxes connected yet</h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Gmail, Outlook, and custom SMTP/IMAP connection is coming soon.
        </p>
      </Card>
    </div>
  );
}
