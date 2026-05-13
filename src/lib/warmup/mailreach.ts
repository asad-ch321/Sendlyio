import type { WarmupAdapter, WarmupEnrollInput } from "./types";
import { WarmupNotConfiguredError } from "./types";

// Stub: real implementation when MAILREACH_API_KEY is added.
// Docs: https://mailreach.co/api
export const mailreachAdapter: WarmupAdapter = {
  id: "mailreach",
  displayName: "Mailreach",
  async enrollInbox(_input: WarmupEnrollInput) {
    if (!process.env.MAILREACH_API_KEY) throw new WarmupNotConfiguredError("mailreach");
    throw new Error("Mailreach enrollInbox not yet implemented");
  },
  async pauseInbox() { throw new WarmupNotConfiguredError("mailreach"); },
  async resumeInbox() { throw new WarmupNotConfiguredError("mailreach"); },
  async removeInbox() { throw new WarmupNotConfiguredError("mailreach"); },
  async updateSettings() { throw new WarmupNotConfiguredError("mailreach"); },
  async getStats() { throw new WarmupNotConfiguredError("mailreach"); },
  async getReputationScore() { throw new WarmupNotConfiguredError("mailreach"); },
};
