// Lovable AI Gateway wrapper — Gemini for non-1st-email AI tasks.
// Uses OpenAI-compatible /chat/completions via Lovable AI Gateway.

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-3.5-flash";

function getKey(): string {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("LOVABLE_API_KEY not configured");
  return key;
}

type GeminiMessage = { role: "system" | "user" | "assistant"; content: string };

type GeminiTool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
};

async function chatCompletion(opts: {
  model?: string;
  messages: GeminiMessage[];
  tools?: GeminiTool[];
  tool_choice?: "auto" | "none" | { type: "function"; function: { name: string } };
  max_tokens?: number;
  temperature?: number;
  response_format?: { type: "json_object" } | { type: "text" };
}): Promise<{ text: string; tool_call?: { id: string; name: string; arguments: string } }> {
  const body: Record<string, unknown> = {
    model: opts.model ?? DEFAULT_MODEL,
    messages: opts.messages,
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
      "Lovable-API-Key": getKey(),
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

/** Ask Gemini for a JSON object. Strips markdown fences. */
export async function callGeminiJson<T = any>(opts: {
  system: string;
  user: string;
  max_tokens?: number;
  temperature?: number;
}): Promise<T> {
  const r = await chatCompletion({
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ],
    response_format: { type: "json_object" },
    max_tokens: opts.max_tokens ?? 1024,
    temperature: opts.temperature ?? 0.3,
  });
  const cleaned = r.text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/, "")
    .replace(/\s*```$/, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]) as T;
      } catch {
        /* fall through */
      }
    }
    throw new Error("AI returned invalid JSON");
  }
}

/** Force a single tool call and return its parsed arguments. */
export async function callGeminiTool<T = any>(opts: {
  system: string;
  user: string;
  tool: GeminiTool;
  max_tokens?: number;
  temperature?: number;
}): Promise<T> {
  const r = await chatCompletion({
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ],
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
  return !!process.env.LOVABLE_API_KEY;
}
