// Direct Google Gemini wrapper — used for non-1st-email AI tasks.
// Uses Gemini's OpenAI-compatible /chat/completions endpoint.

const GATEWAY_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const DEFAULT_MODEL = "gemini-2.5-flash";

function getKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");
  return key;
}

// Gemini's OpenAI-compatible endpoint expects bare model ids (no "google/" prefix).
function normalizeModel(model?: string): string {
  return (model ?? DEFAULT_MODEL).replace(/^google\//, "");
}

export type GeminiMessage = { role: "system" | "user" | "assistant"; content: string };

export type GeminiTool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
};

export async function callGemini(opts: {
  model?: string;
  system?: string;
  messages: GeminiMessage[];
  tools?: GeminiTool[];
  tool_choice?: "auto" | "none" | { type: "function"; function: { name: string } };
  response_format?: { type: "json_object" };
  max_tokens?: number;
  temperature?: number;
}): Promise<{ text: string; tool_call?: { id: string; name: string; arguments: string } }> {
  const messages = opts.system
    ? [{ role: "system" as const, content: opts.system }, ...opts.messages]
    : opts.messages;

  const body: Record<string, unknown> = {
    model: normalizeModel(opts.model),
    messages,
    max_tokens: opts.max_tokens ?? 1024,
    temperature: opts.temperature ?? 0.3,
  };
  if (opts.tools?.length) body.tools = opts.tools;
  if (opts.tool_choice) body.tool_choice = opts.tool_choice;
  if (opts.response_format) body.response_format = opts.response_format;

  const res = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getKey()}`,
    },
    body: JSON.stringify(body),
  });

  if (res.status === 429) throw new Error("AI rate limit reached. Try again in a moment.");
  if (res.status === 401) throw new Error("AI API key invalid.");
  if (res.status === 402) throw new Error("AI credits exhausted. Add credits in workspace billing.");
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`AI gateway error: ${res.status} ${txt.slice(0, 300)}`);
  }

  const json = await res.json();
  const choice = json.choices?.[0];
  const message = choice?.message;
  const text = message?.content ?? "";
  const toolCall = message?.tool_calls?.[0];
  return {
    text,
    tool_call: toolCall
      ? { id: toolCall.id, name: toolCall.function?.name, arguments: toolCall.function?.arguments }
      : undefined,
  };
}

/**
 * Parse a JSON object out of a model response that may be wrapped in markdown
 * fences or padded with stray prose. Falls back to the first {...} block.
 * Throws "AI returned invalid JSON" if nothing parses.
 */
export function looseJsonParse<T = any>(text: string): T {
  const cleaned = (text ?? "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/, "")
    .replace(/\s*```$/, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Grab the largest {...} span (handles leading/trailing prose).
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(cleaned.slice(first, last + 1)) as T;
      } catch {
        /* fall through */
      }
    }
    throw new Error("AI returned invalid JSON");
  }
}

/** Ask Gemini for a JSON object. Forces JSON mode + strips markdown fences. */
export async function callGeminiJson<T = any>(opts: {
  system: string;
  user: string;
  max_tokens?: number;
  temperature?: number;
}): Promise<T> {
  const r = await callGemini({
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
    response_format: { type: "json_object" },
    max_tokens: opts.max_tokens ?? 1024,
    temperature: opts.temperature ?? 0.3,
  });
  return looseJsonParse<T>(r.text);
}

/** Force a single tool call and return its parsed arguments. */
export async function callGeminiTool<T = any>(opts: {
  system: string;
  user: string;
  tool: GeminiTool;
  max_tokens?: number;
  temperature?: number;
}): Promise<T> {
  const r = await callGemini({
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
    tools: [opts.tool],
    tool_choice: { type: "function", function: { name: opts.tool.function.name } },
    max_tokens: opts.max_tokens ?? 1500,
    temperature: opts.temperature ?? 0.3,
  });
  if (!r.tool_call) throw new Error("AI did not return a tool call");
  try {
    return JSON.parse(r.tool_call.arguments) as T;
  } catch {
    throw new Error("AI returned invalid tool arguments");
  }
}

export function isGeminiAvailable(): boolean {
  return !!process.env.GEMINI_API_KEY;
}
