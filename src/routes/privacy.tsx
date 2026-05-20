import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: "Privacy Policy — Sendlyio" },
      { name: "description", content: "How Sendlyio collects, uses, and protects your data. GDPR compliant." },
      { property: "og:title", content: "Privacy Policy — Sendlyio" },
      { property: "og:description", content: "How Sendlyio handles your data, with GDPR compliance." },
    ],
    links: [{ rel: "canonical", href: "/privacy" }],
  }),
});

function PrivacyPage() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-6 py-20 md:py-28">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Privacy Policy</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated: May 20, 2026</p>

        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_a]:text-primary [&_a]:underline">
          <p>This Privacy Policy explains how Sendlyio ("we", "us", "our") collects, uses, and discloses information about you when you use our website and services.</p>

          <h2>Information we collect</h2>
          <p>We collect information you provide directly — such as your name, email address, company, and inbox connection credentials when you sign up or connect mail accounts. We also collect usage data (page views, feature usage, IP, browser type) to improve the service.</p>

          <h2>How we use information</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Provide, maintain, and improve the Sendlyio platform.</li>
            <li>Send transactional emails (account, billing, security).</li>
            <li>Send product updates and marketing (you can unsubscribe anytime).</li>
            <li>Comply with legal obligations and prevent abuse.</li>
          </ul>

          <h2>Email content & inbox data</h2>
          <p>When you connect a mail inbox, we access email metadata and content strictly to deliver the service (sending campaigns, detecting replies, classifying inbound mail). We do not sell or share your email data with third parties.</p>

          <h2>Data sharing</h2>
          <p>We share data with subprocessors required to run the service — cloud hosting, email infrastructure, payments, and analytics. We do not sell personal information.</p>

          <h2>Data retention</h2>
          <p>We retain account data while your account is active. You can request deletion at any time by contacting us. Some records may be retained for legal or accounting purposes.</p>

          <h2>Your rights (GDPR / CCPA)</h2>
          <p>You have the right to access, correct, export, or delete your personal data. Email <a href="mailto:hi@sendlyio.com">hi@sendlyio.com</a> to exercise any of these rights.</p>

          <h2>Security</h2>
          <p>We use industry-standard encryption in transit and at rest. OAuth tokens and SMTP passwords are encrypted with strong keys. We restrict employee access on a need-to-know basis.</p>

          <h2>Contact</h2>
          <p>Questions? Email <a href="mailto:hi@sendlyio.com">hi@sendlyio.com</a>.</p>
        </div>
      </article>
    </PublicLayout>
  );
}
