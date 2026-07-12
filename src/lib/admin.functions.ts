import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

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

// ============ Overview ============

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [posts, drafts, contacts7, users, admins, recent] = await Promise.all([
      supabaseAdmin.from("blog_posts").select("id", { count: "exact", head: true }).eq("published", true),
      supabaseAdmin.from("blog_posts").select("id", { count: "exact", head: true }).eq("published", false),
      supabaseAdmin.from("contact_submissions").select("id", { count: "exact", head: true }).gte("created_at", since),
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "admin"),
      supabaseAdmin.from("contact_submissions").select("id, name, email, company, message, created_at").order("created_at", { ascending: false }).limit(5),
    ]);
    return {
      publishedPosts: posts.count ?? 0,
      draftPosts: drafts.count ?? 0,
      contactsLast7Days: contacts7.count ?? 0,
      totalUsers: users.count ?? 0,
      adminCount: admins.count ?? 0,
      recentContacts: recent.data ?? [],
    };
  });

// ============ Blog CMS ============

export const listAllPosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("blog_posts")
      .select("id, slug, title, excerpt, published, published_at, author_name, created_at, updated_at")
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getPostById = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: post, error } = await supabaseAdmin
      .from("blog_posts")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return post;
  });

const postSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z.string().trim().min(1).max(200).regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and hyphens only"),
  excerpt: z.string().trim().max(500).optional().or(z.literal("")),
  body: z.string().max(100000).default(""),
  author_name: z.string().trim().min(1).max(100).default("Sendlyio Team"),
  cover_image_url: z.string().trim().url().max(500).optional().or(z.literal("")),
  published: z.boolean().default(false),
});

export const createPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => postSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const payload = {
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt || null,
      body: data.body,
      author_name: data.author_name,
      cover_image_url: data.cover_image_url || null,
      published: data.published,
      published_at: data.published ? new Date().toISOString() : null,
    };
    const { data: post, error } = await supabaseAdmin
      .from("blog_posts")
      .insert(payload)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: post.id };
  });

export const updatePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).merge(postSchema).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: existing } = await supabaseAdmin
      .from("blog_posts")
      .select("published, published_at")
      .eq("id", data.id)
      .single();
    const nowIso = new Date().toISOString();
    const shouldSetPublishedAt = data.published && !existing?.published;
    const payload = {
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt || null,
      body: data.body,
      author_name: data.author_name,
      cover_image_url: data.cover_image_url || null,
      published: data.published,
      updated_at: nowIso,
      ...(shouldSetPublishedAt ? { published_at: nowIso } : {}),
    };
    const { error } = await supabaseAdmin.from("blog_posts").update(payload).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("blog_posts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Contact submissions ============

export const listContactSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("contact_submissions")
      .select("id, name, email, company, message, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// ============ Users ============

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const [profilesRes, rolesRes, subsRes, metersRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, email, onboarded, created_at, credits_balance").order("created_at", { ascending: false }).limit(500),
      supabaseAdmin.from("user_roles").select("user_id, role"),
      supabaseAdmin.from("subscriptions").select("user_id, plan_id, status"),
      supabaseAdmin
        .from("usage_meters")
        .select("user_id, sends_used, leads_used, ai_gens_used, verifications_used, period_end")
        .order("period_end", { ascending: false }),
    ]);
    if (profilesRes.error) throw new Error(profilesRes.error.message);
    const rolesByUser = new Map<string, string[]>();
    for (const r of rolesRes.data ?? []) {
      const arr = rolesByUser.get(r.user_id) ?? [];
      arr.push(r.role);
      rolesByUser.set(r.user_id, arr);
    }
    const subByUser = new Map<string, { plan_id: string; status: string }>();
    for (const s of subsRes.data ?? []) subByUser.set(s.user_id, { plan_id: s.plan_id, status: s.status });
    // Meters are ordered newest-first, so the first row seen per user is their current period.
    const usageByUser = new Map<string, { sends: number; leads: number; aiGens: number; verifications: number }>();
    for (const m of metersRes.data ?? []) {
      if (usageByUser.has(m.user_id)) continue;
      usageByUser.set(m.user_id, {
        sends: m.sends_used ?? 0,
        leads: m.leads_used ?? 0,
        aiGens: m.ai_gens_used ?? 0,
        verifications: m.verifications_used ?? 0,
      });
    }
    return (profilesRes.data ?? []).map((p) => {
      const usage = usageByUser.get(p.id) ?? { sends: 0, leads: 0, aiGens: 0, verifications: 0 };
      return {
        id: p.id,
        email: p.email,
        onboarded: p.onboarded,
        created_at: p.created_at,
        roles: rolesByUser.get(p.id) ?? ["user"],
        plan: subByUser.get(p.id)?.plan_id ?? "free",
        subscription_status: subByUser.get(p.id)?.status ?? "—",
        credits: (p as { credits_balance?: number }).credits_balance ?? 0,
        usage,
      };
    });
  });

const roleEnum = z.enum(["admin", "moderator", "user"]);

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid(), role: roleEnum }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    // Prevent self-demotion from admin
    if (data.userId === context.userId && data.role !== "admin") {
      throw new Error("You cannot change your own admin role");
    }
    // Clear existing non-'user' roles, then insert new one (idempotent)
    const { error: delErr } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .in("role", ["admin", "moderator"]);
    if (delErr) throw new Error(delErr.message);

    if (data.role === "user") {
      // Ensure the baseline 'user' row exists
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.userId, role: "user" }, { onConflict: "user_id,role" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.userId, role: data.role }, { onConflict: "user_id,role" });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const inviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      email: z.string().trim().toLowerCase().email().max(255),
      role: roleEnum,
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    // Check if user already exists in profiles by email
    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", data.email)
      .maybeSingle();

    let targetUserId: string | null = existing?.id ?? null;
    let invited = false;

    if (!targetUserId) {
      const origin =
        process.env.SITE_URL ||
        process.env.PUBLIC_SITE_URL ||
        "https://sendlyio.com";
      const { data: invite, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(
        data.email,
        { redirectTo: `${origin}/onboarding` },
      );
      if (error) throw new Error(error.message);
      targetUserId = invite.user?.id ?? null;
      invited = true;
      if (!targetUserId) throw new Error("Invite sent but no user id returned");
    }

    // Assign role (clear admin/moderator first, then insert)
    const { error: delErr } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", targetUserId)
      .in("role", ["admin", "moderator"]);
    if (delErr) throw new Error(delErr.message);

    const { error: insErr } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: targetUserId, role: data.role }, { onConflict: "user_id,role" });
    if (insErr) throw new Error(insErr.message);

    return { ok: true, invited, userId: targetUserId };
  });

// ============ Grant / extend a user's plan ============

const planEnum = z.enum(["free", "trial", "starter", "growth", "agency"]);

export const grantUserPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      userId: z.string().uuid(),
      planId: planEnum,
      months: z.number().int().min(1).max(12),
      extend: z.boolean().optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const { data: existing } = await supabaseAdmin
      .from("subscriptions")
      .select("current_period_end, plan_id")
      .eq("user_id", data.userId)
      .maybeSingle();

    const now = Date.now();
    const base =
      data.extend && existing?.current_period_end && existing.plan_id === data.planId
        ? Math.max(now, new Date(existing.current_period_end).getTime())
        : now;
    const periodEnd = new Date(base + data.months * 30 * 24 * 60 * 60 * 1000).toISOString();

    const { error } = await supabaseAdmin
      .from("subscriptions")
      .upsert(
        {
          user_id: data.userId,
          plan_id: data.planId,
          status: data.planId === "free" ? "canceled" : "active",
          billing_cycle: "monthly",
          current_period_end: periodEnd,
          cancel_at: null,
        },
        { onConflict: "user_id" },
      );
    if (error) throw new Error(error.message);

    return { ok: true, periodEnd };
  });
