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
    const payload: Record<string, unknown> = {
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt || null,
      body: data.body,
      author_name: data.author_name,
      cover_image_url: data.cover_image_url || null,
      published: data.published,
      updated_at: new Date().toISOString(),
    };
    // Set published_at when transitioning to published
    if (data.published && !existing?.published) {
      payload.published_at = new Date().toISOString();
    }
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
    const [profilesRes, rolesRes, subsRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, email, onboarded, created_at").order("created_at", { ascending: false }).limit(500),
      supabaseAdmin.from("user_roles").select("user_id, role"),
      supabaseAdmin.from("subscriptions").select("user_id, plan_id, status"),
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
    return (profilesRes.data ?? []).map((p) => ({
      id: p.id,
      email: p.email,
      onboarded: p.onboarded,
      created_at: p.created_at,
      roles: rolesByUser.get(p.id) ?? ["user"],
      plan: subByUser.get(p.id)?.plan_id ?? "free",
      subscription_status: subByUser.get(p.id)?.status ?? "—",
    }));
  });

export const setUserAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid(), makeAdmin: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.makeAdmin) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: data.userId, role: "admin" });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    } else {
      // Prevent removing your own admin
      if (data.userId === context.userId) throw new Error("You cannot remove your own admin role");
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.userId)
        .eq("role", "admin");
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
