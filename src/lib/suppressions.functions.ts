import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// ---------- list / add / remove suppressions (authenticated) ----------

export const listSuppressions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("suppressions")
      .select("id, email, reason, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const addSuppression = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    email: z.string().email(),
    reason: z.enum(["unsubscribe", "bounce", "complaint", "manual"]).default("manual"),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("suppressions").upsert({
      user_id: userId,
      email: data.email.toLowerCase(),
      reason: data.reason,
    }, { onConflict: "user_id,email" });
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const removeSuppression = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("suppressions").delete()
      .eq("id", data.id).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const bulkAddSuppressions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      items: z
        .array(
          z.object({
            email: z.string().email().max(320),
            reason: z.enum(["unsubscribe", "bounce", "complaint", "manual"]).default("manual"),
          }),
        )
        .min(1)
        .max(5000),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const rows = data.items.map((i) => ({
      user_id: userId,
      email: i.email.toLowerCase(),
      reason: i.reason,
    }));
    let added = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const { error, count } = await supabase
        .from("suppressions")
        .upsert(chunk, { onConflict: "user_id,email", count: "exact" });
      if (error) throw new Error(error.message);
      added += count ?? chunk.length;
    }
    return { added };
  });

// ---------- generate unsubscribe URL (called by send pipeline / tools) ----------


export const createUnsubscribeToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    email: z.string().email(),
    leadId: z.string().uuid().optional(),
    campaignId: z.string().uuid().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const { error } = await supabaseAdmin.from("unsubscribe_tokens").insert({
      token,
      user_id: userId,
      lead_id: data.leadId ?? null,
      campaign_id: data.campaignId ?? null,
      email: data.email.toLowerCase(),
    });
    if (error) throw new Error(error.message);
    return { token };
  });

// ---------- public: resolve token + record opt-out ----------

export const lookupUnsubscribeToken = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ token: z.string().min(10).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("unsubscribe_tokens")
      .select("user_id, email, campaign_id")
      .eq("token", data.token)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    return { email: row.email };
  });

export const confirmUnsubscribe = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().min(10).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { data: row, error: e1 } = await supabaseAdmin
      .from("unsubscribe_tokens")
      .select("user_id, email, campaign_id")
      .eq("token", data.token)
      .maybeSingle();
    if (e1) throw new Error(e1.message);
    if (!row) throw new Error("Invalid or expired link");

    await supabaseAdmin.from("suppressions").upsert({
      user_id: row.user_id,
      email: row.email,
      reason: "unsubscribe",
      campaign_id: row.campaign_id,
    }, { onConflict: "user_id,email" });

    // Mark matching leads as unsubscribed
    await supabaseAdmin.from("leads").update({ status: "unsubscribed" })
      .eq("user_id", row.user_id).ilike("email", row.email);

    return { success: true, email: row.email };
  });
