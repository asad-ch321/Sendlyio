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
        <p className="mt-3 text-sm text-muted-foreground">Last updated: May 21, 2026</p>

        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_a]:text-primary [&_a]:underline">
          <p>This Privacy Policy explains how Sendlyio ("we", "us", "our") collects, uses, and discloses information about you when you use our website and services. Sendlyio is operated from Suite 201, Al Madni Tower, PECHS Block 6, Karachi, Pakistan.</p>

          <h2>Information we collect</h2>
          <p>We collect information you provide directly — such as your name, email address, company, and inbox connection credentials when you sign up or connect mail accounts. We also collect usage data (page views, feature usage, IP, browser type) to improve the service.</p>

          <h2>How we use information</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Provide, maintain, and improve the Sendlyio platform.</li>
            <li>Send transactional emails (account, billing, security).</li>
            <li>Send product updates and marketing emails <strong>only if you opt in</strong> during signup or in your account settings. You can unsubscribe at any time.</li>
            <li>Comply with legal obligations and prevent abuse.</li>
          </ul>

          <h2>Email content & inbox data</h2>
          <p>When you connect a mail inbox, we access email metadata and content strictly to deliver the service (sending campaigns, detecting replies, classifying inbound mail). We do not sell or share your email data with third parties.</p>

          <h2>Cookies & analytics</h2>
          <p>We use essential cookies that are required to keep you signed in and to keep your session secure. We also use analytics cookies to understand how the product is used (for example, which features are popular) so we can improve it. We do <strong>not</strong> use advertising or third-party marketing cookies. You can control cookies through your browser settings.</p>

          <h2>Data sharing</h2>
          <p>We share data only with trusted third-party service providers required to run the service (such as hosting, email delivery, and payments), and only to the extent necessary. We do not sell personal information.</p>

          <h2>Data retention</h2>
          <p>We retain account data while your account is active. If you delete your account or request deletion, we will remove your personal data within <strong>6 months</strong>. Limited records (for example, billing and tax records) may be retained longer where required by law or for legitimate accounting purposes.</p>

          <h2>Your rights (GDPR / CCPA)</h2>
          <p>You have the right to access, correct, export, or delete your personal data. Email <a href="mailto:Support@sendlyio.com">Support@sendlyio.com</a> to exercise any of these rights.</p>

          <h2>Children's privacy</h2>
          <p>Sendlyio is not directed to anyone under 18. We do not knowingly collect personal information from individuals under 18. If you believe a minor has provided us data, contact us and we will delete it.</p>

          <h2>Security</h2>
          <p>We use industry-standard encryption in transit and at rest. OAuth tokens and SMTP passwords are encrypted with strong keys. We restrict employee access on a need-to-know basis.</p>

          <h2>Contact</h2>
          <p>Questions? Email <a href="mailto:Support@sendlyio.com">Support@sendlyio.com</a>.<br />Sendlyio, Suite 201, Al Madni Tower, PECHS Block 6, Karachi, Pakistan.</p>
        </div>
      </article>
    </PublicLayout>
  );
}
