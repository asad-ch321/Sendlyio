import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { encryptToken } from "./oauth-crypto.server";

const SmtpInput = z.object({
  email: z.string().email(),
  display_name: z.string().max(100).optional().default(""),
  smtp_host: z.string().min(1).max(255),
  smtp_port: z.number().int().min(1).max(65535),
  smtp_user: z.string().min(1).max(255),
  smtp_password: z.string().min(1).max(500),
  smtp_secure: z.boolean().default(true),
  imap_host: z.string().max(255).optional().default(""),
  imap_port: z.number().int().min(1).max(65535).optional(),
  imap_user: z.string().max(255).optional().default(""),
  imap_password: z.string().max(500).optional().default(""),
  imap_secure: z.boolean().default(true),
  daily_limit: z.number().int().min(1).max(2000).default(50),
});

export const connectSmtpInbox = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => SmtpInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("inboxes").insert({
      user_id: userId,
      provider: "smtp",
      email: data.email,
      display_name: data.display_name || null,
      smtp_host: data.smtp_host,
      smtp_port: data.smtp_port,
      smtp_user: data.smtp_user,
      smtp_password_encrypted: encryptToken(data.smtp_password),
      smtp_secure: data.smtp_secure,
      imap_host: data.imap_host || null,
      imap_port: data.imap_port ?? null,
      imap_user: data.imap_user || null,
      imap_password_encrypted: data.imap_password ? encryptToken(data.imap_password) : null,
      imap_secure: data.imap_secure,
      daily_limit: data.daily_limit,
      status: "active",
    });
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const deleteInbox = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inboxId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("inboxes").delete().eq("id", data.inboxId).eq("user_id", userId);
    if (error) throw new Error(error.message);

    // Prune the deleted inbox from every campaign that referenced it. Without this,
    // campaigns.inbox_ids keeps pointing at a now-missing row — the inbox still shows
    // "connected" on /inboxes (a fresh reconnect mints a new id) while the campaign
    // fails to launch with "No active inboxes" / the send hook throws "Inbox not found".
    const { data: affected, error: fetchErr } = await supabase
      .from("campaigns")
      .select("id, inbox_ids")
      .eq("user_id", userId)
      .contains("inbox_ids", [data.inboxId]);
    if (fetchErr) throw new Error(fetchErr.message);
    for (const c of affected ?? []) {
      const next = ((c.inbox_ids ?? []) as string[]).filter((id) => id !== data.inboxId);
      const { error: updErr } = await supabase
        .from("campaigns")
        .update({ inbox_ids: next })
        .eq("id", c.id)
        .eq("user_id", userId);
      if (updErr) throw new Error(updErr.message);
    }
    return { success: true };
  });

export const listInboxes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("inboxes")
      .select(
        "id, email, display_name, provider, status, daily_limit, daily_limit_override, connected_at, sent_today, health_score, created_at, imap_host, last_error",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const updateInboxLimits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        inboxId: z.string().uuid(),
        daily_limit: z.number().int().min(1).max(2000).optional(),
        daily_limit_override: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const patch: { daily_limit?: number; daily_limit_override?: boolean } = {};
    if (typeof data.daily_limit === "number") patch.daily_limit = data.daily_limit;
    if (typeof data.daily_limit_override === "boolean")
      patch.daily_limit_override = data.daily_limit_override;
    if (Object.keys(patch).length === 0) return { success: true };
    const { error } = await supabase
      .from("inboxes")
      .update(patch)
      .eq("id", data.inboxId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const resumeInbox = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ inboxId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("inboxes")
      .update({ status: "active", last_error: null })
      .eq("id", data.inboxId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

