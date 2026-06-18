// Vercel AI Gateway client — server only.
// All Sendlyio AI calls route through here via the OpenAI-compatible
// chat-completions endpoint. One key (AI_GATEWAY_API_KEY) reaches every model;
// model ids use the gateway's "creator/model" form (e.g. "anthropic/claude-haiku-4.5").
// Docs: https://vercel.com/docs/ai-gateway/sdks-and-apis/openai-chat-completions

const GATEWAY_URL = "https://ai-gateway.vercel.sh/v1/chat/completions";

/**
 * Model assignments by workload:
 *  - chat:  interactive campaign strategist. Needs reliable instruction-following
 *           (the agent must emit OPTIONS:/PLAN: lines + tool calls); claude-haiku
 *           follows the format well and is fast. (DeepSeek ignored the format.)
 *  - batch: background generation/qualify/classify — quality matters, latency doesn't.
 *  - email: the high-impact first cold email — premium copy.
 */
export const MODELS = {
  chat: "anthropic/claude-haiku-4.5",
  batch: "deepseek/deepseek-v4-pro",
  email: "anthropic/claude-haiku-4.5",
} as const;

const DEFAULT_MODEL = MODELS.batch;

function getKey(): string {
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key) throw new Error("AI_GATEWAY_API_KEY not configured");
  return key;
}

export type GatewayMessage = { role: "system" | "user" | "assistant"; content: string };

export type GatewayTool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
};

export async function callGateway(opts: {
  model?: string;
  system?: string;
  messages: GatewayMessage[];
  tools?: GatewayTool[];
  tool_choice?: "auto" | "none" | { type: "function"; function: { name: string } };
  response_format?: { type: "json_object" };
  max_tokens?: number;
  temperature?: number;
}): Promise<{ text: string; tool_call?: { id: string; name: string; arguments: string } }> {
  const messages = opts.system
    ? [{ role: "system" as const, content: opts.system }, ...opts.messages]
    : opts.messages;

  const body: Record<string, unknown> = {
    model: opts.model ?? DEFAULT_MODEL,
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
  if (res.status === 402) throw new Error("AI credits exhausted. Add credits in AI Gateway billing.");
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

/**
 * Ask for a JSON object. We rely on the prompt ("return ONLY valid JSON") +
 * looseJsonParse to extract it, and deliberately do NOT send `response_format`:
 * some gateway models (e.g. deepseek-v4-pro) reject it with a 400
 * invalid_request_error, which previously broke spam-check and made every
 * qualify call fall back to "maybe".
 */
export async function callGatewayJson<T = any>(opts: {
  model?: string;
  system: string;
  user: string;
  max_tokens?: number;
  temperature?: number;
}): Promise<T> {
  const r = await callGateway({
    model: opts.model,
    system: `${opts.system}\n\nRespond with ONLY the JSON object — no markdown, no commentary.`,
    messages: [{ role: "user", content: opts.user }],
    max_tokens: opts.max_tokens ?? 1024,
    temperature: opts.temperature ?? 0.3,
  });
  return looseJsonParse<T>(r.text);
}

/** Force a single tool call and return its parsed arguments. */
export async function callGatewayTool<T = any>(opts: {
  model?: string;
  system: string;
  user: string;
  tool: GatewayTool;
  max_tokens?: number;
  temperature?: number;
}): Promise<T> {
  const r = await callGateway({
    model: opts.model,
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

export function isGatewayConfigured(): boolean {
  return !!process.env.AI_GATEWAY_API_KEY;
}
