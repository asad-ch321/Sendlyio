import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
  head: () => ({
    meta: [
      { title: "Terms of Service — Sendlyio" },
      { name: "description", content: "The terms governing your use of Sendlyio." },
      { property: "og:title", content: "Terms of Service — Sendlyio" },
      { property: "og:description", content: "Terms governing the use of Sendlyio's cold email platform." },
    ],
    links: [{ rel: "canonical", href: "/terms" }],
  }),
});

function TermsPage() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-6 py-20 md:py-28">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Terms of Service</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated: May 20, 2026</p>

        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_a]:text-primary [&_a]:underline">
          <p>By accessing or using Sendlyio you agree to these Terms. If you do not agree, do not use the service.</p>

          <h2>The service</h2>
          <p>Sendlyio is a cold email outreach platform. You connect your own mail inboxes; Sendlyio sends, tracks, and analyzes campaigns on your behalf.</p>

          <h2>Acceptable use</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>You must have a legitimate basis to email each recipient (existing relationship, opt-in, or legitimate B2B interest where allowed).</li>
            <li>No spam, scams, illegal content, harassment, malware, or phishing.</li>
            <li>No purchased lead lists you cannot legally email.</li>
            <li>Every campaign must include a working unsubscribe mechanism — we add one automatically.</li>
            <li>You comply with CAN-SPAM, GDPR, CASL, and all applicable laws.</li>
          </ul>

          <h2>Account & security</h2>
          <p>You are responsible for activity under your account. Keep your credentials safe. Notify us immediately if you suspect unauthorized access.</p>

          <h2>Billing</h2>
          <p>Paid plans are billed monthly or annually in advance. Fees are non-refundable except as required by law. You may cancel anytime; cancellation stops the next billing cycle.</p>

          <h2>Suspension & termination</h2>
          <p>We may suspend or terminate accounts that violate these Terms, generate excessive bounces or spam complaints, or harm other users or the service.</p>

          <h2>Disclaimers</h2>
          <p>Sendlyio is provided "as is" without warranties of any kind. We do not guarantee specific delivery, reply, or meeting outcomes.</p>

          <h2>Limitation of liability</h2>
          <p>To the maximum extent permitted by law, our aggregate liability for any claim is limited to the amount you paid us in the 12 months before the claim arose.</p>

          <h2>Changes</h2>
          <p>We may update these Terms. Material changes will be announced via email or in-app notice.</p>

          <h2>Contact</h2>
          <p>Questions? Email <a href="mailto:hi@sendlyio.com">hi@sendlyio.com</a>.</p>
        </div>
      </article>
    </PublicLayout>
  );
}
