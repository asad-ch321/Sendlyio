import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import { getPostBySlug } from "@/lib/public.functions";

export const Route = createFileRoute("/blog/$slug")({
  component: BlogPost,
  loader: async ({ params }) => {
    const result = await getPostBySlug({ data: { slug: params.slug } });
    return { post: result.post };
  },
  head: ({ params, loaderData }) => {
    const post = loaderData?.post;
    const title = post?.title ?? params.slug.replace(/-/g, " ");
    const description =
      post?.excerpt ?? "Read the latest insights, guides, and updates on AI cold email outreach, deliverability, and lead generation from the Sendlyio blog.";

    const url = `https://sendlyio.com/blog/${params.slug}`;
    return {
      meta: [
        { title: `${title} — Sendlyio Blog` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { property: "og:type", content: "article" },
        ...(post?.cover_image_url
          ? [{ property: "og:image", content: post.cover_image_url }]
          : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: post
        ? [
            {
              type: "application/ld+json",
              children: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "Article",
                headline: post.title,
                description: post.excerpt ?? undefined,
                image: post.cover_image_url ?? undefined,
                author: { "@type": "Person", name: post.author_name },
                datePublished: post.published_at ?? undefined,
                mainEntityOfPage: url,
              }),
            },
          ]
        : [],
    };
  },
});

function BlogPost() {
  const { slug } = Route.useParams();
  const fetchPost = useServerFn(getPostBySlug);
  const { data, isLoading } = useQuery({
    queryKey: ["public-post", slug],
    queryFn: () => fetchPost({ data: { slug } }),
  });

  if (isLoading) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-6 py-24 text-center text-muted-foreground">Loading...</div>
      </PublicLayout>
    );
  }

  if (!data?.post) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-6 py-24 text-center">
          <h1 className="text-3xl font-bold">Post not found</h1>
          <Link to="/blog" className="mt-4 inline-block"><Button variant="outline">Back to blog</Button></Link>
        </div>
      </PublicLayout>
    );
  }

  const post = data.post;

  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-6 py-16 md:py-24">
        <Link to="/blog" className="text-sm text-muted-foreground hover:text-foreground">← Back to blog</Link>
        <h1 className="mt-6 text-balance text-4xl font-extrabold tracking-tight md:text-5xl">{post.title}</h1>
        <div className="mt-3 text-sm text-muted-foreground">
          {post.author_name} · {post.published_at ? new Date(post.published_at).toLocaleDateString() : ""}
        </div>
        {post.cover_image_url && (
          <img src={post.cover_image_url} alt={post.title} className="mt-8 aspect-[16/9] w-full rounded-2xl object-cover" />
        )}
        <div className="prose prose-invert mt-10 max-w-none text-muted-foreground [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-foreground [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_p]:my-4 [&_a]:text-primary [&_a]:underline [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-muted [&_pre]:p-4 [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-4 [&_blockquote]:italic">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.body}</ReactMarkdown>
        </div>
      </article>
    </PublicLayout>
  );
}
