import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { submitBugReport } from "@/lib/bugs.functions";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Bug, Loader2, ImagePlus, X } from "lucide-react";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

export function ReportBugDialog({ trigger }: { trigger?: React.ReactNode }) {
  const { user } = useAuth();
  const submit = useServerFn(submitBugReport);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setMessage("");
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const pickFile = (f: File | null) => {
    if (!f) return setFile(null);
    if (!f.type.startsWith("image/")) return toast.error("Please choose an image file");
    if (f.size > MAX_IMAGE_BYTES) return toast.error("Image must be under 5MB");
    setFile(f);
  };

  const onSubmit = async () => {
    if (message.trim().length < 5) return toast.error("Please describe the bug (at least a few words)");
    if (!user) return toast.error("Not signed in");
    setBusy(true);
    try {
      let imageUrl: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop()?.toLowerCase() || "png";
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("bug-attachments")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (upErr) throw new Error(`Image upload failed: ${upErr.message}`);
        imageUrl = supabase.storage.from("bug-attachments").getPublicUrl(path).data.publicUrl;
      }
      await submit({ data: { message: message.trim(), imageUrl } });
      toast.success("Thanks! Your bug report was sent.");
      reset();
      setOpen(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to send report");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm">
            <Bug className="mr-2 size-4" /> Report a bug
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report a bug</DialogTitle>
          <DialogDescription>
            Tell us what went wrong. You can attach a screenshot to help us fix it faster.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bug-msg">What happened?</Label>
            <Textarea
              id="bug-msg"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe the issue, what you expected, and the steps to reproduce it…"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Screenshot (optional)</Label>
            {file ? (
              <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                <span className="truncate">{file.name}</span>
                <button type="button" onClick={() => pickFile(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <Button type="button" variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="mr-2 size-4" /> Attach image
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={onSubmit} disabled={busy} className="gradient-primary text-white">
            {busy && <Loader2 className="mr-2 size-4 animate-spin" />}Send report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
