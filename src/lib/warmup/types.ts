export type WarmupProvider = "mailreach" | "warmup_inbox" | "smartlead";

export interface WarmupEnrollInput {
  email: string;
  smtp?: { host: string; port: number; user: string; password: string; secure: boolean };
  imap?: { host: string; port: number; user: string; password: string; secure: boolean };
  oauth?: { provider: "gmail" | "outlook"; refreshToken: string };
  dailyTarget?: number;
}

export interface WarmupDailyStat {
  date: string; // YYYY-MM-DD
  sent: number;
  received: number;
  landedInbox: number;
  landedSpam: number;
  savedFromSpam: number;
  reputationScore?: number;
}

export interface WarmupAdapter {
  readonly id: WarmupProvider;
  readonly displayName: string;
  enrollInbox(input: WarmupEnrollInput): Promise<{ externalId: string }>;
  pauseInbox(externalId: string): Promise<void>;
  resumeInbox(externalId: string): Promise<void>;
  removeInbox(externalId: string): Promise<void>;
  updateSettings(externalId: string, settings: { dailyTarget?: number }): Promise<void>;
  getStats(externalId: string, days: number): Promise<WarmupDailyStat[]>;
  getReputationScore(externalId: string): Promise<number>;
}

export class WarmupNotConfiguredError extends Error {
  constructor(provider: string) {
    super(`Warmup provider "${provider}" is not configured. Add the API key in Settings → Integrations.`);
  }
}
