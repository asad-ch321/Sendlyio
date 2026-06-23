import { randomUUID } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { notifyUser } from "@/lib/notifications.server";

function appUrl(): string {
  return process.env.APP_URL ?? process.env.PUBLIC_APP_URL ?? "https://sendlyio.com";
}

function adminEmail(): string {
  return process.env.BUG_REPORT_EMAIL ?? "pabasad58@gmail.com";
}

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin only");
}

const SubmitInput = z.object({
  message: z.string().trim().min(5).max(5000),
  imageUrl: z.string().url().max(1000).optional().nullable(),
});

export const submitBugReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => SubmitInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: prof } = await supabase
      .from("profiles")
      .select("email")
      .eq("id", userId)
      .maybeSingle();
    const reporterEmail = prof?.email ?? null;

    const { data: row, error } = await supabase
      .from("bug_reports")
      .insert({
        user_id: userId,
        email: reporterEmail,
        message: data.message,
        image_url: data.imageUrl ?? null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Email the admin (best-effort — never fail the submission on email issues).
    try {
      const esc = (s: string) =>
        String(s)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      const img = data.imageUrl
        ? `<p style="margin:0 0 12px"><a href="${esc(data.imageUrl)}">View attached screenshot</a></p>`
        : "";
      const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px">
  <div style="font-weight:800;font-size:18px;color:#7c3aed;margin-bottom:16px">Sendlyio — Bug report</div>
  <p style="margin:0 0 6px;color:#64748b;font-size:13px">From: ${esc(reporterEmail ?? userId)}</p>
  <p style="margin:0 0 16px;color:#0f172a;font-size:15px;line-height:1.6;white-space:pre-wrap">${esc(data.message)}</p>
  ${img}
  <p style="margin:24px 0 0"><a href="${appUrl()}/admin/bugs" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px">Open in admin panel</a></p>
</div>`;
      await supabaseAdmin.rpc("enqueue_email", {
        queue_name: "transactional_emails",
        payload: {
          to: adminEmail(),
          subject: `🐛 New bug report${reporterEmail ? ` from ${reporterEmail}` : ""}`,
          html,
          message_id: randomUUID(),
          idempotency_key: randomUUID(),
          label: "bug_report",
          queued_at: new Date().toISOString(),
        },
      });
    } catch (e) {
      console.error("bug report admin email enqueue failed:", e instanceof Error ? e.message : e);
    }

    return { id: row.id };
  });

export const listBugReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("bug_reports")
      .select("id, user_id, email, message, image_url, status, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const updateBugReportStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), status: z.enum(["open", "resolved"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const { data: existing } = await supabaseAdmin
      .from("bug_reports")
      .select("user_id, status, message")
      .eq("id", data.id)
      .maybeSingle();

    const { error } = await supabaseAdmin
      .from("bug_reports")
      .update({ status: data.status })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    // Notify the reporter when their bug is freshly resolved (shows on their dashboard).
    if (data.status === "resolved" && existing && existing.status !== "resolved" && existing.user_id) {
      const snippet = (existing.message ?? "").slice(0, 80);
      await notifyUser(existing.user_id, {
        type: "product_update",
        title: "Your bug report was resolved ✅",
        body: snippet ? `"${snippet}${existing.message.length > 80 ? "…" : ""}"` : null,
        link: "/dashboard",
        severity: "success",
      });
    }
    return { ok: true };
  });

export const myBugReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("bug_reports")
      .select("id, message, image_url, status, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
