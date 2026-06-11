// Anthropic Claude Haiku wrapper — server only
// Falls back gracefully when ANTHROPIC_API_KEY is missing

export type ClaudeEmailResult = {
  subject: string;
  body: string;
};

export async function generateEmailWithClaude(opts: {
  system: string;
  user: string;
}): Promise<ClaudeEmailResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY not configured");
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5",
      max_tokens: 1024,
      messages: [
        { role: "user", content: `${opts.system}\n\n${opts.user}` },
      ],
    }),
  });

  if (res.status === 429) throw new Error("Claude rate limit reached. Try again in a moment.");
  if (res.status === 401) throw new Error("Claude API key invalid. Check your Anthropic credentials.");
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Claude API error: ${res.status} ${body.slice(0, 200)}`);
  }

  const json = await res.json();
  const text = json.content?.[0]?.text ?? "";

  // Claude sometimes wraps JSON in markdown code blocks — strip them
  const cleaned = text
    .replace(/^```json\s*/, "")
    .replace(/^```\s*/, "")
    .replace(/\s*```$/, "")
    .trim();

  let parsed: { subject?: string; body?: string };
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Fallback: try to extract from plain text
    parsed = { subject: "Quick question", body: cleaned };
  }

  return {
    subject: parsed.subject || "Quick question",
    body: parsed.body || "",
  };
}

export function isClaudeAvailable(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}
