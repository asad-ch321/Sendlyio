import { createFileRoute } from "@tanstack/react-router";
import { SettingsPanel } from "@/components/settings/SettingsPanel";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight">Settings</h1>
        <p className="mt-1 text-muted-foreground">Manage your profile, security, and preferences.</p>
      </div>
      <SettingsPanel />
    </div>
  );
}
