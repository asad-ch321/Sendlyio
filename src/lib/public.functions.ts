import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Client IP from the proxy chain (Vercel/Nitro), for rate-limit keys. */
function clientIp(): string {
  const fwd = getRequest()?.headers.get("x-forwarded-for") ?? "";
  return fwd.split(",")[0]?.trim() || "unknown";
}

export const getPublishedPosts = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("blog_posts")
    .select("id, slug, title, excerpt, cover_image_url, author_name, published_at")
    .eq("published", true)
    .order("published_at", { ascending: false })
    .limit(50);
  // Don't surface raw DB error text to unauthenticated clients.
  if (error) return { posts: [], error: "Could not load posts." };
  return { posts: data ?? [], error: null as string | null };
});

export const getPostBySlug = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(255) }).parse(input))
  .handler(async ({ data }) => {
    const { data: post, error } = await supabaseAdmin
      .from("blog_posts")
      .select("id, slug, title, excerpt, body, cover_image_url, author_name, published_at")
      .eq("slug", data.slug)
      .eq("published", true)
      .maybeSingle();
    if (error) return { post: null, error: "Could not load this post." };
    return { post, error: null as string | null };
  });

export const submitContact = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        name: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(255),
        company: z.string().trim().max(150).optional().or(z.literal("")),
        message: z.string().trim().min(1).max(2000),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    // Rate limit: max 5 submissions per IP per hour (anti-spam; the table's
    // INSERT policy is intentionally public so this is the only throttle).
    const { data: allowed } = await (supabaseAdmin.rpc as any)("check_rate_limit", {
      p_key: `contact:${clientIp()}`,
      p_max: 5,
      p_window_seconds: 3600,
    });
    if (allowed === false) {
      return { ok: false, error: "Too many messages from your network. Please try again later." };
    }

    const { error } = await supabaseAdmin.from("contact_submissions").insert({
      name: data.name,
      email: data.email,
      company: data.company || null,
      message: data.message,
    });
    if (error) return { ok: false, error: "Could not save your message. Please try again." };
    return { ok: true as const, error: null as string | null };
  });
