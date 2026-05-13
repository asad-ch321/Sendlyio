import type { WarmupAdapter } from "./types";
import { WarmupNotConfiguredError } from "./types";

// Stub: real implementation when WARMUP_INBOX_API_KEY is added.
// Docs: https://www.warmupinbox.com/api
export const warmupInboxAdapter: WarmupAdapter = {
  id: "warmup_inbox",
  displayName: "Warmup Inbox",
  async enrollInbox() {
    if (!process.env.WARMUP_INBOX_API_KEY) throw new WarmupNotConfiguredError("warmup_inbox");
    throw new Error("Warmup Inbox enrollInbox not yet implemented");
  },
  async pauseInbox() { throw new WarmupNotConfiguredError("warmup_inbox"); },
  async resumeInbox() { throw new WarmupNotConfiguredError("warmup_inbox"); },
  async removeInbox() { throw new WarmupNotConfiguredError("warmup_inbox"); },
  async updateSettings() { throw new WarmupNotConfiguredError("warmup_inbox"); },
  async getStats() { throw new WarmupNotConfiguredError("warmup_inbox"); },
  async getReputationScore() { throw new WarmupNotConfiguredError("warmup_inbox"); },
};
