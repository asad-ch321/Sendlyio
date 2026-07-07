// Composite inbox health scoring (Tier 1).
//
// Pure functions — no I/O — so the weights are easy to tune in one place and
// the logic is unit-testable. The daily mailbox-health cron feeds real windowed
// counts in and gets back a 0–100 score plus a per-component breakdown that the
// UI renders so users understand *why* a mailbox scored the way it did.
//
// Design: a mailbox starts at 100 only if every measurable signal is perfect.
// A brand-new / un-warmed inbox scores low on maturity, so it no longer looks
// identical to a proven sender (the old model gave everyone 100).

export const HEALTH_WEIGHTS = {
  deliverability: 0.3, // bounce rate over the rolling window
  reputation: 0.25, // spam-complaint rate
  engagement: 0.2, // opens + replies (real inbox placement signal)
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

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// --- Individual signals. `null` means "not enough data to judge" and the
// component is dropped from the weighted average (weights renormalise). ---

export function deliverabilityScore(w: HealthWindow): number | null {
  if (w.sent < 1) return null;
  const rate = w.bounced / w.sent;
  // <=2% bounce is healthy cold-email territory; falls off hard after that.
  return rate <= 0.02 ? 100 : clamp(100 - (rate - 0.02) * 1500);
}

export function reputationScore(w: HealthWindow): number | null {
  if (w.sent < 1) return null;
  const rate = w.spam / w.sent;
  // Spam complaints are the fastest way to torch a domain — punish steeply.
  return rate <= 0.001 ? 100 : clamp(100 - (rate - 0.001) * 30000);
}

export function engagementScore(w: HealthWindow): number | null {
  if (w.sent < 5) return null; // too small a sample to read into
  // Engagement is a *confidence booster*, not a penalty: zero opens/replies is
  // ambiguous (tracking may be off), so it floors at a neutral 50 rather than 0,
  // and real engagement pushes it toward 100.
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

export interface HealthResult {
  score: number;
  breakdown: Record<HealthComponent, { score: number | null; weight: number }>;
}

export function computeHealth(w: HealthWindow, m: MaturityInput): HealthResult {
  const components: Record<HealthComponent, number | null> = {
    deliverability: deliverabilityScore(w),
    reputation: reputationScore(w),
    engagement: engagementScore(w),
    maturity: maturityScore(m),
  };

  let acc = 0;
  let weightSum = 0;
  const breakdown = {} as HealthResult["breakdown"];
  for (const key of Object.keys(HEALTH_WEIGHTS) as HealthComponent[]) {
    const score = components[key];
    const weight = HEALTH_WEIGHTS[key];
    breakdown[key] = { score, weight };
    if (score != null) {
      acc += score * weight;
      weightSum += weight;
    }
  }

  // maturity is always measurable, so weightSum is never 0 in practice.
  const score = weightSum > 0 ? clamp(acc / weightSum) : 100;
  return { score, breakdown };
}
