// Composite inbox health scoring.
//
// Pure functions — no I/O — so the weights are easy to tune in one place and
// the logic is unit-testable. The daily mailbox-health cron feeds real windowed
// counts in and gets back a 0–100 score plus a per-component breakdown.
//
// A mailbox only gets a "measured" score once it has actually sent email in the
// window. Before that, `hasData` is false and the UI shows "Not enough data"
// instead of a reassuring number. The numeric score is still kept (from domain
// authentication + maturity) because the scheduler uses it to size daily limits.
//
// Spam complaints are not part of the score: Gmail/SMTP sending gives us no
// complaint feedback, so that signal would always read as perfect.

export const HEALTH_WEIGHTS = {
  deliverability: 0.35, // bounce rate over the rolling window
  authentication: 0.25, // SPF / DKIM / DMARC on the sending domain
  engagement: 0.15, // opens + replies
  maturity: 0.25, // account age + warm-up progress
} as const;

export type HealthComponent = keyof typeof HEALTH_WEIGHTS;

// Aggregated counts over the rolling window (default 7d) for one inbox.
export interface HealthWindow {
  sent: number;
  bounced: number;
  spam: number;
  opened: number;
  replied: number;
}

export interface MaturityInput {
  connectedAt: string | null;
  warmupEnabled: boolean;
  warmupStatus: string | null;
  warmupReputationScore: number | null;
  warmupCurrentVolume: number | null;
  warmupDailyTarget: number | null;
}

// Result of an SPF/DKIM/DMARC lookup for the inbox's sending domain.
// `providerManaged` = a free mailbox (gmail.com etc.) where the provider owns DNS.
// `null` = the lookup failed, so the component is left out.
export type AuthInput = {
  providerManaged: boolean;
  spf: boolean;
  dkim: boolean;
  dmarc: boolean;
} | null;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// --- Individual signals. `null` means "not enough data to judge" and the
// component is dropped from the weighted average (weights renormalise). ---

export function deliverabilityScore(w: HealthWindow): number | null {
  if (w.sent < 1) return null;
  const rate = w.bounced / w.sent;
  // <=2% bounce is healthy cold-email territory; falls off hard after that.
  return rate <= 0.02 ? 100 : clamp(100 - (rate - 0.02) * 1500);
}

export function authenticationScore(a: AuthInput): number | null {
  if (!a) return null;
  if (a.providerManaged) return 100;
  // DKIM detection is best-effort (custom selectors can be missed), so it
  // weighs the same as SPF rather than more.
  return (a.spf ? 35 : 0) + (a.dkim ? 35 : 0) + (a.dmarc ? 30 : 0);
}

export function engagementScore(w: HealthWindow): number | null {
  if (w.sent < 5) return null; // too small a sample to read into
  // Engagement is a *confidence booster*, not a penalty: zero opens/replies is
  // ambiguous (image blocking, privacy proxies), so it floors at a neutral 50
  // rather than 0, and real engagement pushes it toward 100.
  const openRatio = Math.min(1, w.opened / w.sent / 0.5); // 50% opens => full
  const replyRatio = Math.min(1, w.replied / w.sent / 0.05); // 5% replies => full
  return clamp(50 + 50 * (0.4 * openRatio + 0.6 * replyRatio));
}

export function maturityScore(m: MaturityInput): number {
  const connectedMs = m.connectedAt ? new Date(m.connectedAt).getTime() : Date.now();
  const ageDays = (Date.now() - connectedMs) / 86_400_000;
  let ageScore: number;
  if (ageDays < 7) ageScore = 30;
  else if (ageDays < 14) ageScore = 50;
  else if (ageDays < 30) ageScore = 70;
  else if (ageDays < 90) ageScore = 90;
  else ageScore = 100;

  // Warm-up, when active, overrides raw age with real reputation signal.
  let warmScore = ageScore;
  if (m.warmupEnabled) {
    if (m.warmupStatus === "completed") warmScore = 100;
    else if ((m.warmupReputationScore ?? 0) > 0) warmScore = clamp(m.warmupReputationScore!);
    else if ((m.warmupDailyTarget ?? 0) > 0)
      warmScore = clamp(((m.warmupCurrentVolume ?? 0) / m.warmupDailyTarget!) * 100);
  }
  return clamp(0.5 * ageScore + 0.5 * warmScore);
}

export interface HealthBreakdown {
  components: Record<HealthComponent, { score: number | null; weight: number }>;
  /** False until the inbox has sent email in the window — show "Not enough data". */
  has_data: boolean;
  window: { sent: number; bounced: number; opened: number; replied: number };
  auth: AuthInput;
}

export interface HealthResult {
  score: number;
  hasData: boolean;
  breakdown: HealthBreakdown;
}

export function computeHealth(w: HealthWindow, m: MaturityInput, auth: AuthInput): HealthResult {
  const components: Record<HealthComponent, number | null> = {
    deliverability: deliverabilityScore(w),
    authentication: authenticationScore(auth),
    engagement: engagementScore(w),
    maturity: maturityScore(m),
  };

  let acc = 0;
  let weightSum = 0;
  const parts = {} as HealthBreakdown["components"];
  for (const key of Object.keys(HEALTH_WEIGHTS) as HealthComponent[]) {
    const score = components[key];
    const weight = HEALTH_WEIGHTS[key];
    parts[key] = { score, weight };
    if (score != null) {
      acc += score * weight;
      weightSum += weight;
    }
  }

  // maturity is always measurable, so weightSum is never 0 in practice.
  const score = weightSum > 0 ? clamp(acc / weightSum) : 100;
  const hasData = components.deliverability != null;
  return {
    score,
    hasData,
    breakdown: {
      components: parts,
      has_data: hasData,
      window: { sent: w.sent, bounced: w.bounced, opened: w.opened, replied: w.replied },
      auth,
    },
  };
}

/** Read `has_data` from a stored health_breakdown (old rows predate the flag). */
export function breakdownHasData(breakdown: unknown): boolean {
  if (!breakdown || typeof breakdown !== "object") return false;
  const b = breakdown as { has_data?: unknown; deliverability?: { score?: unknown } };
  if (typeof b.has_data === "boolean") return b.has_data;
  return b.deliverability?.score != null; // legacy flat shape
}
