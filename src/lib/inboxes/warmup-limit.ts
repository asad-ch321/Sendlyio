/**
 * Warmup ramp schedule for new inboxes.
 * Conservative: Day 1-7 = 20/day, Day 8-14 = 40/day, Day 15+ = user daily_limit.
 */

export interface WarmupInbox {
  connected_at?: string | null;
  created_at?: string | null;
  daily_limit?: number | null;
  daily_limit_override?: boolean | null;
}

export interface WarmupInfo {
  effectiveLimit: number;
  dayNumber: number; // 1-based days since connection
  phase: "day1to7" | "day8to14" | "matured";
  isOverride: boolean;
}

const WARMUP_DAY_1_TO_7 = 20;
const WARMUP_DAY_8_TO_14 = 40;
const DEFAULT_MATURE_LIMIT = 80;

export function getWarmupInfo(inbox: WarmupInbox): WarmupInfo {
  const baseLimit = inbox.daily_limit ?? DEFAULT_MATURE_LIMIT;
  const override = !!inbox.daily_limit_override;

  if (override) {
    return {
      effectiveLimit: baseLimit,
      dayNumber: 999,
      phase: "matured",
      isOverride: true,
    };
  }

  const start = inbox.connected_at ?? inbox.created_at;
  if (!start) {
    return {
      effectiveLimit: Math.min(WARMUP_DAY_1_TO_7, baseLimit),
      dayNumber: 1,
      phase: "day1to7",
      isOverride: false,
    };
  }

  const startMs = new Date(start).getTime();
  const diffDays = Math.floor((Date.now() - startMs) / (1000 * 60 * 60 * 24)) + 1;

  if (diffDays <= 7) {
    return {
      effectiveLimit: Math.min(WARMUP_DAY_1_TO_7, baseLimit),
      dayNumber: diffDays,
      phase: "day1to7",
      isOverride: false,
    };
  }
  if (diffDays <= 14) {
    return {
      effectiveLimit: Math.min(WARMUP_DAY_8_TO_14, baseLimit),
      dayNumber: diffDays,
      phase: "day8to14",
      isOverride: false,
    };
  }
  return {
    effectiveLimit: baseLimit,
    dayNumber: diffDays,
    phase: "matured",
    isOverride: false,
  };
}

export function getEffectiveDailyLimit(inbox: WarmupInbox): number {
  return getWarmupInfo(inbox).effectiveLimit;
}
