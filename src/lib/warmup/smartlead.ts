import type { WarmupAdapter } from "./types";
import { WarmupNotConfiguredError } from "./types";

// Stub: real implementation when SMARTLEAD_API_KEY is added.
// Docs: https://api.smartlead.ai/reference
export const smartleadAdapter: WarmupAdapter = {
  id: "smartlead",
  displayName: "Smartlead",
  async enrollInbox() {
    if (!process.env.SMARTLEAD_API_KEY) throw new WarmupNotConfiguredError("smartlead");
    throw new Error("Smartlead enrollInbox not yet implemented");
  },
  async pauseInbox() { throw new WarmupNotConfiguredError("smartlead"); },
  async resumeInbox() { throw new WarmupNotConfiguredError("smartlead"); },
  async removeInbox() { throw new WarmupNotConfiguredError("smartlead"); },
  async updateSettings() { throw new WarmupNotConfiguredError("smartlead"); },
  async getStats() { throw new WarmupNotConfiguredError("smartlead"); },
  async getReputationScore() { throw new WarmupNotConfiguredError("smartlead"); },
};
