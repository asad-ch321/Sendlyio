import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BASE_URL = "https://sendlyio.com";

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const entries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/features", changefreq: "weekly", priority: "0.9" },
          { path: "/pricing", changefreq: "weekly", priority: "0.9" },
          { path: "/integrations", changefreq: "monthly", priority: "0.7" },
          { path: "/blog", changefreq: "daily", priority: "0.8" },
          { path: "/contact", changefreq: "monthly", priority: "0.6" },
          { path: "/partners", changefreq: "monthly", priority: "0.6" },
          { path: "/vs/instantly", changefreq: "monthly", priority: "0.6" },
          { path: "/vs/lemlist", changefreq: "monthly", priority: "0.6" },
          { path: "/vs/smartlead", changefreq: "monthly", priority: "0.6" },
          { path: "/privacy", changefreq: "yearly", priority: "0.3" },
          { path: "/terms", changefreq: "yearly", priority: "0.3" },
          { path: "/refund-policy", changefreq: "yearly", priority: "0.3" },
          { path: "/anti-spam-policy", changefreq: "yearly", priority: "0.3" },

          { path: "/login", changefreq: "monthly", priority: "0.5" },
          { path: "/signup", changefreq: "monthly", priority: "0.7" },
          { path: "/forgot-password", changefreq: "yearly", priority: "0.3" },
          { path: "/reset-password", changefreq: "yearly", priority: "0.3" },
          { path: "/unsubscribe", changefreq: "yearly", priority: "0.3" },
          { path: "/onboarding", changefreq: "yearly", priority: "0.3" },
          { path: "/analytics", changefreq: "yearly", priority: "0.3" },
          { path: "/billing", changefreq: "yearly", priority: "0.3" },
          { path: "/dashboard", changefreq: "yearly", priority: "0.3" },
          { path: "/inboxes", changefreq: "yearly", priority: "0.3" },
          { path: "/leads", changefreq: "yearly", priority: "0.3" },
          { path: "/replies", changefreq: "yearly", priority: "0.3" },
          { path: "/roadmap", changefreq: "monthly", priority: "0.4" },
        ];

        try {
          const { data: posts } = await supabaseAdmin
            .from("blog_posts")
            .select("slug, published_at")
            .eq("published", true);
          for (const p of posts ?? []) {
            entries.push({
              path: `/blog/${p.slug}`,
              lastmod: p.published_at ?? undefined,
              changefreq: "monthly",
              priority: "0.7",
            });
          }
        } catch {
          // ignore — sitemap should still render
        }

        const urls = entries.map((e) =>
          [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            `  </url>`,
          ]
            .filter(Boolean)
            .join("\n"),
        );

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
