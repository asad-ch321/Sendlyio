import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getPostById } from "@/lib/admin.functions";
import { BlogEditor } from "@/components/admin/BlogEditor";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/_admin/blog/$id")({
  component: EditPage,
});

function EditPage() {
  const { id } = Route.useParams();
  const fetchPost = useServerFn(getPostById);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "blog", id],
    queryFn: () => fetchPost({ data: { id } }),
  });

  if (isLoading) {
    return <div className="grid place-items-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  }
  if (!data) {
    return <div className="text-center py-20 text-muted-foreground">Post not found.</div>;
  }
  return (
    <BlogEditor
      initial={{
        id: data.id,
        title: data.title,
        slug: data.slug,
        excerpt: data.excerpt ?? "",
        body: data.body ?? "",
        author_name: data.author_name,
        cover_image_url: data.cover_image_url ?? "",
        published: data.published,
      }}
    />
  );
}
