import { useState, useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { createPost, updatePost, deletePost } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Trash2, Save, Eye } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type PostData = {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  author_name: string;
  cover_image_url: string;
  published: boolean;
};

const empty: PostData = {
  title: "",
  slug: "",
  excerpt: "",
  body: "",
  author_name: "Sendlyio Team",
  cover_image_url: "",
  published: false,
};

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 200);
}

export function BlogEditor({ initial }: { initial?: PostData & { id: string } | null }) {
  const router = useRouter();
  const create = useServerFn(createPost);
  const update = useServerFn(updatePost);
  const del = useServerFn(deletePost);
  const [form, setForm] = useState<PostData>(initial ?? empty);
  const [slugDirty, setSlugDirty] = useState(!!initial);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (!slugDirty) {
      setForm((f) => ({ ...f, slug: slugify(f.title) }));
    }
  }, [form.title, slugDirty]);

  const save = async (publish?: boolean) => {
    const payload = {
      ...form,
      published: publish !== undefined ? publish : form.published,
    };
    if (!payload.title.trim()) { toast.error("Title required"); return; }
    if (!payload.slug.trim()) { toast.error("Slug required"); return; }
    setSaving(true);
    try {
      if (initial?.id) {
        await update({ data: { id: initial.id, ...payload } });
        toast.success("Saved");
        setForm(payload);
      } else {
        const { id } = await create({ data: payload });
        toast.success("Created");
        router.navigate({ to: "/admin/blog/$id", params: { id } });
      }
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async () => {
    if (!initial?.id) return;
    setDeleting(true);
    try {
      await del({ data: { id: initial.id } });
      toast.success("Deleted");
      router.navigate({ to: "/admin/blog" });
    } catch (e: any) {
      toast.error(e.message ?? "Failed to delete");
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <h2 className="text-xl font-bold flex-1">{initial ? "Edit post" : "New post"}</h2>
        <Button variant="outline" size="sm" onClick={() => setPreview((p) => !p)}>
          <Eye className="size-4 mr-1" /> {preview ? "Edit" : "Preview"}
        </Button>
        {initial?.id && (
          <Button variant="outline" size="sm" onClick={() => setDelOpen(true)}>
            <Trash2 className="size-4 mr-1 text-destructive" /> Delete
          </Button>
        )}
        <Button variant="outline" size="sm" disabled={saving} onClick={() => save(false)}>
          {saving && <Loader2 className="size-4 mr-1 animate-spin" />}
          Save draft
        </Button>
        <Button size="sm" disabled={saving} onClick={() => save(true)}>
          {saving ? <Loader2 className="size-4 mr-1 animate-spin" /> : <Save className="size-4 mr-1" />}
          {form.published ? "Update" : "Publish"}
        </Button>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="md:col-span-2 space-y-3">
          <div>
            <Label>Title</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="How we built deliverability..." />
          </div>
          <div>
            <Label>Slug</Label>
            <Input
              value={form.slug}
              onChange={(e) => { setSlugDirty(true); setForm({ ...form, slug: e.target.value }); }}
              placeholder="how-we-built-deliverability"
            />
            <p className="text-xs text-muted-foreground mt-1">URL: /blog/{form.slug || "..."}</p>
          </div>
          <div>
            <Label>Excerpt</Label>
            <Textarea rows={2} value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} placeholder="Short summary shown in listings (max 500 chars)" />
          </div>
          <div>
            <Label>Body (Markdown)</Label>
            {preview ? (
              <Card>
                <CardContent className="prose prose-invert max-w-none p-4 min-h-[400px]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{form.body || "*Nothing to preview*"}</ReactMarkdown>
                </CardContent>
              </Card>
            ) : (
              <Textarea
                rows={20}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                placeholder="# Heading&#10;&#10;Write your post in markdown..."
                className="font-mono text-sm"
              />
            )}
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <Label>Author</Label>
            <Input value={form.author_name} onChange={(e) => setForm({ ...form, author_name: e.target.value })} />
          </div>
          <div>
            <Label>Cover image URL</Label>
            <Input value={form.cover_image_url} onChange={(e) => setForm({ ...form, cover_image_url: e.target.value })} placeholder="https://..." />
            {form.cover_image_url && (
              <img src={form.cover_image_url} alt="" className="mt-2 rounded border border-border w-full object-cover aspect-video" />
            )}
          </div>
          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <Label className="text-sm">Published</Label>
              <p className="text-xs text-muted-foreground">Visible on /blog</p>
            </div>
            <Switch checked={form.published} onCheckedChange={(v) => setForm({ ...form, published: v })} />
          </div>
        </div>
      </div>

      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this post?</DialogTitle>
            <DialogDescription>This cannot be undone. The post will be permanently removed.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDelOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={doDelete} disabled={deleting}>
              {deleting && <Loader2 className="size-4 mr-1 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
