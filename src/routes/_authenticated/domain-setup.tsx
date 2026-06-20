import { createFileRoute } from "@tanstack/react-router";
import { DomainSetupGuide } from "@/components/DomainSetupGuide";

export const Route = createFileRoute("/_authenticated/domain-setup")({
  component: DomainSetupPage,
});

function DomainSetupPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Domain setup</h1>
        <p className="mt-1 text-muted-foreground">
          Authenticate your sending domain so your cold emails land in the inbox, not spam.
        </p>
      </div>
      <DomainSetupGuide />
    </div>
  );
}
