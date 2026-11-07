/**
 * TinyFish Fetch client — turns a URL into clean markdown for AI personalization.
 *
 * Reads TINYFISH_API_KEY from process.env at call time.
 * Docs: https://docs.tinyfish.ai/fetch-api
 * Endpoint: POST https://api.fetch.tinyfish.ai  (header X-API-Key, body {urls, format})
 *
 * Free up to 1,000 URLs a day (resets 00:00 UTC); past that a positive TinyFish
 * wallet balance is needed or the API answers 402 INSUFFICIENT_CREDITS.
 * Pages behind a login (LinkedIn profiles) come back as `login_required`.
 */

export type ScrapeResult = {
  url: string;
  markdown: string | null;
  title: string | null;
  error: string | null;
};

const FETCH_ENDPOINT = "https://api.fetch.tinyfish.ai";
const MAX_CHARS = 4000; // cap so we don't blow downstream AI token budgets
const PER_URL_TIMEOUT_MS = 30_000;
const REQUEST_TIMEOUT_MS = 60_000;

export function isTinyfishConfigured(): boolean {
  return Boolean(process.env.TINYFISH_API_KEY && process.env.TINYFISH_API_KEY.trim().length > 0);
}

export class TinyfishNotConfiguredError extends Error {
  constructor() {
    super("TinyFish API key not configured. Add TINYFISH_API_KEY in Settings → Integrations.");
    this.name = "TinyfishNotConfiguredError";
  }
}

function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

type FetchResponse = {
  results?: { url?: string; final_url?: string; title?: string | null; text?: string | null }[];
  errors?: { url?: string; code?: string; message?: string }[];
};

/**
 * Fetch a single URL via TinyFish. Retries 2x on 429/5xx and network errors.
 */
export async function scrapeUrl(rawUrl: string): Promise<ScrapeResult> {
  const key = process.env.TINYFISH_API_KEY;
  if (!key) throw new TinyfishNotConfiguredError();

  const url = normalizeUrl(rawUrl);
  if (!url) return { url: rawUrl, markdown: null, title: null, error: "Empty URL" };

  let lastErr: string | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(FETCH_ENDPOINT, {
        method: "POST",
        headers: { "X-API-Key": key, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ urls: [url], format: "markdown", per_url_timeout_ms: PER_URL_TIMEOUT_MS }),
        signal: controller.signal,
      });

      if (res.status === 402) {
        return {
          url, markdown: null, title: null,
          error: "TinyFish daily free limit (1,000 URLs) used up and the wallet is empty. Top up at agent.tinyfish.ai or try again after 00:00 UTC.",
        };
      }
      if (res.status === 429 || res.status >= 500) {
        lastErr = `TinyFish HTTP ${res.status}`;
        const retryAfter = Number(res.headers.get("Retry-After"));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 700 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 10_000)));
        continue;
      }
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        return { url, markdown: null, title: null, error: `TinyFish HTTP ${res.status}: ${text.slice(0, 200)}` };
      }

      const json = (await res.json()) as FetchResponse;
      const hit = json.results?.[0];
      if (hit?.text) {
        return { url, markdown: hit.text.trim().slice(0, MAX_CHARS), title: hit.title?.trim() || null, error: null };
      }
      const err = json.errors?.[0];
      return {
        url, markdown: null, title: hit?.title ?? null,
        error: err ? `TinyFish ${err.code ?? "error"}${err.message ? `: ${err.message.slice(0, 160)}` : ""}` : "TinyFish returned no content",
      };
    } catch (e: unknown) {
      lastErr = e instanceof Error ? (e.name === "AbortError" ? "TinyFish request timed out" : e.message) : String(e);
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
    } finally {
      clearTimeout(timer);
    }
  }

  return { url, markdown: null, title: null, error: lastErr ?? "TinyFish request failed after retries" };
}

/** LinkedIn profiles sit behind a login wall TinyFish can't pass; skip them to save the daily quota. */
export function isLoginWalled(rawUrl: string): boolean {
  return /(^|\.|\/\/)linkedin\.com\//i.test(rawUrl.trim());
}
