import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";

export const Route = createFileRoute("/anti-spam-policy")({
  component: AntiSpamPage,
  head: () => ({
    meta: [
      { title: "Anti-Spam Policy — Sendlyio" },
      { name: "description", content: "Sendlyio's anti-spam policy and acceptable use rules for cold email outreach. CAN-SPAM, GDPR, and CASL compliant sending." },
      { property: "og:title", content: "Anti-Spam Policy — Sendlyio" },
      { property: "og:description", content: "Acceptable use, sender obligations, and prohibited practices on Sendlyio." },
      { property: "og:url", content: "https://sendlyio.com/anti-spam-policy" },
    ],
    links: [{ rel: "canonical", href: "https://sendlyio.com/anti-spam-policy" }],
  }),
});

function AntiSpamPage() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-6 py-20 md:py-28">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Anti-Spam Policy</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated: May 21, 2026</p>

        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_a]:text-primary [&_a]:underline">
          <p>Sendlyio is a tool for <strong>legitimate B2B cold outreach</strong>. We have zero tolerance for spam. Violations of this policy will result in immediate suspension or termination of your account without refund.</p>

          <h2>Your responsibilities as a sender</h2>
          <p>By using Sendlyio you confirm and agree that:</p>
          <ul className="list-disc pl-6">
            <li>You will only send to <strong>business email addresses</strong> of individuals or organisations that have a plausible business interest in your offer.</li>
            <li>You have <strong>obtained the recipient's email through legitimate means</strong> — public business directories, professional networks, your CRM, opt-in lists, or a documented business relationship.</li>
            <li>You will <strong>never purchase scraped or unverified email lists</strong> and load them into Sendlyio.</li>
            <li>You will include <strong>a clear identification of yourself or your business</strong>, a <strong>valid physical postal address</strong>, and a <strong>working one-click unsubscribe mechanism</strong> in every email.</li>
            <li>You will <strong>honour unsubscribes within 10 business days</strong> and never re-add an unsubscribed address.</li>
            <li>You will not use misleading subject lines, false sender names, deceptive "Re:" / "Fwd:" prefixes, or spoofed return-paths.</li>
            <li>You will comply with all applicable laws including the <strong>US CAN-SPAM Act</strong>, <strong>EU GDPR</strong>, <strong>Canadian CASL</strong>, <strong>UK PECR</strong>, and any local laws in jurisdictions where your recipients reside.</li>
          </ul>

          <h2>Prohibited content and use</h2>
          <p>You may not use Sendlyio to send any of the following:</p>
          <ul className="list-disc pl-6">
            <li>Adult content, pornography, escort or dating services.</li>
            <li>Multi-level marketing, pyramid schemes, "get rich quick" offers, or work-from-home scams.</li>
            <li>Cryptocurrency promotions, ICO/token sales, pump-and-dump schemes, or unregulated financial products.</li>
            <li>Illegal substances, prescription drugs without authorisation, weapons, or counterfeit goods.</li>
            <li>Phishing, malware, fraudulent invoices, fake "your account" alerts, or any deceptive impersonation.</li>
            <li>Gambling or sweepstakes in jurisdictions where prohibited.</li>
            <li>Hate speech, harassment, threats, or content that incites violence against any individual or group.</li>
            <li>Political campaign solicitations sent to recipients who have not opted in.</li>
            <li>Mass emails to consumer (B2C) personal addresses without prior opt-in consent.</li>
          </ul>

          <h2>Volume and reputation</h2>
          <p>You are responsible for your sending reputation. We require:</p>
          <ul className="list-disc pl-6">
            <li>A <strong>bounce rate below 5%</strong> and a <strong>spam complaint rate below 0.3%</strong> on your campaigns.</li>
            <li>Proper authentication on every connected inbox: <strong>SPF</strong>, <strong>DKIM</strong>, and <strong>DMARC</strong> records configured correctly for your sending domain.</li>
            <li>Use of Sendlyio's built-in <strong>email verification</strong> on imported lists before sending.</li>
            <li>Use of Sendlyio's built-in <strong>warmup</strong> on any new inbox for at least 14 days before sending campaigns.</li>
          </ul>
          <p>Accounts that consistently exceed these thresholds may be paused while we investigate.</p>

          <h2>Enforcement</h2>
          <p>We monitor sending patterns, complaint feedback loops, and abuse reports from mailbox providers (Google, Microsoft, Yahoo, etc.). When a violation is detected we may, at our sole discretion and without prior notice:</p>
          <ul className="list-disc pl-6">
            <li>Pause campaigns and rate-limit your account.</li>
            <li>Disconnect compromised or abusive inboxes.</li>
            <li>Suspend or terminate your account.</li>
            <li>Report serious violations to law enforcement and the relevant mailbox providers.</li>
          </ul>
          <p>Accounts terminated for abuse are <strong>not eligible for refunds</strong>.</p>

          <h2>Reporting abuse</h2>
          <p>If you received a message sent through Sendlyio that you believe violates this policy, please email <a href="mailto:abuse@sendlyio.com">abuse@sendlyio.com</a> with the full message including all headers. We investigate every report within one business day.</p>

          <h2>Updates</h2>
          <p>This policy may be updated as laws and best practices evolve. Material changes will be announced via email and in-app notification. Continued use after such notice constitutes acceptance.</p>
        </div>
      </article>
    </PublicLayout>
  );
}
