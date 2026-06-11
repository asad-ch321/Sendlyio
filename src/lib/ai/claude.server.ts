// Anthropic Claude Haiku wrapper — server only.
// All Sendlyio AI calls route through here.

const ENDPOINT = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-4-5";

export type ClaudeMessage = {
  role: "user" | "assistant";
  content: string | ClaudeContentBlock[];
};

export type ClaudeContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: any }
  | { type: "tool_result"; tool_use_id: string; content: string };

export type ClaudeTool = {
  name: string;
  description?: string;
  input_schema: Record<string, any>;
};

export type ClaudeToolChoice =
  | { type: "auto" }
  | { type: "any" }
  | { type: "tool"; name: string };

export type ClaudeCallOpts = {
  system?: string;
  messages: ClaudeMessage[];
  tools?: ClaudeTool[];
  tool_choice?: ClaudeToolChoice;
  max_tokens?: number;
  model?: string;
};

export type ClaudeResult = {
  text: string;
  tool_use: { id: string; name: string; input: any } | null;
  raw: any;
};

export function isClaudeAvailable(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

export async function callClaude(opts: ClaudeCallOpts): Promise<ClaudeResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not configured");

  const body: Record<string, any> = {
    model: opts.model ?? DEFAULT_MODEL,
    max_tokens: opts.max_tokens ?? 1024,
    messages: opts.messages,
  };
  if (opts.system) body.system = opts.system;
  if (opts.tools?.length) body.tools = opts.tools;
  if (opts.tool_choice) body.tool_choice = opts.tool_choice;

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (res.status === 429) throw new Error("AI rate limit reached. Try again in a moment.");
  if (res.status === 401) throw new Error("Claude API key invalid. Check your Anthropic credentials.");
  if (res.status === 402 || res.status === 529)
    throw new Error("AI credits exhausted or overloaded. Try again later.");
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Claude API error: ${res.status} ${txt.slice(0, 300)}`);
  }

  const json = await res.json();
  let text = "";
  let toolUse: ClaudeResult["tool_use"] = null;
  for (const block of json.content ?? []) {
    if (block.type === "text") text += block.text;
    else if (block.type === "tool_use")
      toolUse = { id: block.id, name: block.name, input: block.input };
  }
  return { text, tool_use: toolUse, raw: json };
}

/** Convenience: ask Claude for a JSON object. Strips markdown fences. */
export async function callClaudeJson<T = any>(opts: {
  system: string;
  user: string;
  max_tokens?: number;
}): Promise<T> {
  const sys = `${opts.system}\n\nReturn ONLY valid JSON. No prose, no markdown fences.`;
  const r = await callClaude({
    system: sys,
    messages: [{ role: "user", content: opts.user }],
    max_tokens: opts.max_tokens ?? 1024,
  });
  const cleaned = r.text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/, "")
    .replace(/\s*```$/, "")
    .trim();
  // Try direct parse; fallback to first {...} block
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]) as T; } catch { /* fall through */ }
    }
    throw new Error("Claude returned invalid JSON");
  }
}

/** Convenience: force a single tool call and return its parsed input. */
export async function callClaudeTool<T = any>(opts: {
  system: string;
  user: string;
  tool: ClaudeTool;
  max_tokens?: number;
}): Promise<T> {
  const r = await callClaude({
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
    tools: [opts.tool],
    tool_choice: { type: "tool", name: opts.tool.name },
    max_tokens: opts.max_tokens ?? 1500,
  });
  if (!r.tool_use) throw new Error("Claude did not return a tool_use block");
  return r.tool_use.input as T;
}

/** Back-compat: generate {subject, body} email. */
export async function generateEmailWithClaude(opts: {
  system: string;
  user: string;
}): Promise<{ subject: string; body: string }> {
  const parsed = await callClaudeJson<{ subject?: string; body?: string }>({
    system: opts.system,
    user: opts.user,
  });
  return {
    subject: parsed.subject || "Quick question",
    body: parsed.body || "",
  };
}
