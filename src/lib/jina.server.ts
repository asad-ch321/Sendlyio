/**
 * Jina Reader client — scrapes a URL and returns clean markdown.
 *
 * Reads JINA_API_KEY from process.env at call time.
 * Docs: https://jina.ai/reader/
 *
 * Endpoint: https://r.jina.ai/{url}
 * Returns markdown text (or LLM-friendly structured output).
 */

export type JinaScrapeResult = {
  url: string;
  markdown: string | null;
  title: string | null;
  error: string | null;
};

const JINA_BASE = "https://r.jina.ai/";
const MAX_CHARS = 4000; // cap so we don't blow downstream AI token budgets

export function isJinaConfigured(): boolean {
  return Boolean(process.env.JINA_API_KEY && process.env.JINA_API_KEY.trim().length > 0);
}

export class JinaNotConfiguredError extends Error {
  constructor() {
    super("Jina API key not configured. Add JINA_API_KEY in Settings → Integrations.");
    this.name = "JinaNotConfiguredError";
  }
}

function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Scrape a single URL via Jina Reader. Retries 2x on 429/5xx.
 */
export async function scrapeUrl(rawUrl: string): Promise<JinaScrapeResult> {
  const key = process.env.JINA_API_KEY;
  if (!key) throw new JinaNotConfiguredError();

  const url = normalizeUrl(rawUrl);
  if (!url) {
    return { url: rawUrl, markdown: null, title: null, error: "Empty URL" };
  }

  const target = `${JINA_BASE}${url}`;
  let lastErr: string | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(target, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "text/plain",
          "X-Return-Format": "markdown",
        },
      });

      if (res.status === 429 || res.status >= 500) {
        lastErr = `Jina HTTP ${res.status}`;
        await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
        continue;
      }
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        return {
          url,
          markdown: null,
          title: null,
          error: `Jina HTTP ${res.status}: ${text.slice(0, 200)}`,
        };
      }

      const text = await res.text();
      // Reader output starts with "Title: ..." then "URL Source: ..." then "Markdown Content:"
      const titleMatch = text.match(/^Title:\s*(.+)$/m);
      const markdownIdx = text.indexOf("Markdown Content:");
      const md = markdownIdx >= 0 ? text.slice(markdownIdx + "Markdown Content:".length).trim() : text.trim();

      return {
        url,
        markdown: md.slice(0, MAX_CHARS),
        title: titleMatch?.[1]?.trim() ?? null,
        error: null,
      };
    } catch (e: unknown) {
      lastErr = e instanceof Error ? e.message : String(e);
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
    }
  }

  return {
    url,
    markdown: null,
    title: null,
    error: lastErr ?? "Jina request failed after retries",
  };
}

/**
 * Scrape multiple URLs with bounded concurrency.
 */
export async function scrapeUrlsBatch(
  urls: string[],
  concurrency = 3,
): Promise<JinaScrapeResult[]> {
  if (!isJinaConfigured()) throw new JinaNotConfiguredError();

  const results: JinaScrapeResult[] = new Array(urls.length);
  let index = 0;

  async function worker() {
    while (true) {
      const i = index++;
      if (i >= urls.length) return;
      results[i] = await scrapeUrl(urls[i]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, urls.length) }, worker);
  await Promise.all(workers);
  return results;
}
