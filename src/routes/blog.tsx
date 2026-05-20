import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PublicLayout } from "@/components/public/PublicLayout";
import { getPublishedPosts } from "@/lib/public.functions";

export const Route = createFileRoute("/blog")({
  component: BlogIndex,
  head: () => ({
    meta: [
      { title: "Blog — Sendlyio | Cold Email Insights & Playbooks" },
      { name: "description", content: "Cold email tactics, deliverability deep dives, and outbound playbooks from the Sendlyio team." },
      { property: "og:title", content: "Sendlyio Blog" },
      { property: "og:description", content: "Cold email tactics, deliverability tips, and outbound playbooks." },
      { property: "og:url", content: "https://sendlyio.com/blog" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://sendlyio.com/blog" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Blog",
          name: "Sendlyio Blog",
          url: "https://sendlyio.com/blog",
          description: "Cold email tactics, deliverability deep dives, and outbound playbooks from the Sendlyio team.",
        }),
      },
    ],
  }),
});

function BlogIndex() {
  const fetchPosts = useServerFn(getPublishedPosts);
  const { data, isLoading } = useQuery({
    queryKey: ["public-posts"],
    queryFn: () => fetchPosts(),
  });

  const posts = data?.posts ?? [];

  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-6 pt-20 pb-10 text-center md:pt-28">
        <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
          The Sendlyio <span className="text-gradient">blog</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
          Playbooks, deliverability deep dives, and tactics for senders who want replies.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        {isLoading ? (
          <div className="text-center text-muted-foreground">Loading...</div>
        ) : posts.length === 0 ? (
          <div className="glass mx-auto max-w-xl rounded-2xl p-10 text-center text-muted-foreground">
            No posts yet. Subscribe to be notified when we publish.
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <Link
                key={p.id}
                to="/blog/$slug"
                params={{ slug: p.slug }}
                className="group glass overflow-hidden rounded-2xl transition hover:ring-2 hover:ring-primary/30"
              >
                {p.cover_image_url ? (
                  <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                    <img src={p.cover_image_url} alt={p.title} className="size-full object-cover transition group-hover:scale-105" />
                  </div>
                ) : (
                  <div className="aspect-[16/9] w-full gradient-primary opacity-80" />
                )}
                <div className="p-5">
                  <h2 className="text-lg font-semibold group-hover:text-primary">{p.title}</h2>
                  {p.excerpt && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{p.excerpt}</p>}
                  <div className="mt-3 text-xs text-muted-foreground">
                    {p.author_name} · {p.published_at ? new Date(p.published_at).toLocaleDateString() : ""}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </PublicLayout>
  );
}
