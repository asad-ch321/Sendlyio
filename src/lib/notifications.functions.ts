import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("notifications")
      .select("id, type, title, body, link, severity, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) throw new Error(error.message);
    const unread = (data ?? []).filter((n) => !n.read_at).length;
    return { items: data ?? [], unread };
  });

export const markRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .in("id", data.ids)
      .is("read_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const markAllRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .is("read_at", null);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const BroadcastSchema = z.object({
  title: z.string().min(1).max(140),
  body: z.string().max(2000).optional().nullable(),
  link: z.string().max(500).optional().nullable(),
  severity: z.enum(["info", "success", "warning", "error"]).default("info"),
  target_type: z.enum(["all", "user", "plan"]),
  target_value: z.string().max(255).optional().nullable(),
});

export const adminSendBroadcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => BroadcastSchema.parse(d))
  .handler(async ({ data, context }) => {
    // verify admin
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const isAdmin = (roles ?? []).some((r: any) => r.role === "admin");
    if (!isAdmin) throw new Error("Forbidden");

    if (data.target_type === "user" && !data.target_value) throw new Error("user target_value required");
    if (data.target_type === "plan" && !data.target_value) throw new Error("plan target_value required");

    // Service-role RPC (locked to service_role). Admin already verified above;
    // the function also re-checks has_role(_admin,'admin') as defense in depth.
    const { data: result, error } = await (supabaseAdmin.rpc as any)("send_admin_broadcast", {
      _admin: context.userId,
      _title: data.title,
      _body: (data.body ?? "") as string,
      _link: (data.link ?? "") as string,
      _severity: data.severity,
      _target_type: data.target_type,
      _target_value: (data.target_value ?? "") as string,
    });
    if (error) throw new Error(error.message);
    return result as unknown as { ok: boolean; broadcast_id?: string; recipients_count?: number; error?: string };
  });

export const listAdminBroadcasts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (!(roles ?? []).some((r: any) => r.role === "admin")) throw new Error("Forbidden");

    const { data, error } = await context.supabase
      .from("admin_broadcasts")
      .select("id, title, body, link, severity, target_type, target_value, recipients_count, created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return { items: data ?? [] };
  });

const SearchSchema = z.object({ q: z.string().min(1).max(120) });

export const adminSearchUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => SearchSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (!(roles ?? []).some((r: any) => r.role === "admin")) throw new Error("Forbidden");

    const { data: rows, error } = await supabaseAdmin
      .from("profiles")
      .select("id, email")
      .ilike("email", `%${data.q}%`)
      .limit(10);
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });
