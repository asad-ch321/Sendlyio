import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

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
