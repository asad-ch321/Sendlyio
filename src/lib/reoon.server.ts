/**
 * Reoon Email Verifier client.
 *
 * Reads REOON_API_KEY from process.env at call time.
 * Throws a clear error when missing so the UI can show a friendly setup prompt.
 *
 * Uses the single-email power endpoint with normalized status mapping.
 * Docs: https://emailverifier.reoon.com/
 */

export type ReoonStatus =
  | "valid"
  | "invalid"
  | "risky"
  | "disposable"
  | "role"
  | "unknown";

export type ReoonVerifyResult = {
  email: string;
  status: ReoonStatus;
  raw_status: string | null;
  is_safe_to_send: boolean;
  error: string | null;
};

const REOON_BASE = "https://emailverifier.reoon.com/api/v1/verify";

// Reoon power-mode statuses: safe, invalid, disabled, disposable, inbox_full,
// catch_all, role_account, spamtrap, unknown. "risky" here means catch-all: the
// domain accepts any address, so the mailbox can't be confirmed (most are real).
export function mapStatus(raw: string | undefined | null): ReoonStatus {
  if (!raw) return "unknown";
  const s = raw.toLowerCase().trim();
  if (s === "safe" || s === "valid" || s === "deliverable") return "valid";
  // A spamtrap or a disabled mailbox must never be emailed: treat as invalid.
  if (s === "invalid" || s === "undeliverable" || s === "spamtrap" || s === "disabled") return "invalid";
  if (s === "risky" || s === "catch_all" || s === "catchall" || s === "accept_all") return "risky";
  if (s === "disposable") return "disposable";
  if (s === "role" || s === "role_account" || s === "role_based" || s === "role-based") return "role";
  // inbox_full is a real mailbox that is temporarily full; sending is allowed.
  return "unknown";
}

export function isReoonConfigured(): boolean {
  return Boolean(process.env.REOON_API_KEY && process.env.REOON_API_KEY.trim().length > 0);
}

export class ReoonNotConfiguredError extends Error {
  constructor() {
    super("Reoon API key not configured. Add REOON_API_KEY in Settings → Integrations.");
    this.name = "ReoonNotConfiguredError";
  }
}

/**
 * Verify a single email address.
 * Retries up to 2 times on 429/5xx with exponential backoff.
 */
export async function verifyEmail(email: string): Promise<ReoonVerifyResult> {
  const key = process.env.REOON_API_KEY;
  if (!key) throw new ReoonNotConfiguredError();

  const url = `${REOON_BASE}/?email=${encodeURIComponent(email)}&key=${encodeURIComponent(key)}&mode=power`;

  let lastErr: string | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { method: "GET" });
      if (res.status === 429 || res.status >= 500) {
        lastErr = `Reoon HTTP ${res.status}`;
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
        continue;
      }
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        return {
          email,
          status: "unknown",
          raw_status: null,
          is_safe_to_send: false,
          error: `Reoon HTTP ${res.status}: ${text.slice(0, 200)}`,
        };
      }
      const json = (await res.json()) as Record<string, unknown>;
      const rawStatus = (json.status as string) ?? (json.result as string) ?? null;
      const mapped = mapStatus(rawStatus);
      return {
        email,
        status: mapped,
        raw_status: rawStatus,
        is_safe_to_send: mapped === "valid",
        error: null,
      };
    } catch (e: unknown) {
      lastErr = e instanceof Error ? e.message : String(e);
      await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
    }
  }

  return {
    email,
    status: "unknown",
    raw_status: null,
    is_safe_to_send: false,
    error: lastErr ?? "Reoon request failed after retries",
  };
}

/**
 * Verify a batch of emails with bounded concurrency.
 */
export async function verifyEmailsBatch(
  emails: string[],
  concurrency = 5,
): Promise<ReoonVerifyResult[]> {
  if (!isReoonConfigured()) throw new ReoonNotConfiguredError();

  const results: ReoonVerifyResult[] = new Array(emails.length);
  let index = 0;

  async function worker() {
    while (true) {
      const i = index++;
      if (i >= emails.length) return;
      results[i] = await verifyEmail(emails[i]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, emails.length) }, worker);
  await Promise.all(workers);
  return results;
}
