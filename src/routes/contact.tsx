import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Mail, MessageSquare, CheckCircle2 } from "lucide-react";
import { submitContact } from "@/lib/public.functions";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
  head: () => ({
    meta: [
      { title: "Contact Sendlyio — Talk to Our Team" },
      { name: "description", content: "Questions about Sendlyio? Sales, support, partnerships — drop us a line and we'll get back fast." },
      { property: "og:title", content: "Contact Sendlyio" },
      { property: "og:description", content: "Get in touch with the Sendlyio team." },
    ],
    links: [{ rel: "canonical", href: "/contact" }],
  }),
});

function ContactPage() {
  const send = useServerFn(submitContact);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", company: "", message: "" });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await send({ data: form });
      if (res.ok) {
        setSent(true);
        setForm({ name: "", email: "", company: "", message: "" });
      } else {
        toast.error(res.error || "Could not send message.");
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <section className="mx-auto grid max-w-6xl gap-12 px-6 pt-20 pb-24 md:grid-cols-2 md:pt-28">
        <div>
          <h1 className="text-balance text-5xl font-extrabold tracking-tight md:text-6xl">
            Let's <span className="text-gradient">talk</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">
            Sales questions, support, partnerships, or feedback — we read every message.
          </p>

          <div className="mt-10 space-y-5">
            <div className="flex items-start gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-accent">
                <Mail className="size-5 text-accent-foreground" />
              </div>
              <div>
                <div className="text-sm font-semibold">Email</div>
                <a href="mailto:hi@sendlyio.com" className="text-sm text-muted-foreground hover:text-foreground">hi@sendlyio.com</a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-accent">
                <MessageSquare className="size-5 text-accent-foreground" />
              </div>
              <div>
                <div className="text-sm font-semibold">Response time</div>
                <div className="text-sm text-muted-foreground">We reply within 1 business day.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="glass rounded-3xl p-8">
          {sent ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <CheckCircle2 className="size-12 text-primary" />
              <h2 className="mt-4 text-2xl font-bold">Message sent</h2>
              <p className="mt-2 text-muted-foreground">Thanks! We'll get back to you at the email you provided.</p>
              <Button variant="outline" className="mt-6" onClick={() => setSent(false)}>Send another</Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <Label htmlFor="name">Name</Label>
                <Input id="name" required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" required maxLength={255} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="company">Company (optional)</Label>
                <Input id="company" maxLength={150} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="message">Message</Label>
                <Textarea id="message" required rows={5} maxLength={2000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="mt-1" />
              </div>
              <Button type="submit" disabled={submitting} className="w-full gradient-primary border-0 text-primary-foreground">
                {submitting ? "Sending..." : "Send message"}
              </Button>
            </form>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
