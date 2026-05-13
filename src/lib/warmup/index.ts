import type { WarmupAdapter, WarmupProvider } from "./types";
import { mailreachAdapter } from "./mailreach";
import { warmupInboxAdapter } from "./warmup-inbox";
import { smartleadAdapter } from "./smartlead";

const ADAPTERS: Record<WarmupProvider, WarmupAdapter> = {
  mailreach: mailreachAdapter,
  warmup_inbox: warmupInboxAdapter,
  smartlead: smartleadAdapter,
};

export function getAdapter(provider: WarmupProvider): WarmupAdapter {
  const adapter = ADAPTERS[provider];
  if (!adapter) throw new Error(`Unknown warmup provider: ${provider}`);
  return adapter;
}

export function isProviderConfigured(provider: WarmupProvider): boolean {
  switch (provider) {
    case "mailreach": return Boolean(process.env.MAILREACH_API_KEY);
    case "warmup_inbox": return Boolean(process.env.WARMUP_INBOX_API_KEY);
    case "smartlead": return Boolean(process.env.SMARTLEAD_API_KEY);
  }
}

export const ALL_PROVIDERS: WarmupProvider[] = ["mailreach", "warmup_inbox", "smartlead"];

export type { WarmupAdapter, WarmupProvider } from "./types";
