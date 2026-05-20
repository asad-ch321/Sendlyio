import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const getPublishedPosts = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("blog_posts")
    .select("id, slug, title, excerpt, cover_image_url, author_name, published_at")
    .eq("published", true)
    .order("published_at", { ascending: false })
    .limit(50);
  if (error) return { posts: [], error: error.message };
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
    if (error) return { post: null, error: error.message };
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
    const { error } = await supabaseAdmin.from("contact_submissions").insert({
      name: data.name,
      email: data.email,
      company: data.company || null,
      message: data.message,
    });
    if (error) return { ok: false, error: "Could not save your message. Please try again." };
    return { ok: true as const, error: null as string | null };
  });
