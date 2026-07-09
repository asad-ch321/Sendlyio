import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { encryptToken, decryptToken } from "@/lib/oauth-crypto.server";
import { discoverMcpTools } from "@/lib/mcp.server";

const AddSchema = z.object({
  name: z.string().min(1).max(80),
  url: z.string().url().max(500),
  token: z.string().max(2000).optional().default(""),
});

/** Try to connect + list tools; returns a status patch for the row. */
async function probe(url: string, token: string | null) {
  try {
    const tools = await discoverMcpTools(url, token);
    return {
      status: "ok" as const,
      tools: tools.map((t) => ({ name: t.name, description: t.description ?? null, inputSchema: t.inputSchema ?? null })),
      last_error: null as string | null,
      last_checked_at: new Date().toISOString(),
    };
  } catch (e) {
    return {
      status: "error" as const,
      tools: [] as { name: string; description: string | null; inputSchema: unknown }[],
      last_error: (e instanceof Error ? e.message : String(e)).slice(0, 300),
      last_checked_at: new Date().toISOString(),
    };
  }
}

/** Add a remote MCP server, then probe it so the user sees its tools/status. */
export const addMcpServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => AddSchema.parse(d))
  .handler(async ({ data, context }) => {
    const token = data.token.trim() || null;
    const probed = await probe(data.url, token);

    const { data: row, error } = await (context.supabase as any)
      .from("mcp_servers")
      .insert({
        user_id: context.userId,
        name: data.name.trim(),
        url: data.url.trim(),
        auth_token_encrypted: token ? encryptToken(token) : null,
        enabled: true,
        tools: probed.tools,
        status: probed.status,
        last_error: probed.last_error,
        last_checked_at: probed.last_checked_at,
      })
      .select("id, name, url, enabled, status, tools, last_error, last_checked_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const listMcpServers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any)
      .from("mcp_servers")
      .select("id, name, url, enabled, status, tools, last_error, last_checked_at, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as any[];
  });

export const deleteMcpServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any)
      .from("mcp_servers")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleMcpServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any)
      .from("mcp_servers")
      .update({ enabled: data.enabled })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Re-probe a saved server and persist the fresh status/tools. */
export const testMcpServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row } = await (context.supabase as any)
      .from("mcp_servers")
      .select("url, auth_token_encrypted")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!row) throw new Error("Server not found.");

    const token = row.auth_token_encrypted ? decryptToken(row.auth_token_encrypted) : null;
    const probed = await probe(row.url, token);

    const { error } = await (context.supabase as any)
      .from("mcp_servers")
      .update({
        status: probed.status,
        tools: probed.tools,
        last_error: probed.last_error,
        last_checked_at: probed.last_checked_at,
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return {
      status: probed.status,
      tools: probed.tools.map((t) => ({ name: t.name, description: t.description })),
      last_error: probed.last_error,
    };
  });
