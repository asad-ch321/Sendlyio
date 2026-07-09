import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { decryptToken } from "@/lib/oauth-crypto.server";

/**
 * Minimal client for REMOTE MCP servers (Streamable HTTP, with SSE fallback).
 *
 * Serverless-friendly: every call connects fresh, does its work, and closes —
 * no persistent connection is kept across requests. Local/stdio servers are not
 * supported (the app can't spawn processes); only URL-based servers work.
 */

const CLIENT_INFO = { name: "sendlyio", version: "1.0.0" };
const CALL_TIMEOUT_MS = 20000;

export type McpToolInfo = { name: string; description?: string; inputSchema?: unknown };

function makeTransport(url: string, token: string | null, kind: "http" | "sse") {
  const requestInit: RequestInit | undefined = token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined;
  const u = new URL(url);
  return kind === "http"
    ? new StreamableHTTPClientTransport(u, { requestInit })
    : new SSEClientTransport(u, { requestInit });
}

/** Connect to a remote MCP server — Streamable HTTP first, SSE as a fallback. */
async function connect(url: string, token: string | null): Promise<Client> {
  let lastErr: unknown;
  // A transient fetch failure on the first attempt is common; retry HTTP once.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const client = new Client(CLIENT_INFO, { capabilities: {} });
      await client.connect(makeTransport(url, token, "http"));
      return client;
    } catch (e) {
      lastErr = e;
    }
  }
  // Legacy SSE fallback for servers that don't speak Streamable HTTP.
  try {
    const client = new Client(CLIENT_INFO, { capabilities: {} });
    await client.connect(makeTransport(url, token, "sse"));
    return client;
  } catch (e) {
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr ?? e));
  }
}

/** Connect and list the server's tools. Throws on failure. */
export async function discoverMcpTools(url: string, token: string | null): Promise<McpToolInfo[]> {
  const client = await connect(url, token);
  try {
    const res = await client.listTools();
    return (res.tools ?? []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    }));
  } finally {
    await client.close().catch(() => {});
  }
}

// ── Agent toolset ────────────────────────────────────────────────────────────

type GwTool = { type: "function"; function: { name: string; description?: string; parameters: any } };

export type McpToolset = {
  toolDefs: GwTool[];
  /** Appended to the strategist's system prompt so it knows the available tools. */
  promptBlock: string;
  /** Execute a gateway tool name against the right MCP server. */
  dispatch: (gatewayToolName: string, args: Record<string, unknown>) => Promise<string>;
};

const MAX_AGENT_TOOLS = 24;

/**
 * Build the campaign agent's MCP toolset from the user's ENABLED, healthy
 * servers (using their cached tool list). Returns an empty toolset when the
 * user has none — callers then behave exactly as before.
 */
export async function loadMcpToolset(supabase: any, userId: string): Promise<McpToolset> {
  const { data } = await supabase
    .from("mcp_servers")
    .select("name, url, auth_token_encrypted, tools")
    .eq("user_id", userId)
    .eq("enabled", true)
    .eq("status", "ok");

  const servers = (data ?? []) as {
    name: string;
    url: string;
    auth_token_encrypted: string | null;
    tools: { name: string; description?: string | null; inputSchema?: unknown }[];
  }[];

  const toolDefs: GwTool[] = [];
  const promptLines: string[] = [];
  const map = new Map<string, { url: string; token: string | null; realName: string }>();

  for (let si = 0; si < servers.length; si++) {
    const s = servers[si];
    const token = s.auth_token_encrypted ? decryptToken(s.auth_token_encrypted) : null;
    for (const t of s.tools ?? []) {
      if (toolDefs.length >= MAX_AGENT_TOOLS) break;
      const gwName = `mcp_${si}_${(t.name || "tool").replace(/[^a-zA-Z0-9_-]/g, "_")}`.slice(0, 60);
      map.set(gwName, { url: s.url, token, realName: t.name });
      const desc = `[${s.name}] ${t.description ?? t.name}`.slice(0, 300);
      toolDefs.push({
        type: "function",
        function: {
          name: gwName,
          description: desc,
          parameters: t.inputSchema ?? { type: "object", properties: {} },
        },
      });
      promptLines.push(`- ${gwName}: ${desc}`);
    }
  }

  const promptBlock = toolDefs.length
    ? `\n\nCONNECTED MCP TOOLS: the user has linked these external tools. Use them when they'd genuinely help research or enrich the campaign (e.g. look up the company, fetch data). When you use one, briefly tell the user. Don't over-call — a tool call or two is plenty.\n${promptLines.join("\n")}`
    : "";

  return {
    toolDefs,
    promptBlock,
    dispatch: async (gwName, args) => {
      const m = map.get(gwName);
      if (!m) return `Unknown tool: ${gwName}`;
      try {
        return await callMcpTool(m.url, m.token, m.realName, args);
      } catch (e) {
        return `Tool error: ${e instanceof Error ? e.message : String(e)}`;
      }
    },
  };
}

/** Call one tool and return its output flattened to text (for the LLM). */
export async function callMcpTool(
  url: string,
  token: string | null,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  const client = await connect(url, token);
  try {
    const res: any = await client.callTool({ name, arguments: args }, undefined, {
      timeout: CALL_TIMEOUT_MS,
    });
    const parts = Array.isArray(res?.content) ? res.content : [];
    const text = parts
      .map((p: any) => (p?.type === "text" ? p.text : JSON.stringify(p)))
      .filter(Boolean)
      .join("\n");
    return text || JSON.stringify(res ?? {});
  } finally {
    await client.close().catch(() => {});
  }
}
