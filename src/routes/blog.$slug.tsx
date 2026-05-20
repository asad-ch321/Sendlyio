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
  head: ({ params }) => ({
    meta: [
      { title: `${params.slug.replace(/-/g, " ")} — Sendlyio Blog` },
      { name: "description", content: "Read the latest from the Sendlyio blog." },
      { property: "og:title", content: `Sendlyio Blog — ${params.slug.replace(/-/g, " ")}` },
    ],
    links: [{ rel: "canonical", href: `/blog/${params.slug}` }],
  }),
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
