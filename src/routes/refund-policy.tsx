import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";

export const Route = createFileRoute("/refund-policy")({
  component: RefundPage,
  head: () => ({
    meta: [
      { title: "Refund Policy — Sendlyio" },
      { name: "description", content: "Sendlyio's 7-day money-back guarantee, cancellation policy, and how refunds work." },
      { property: "og:title", content: "Refund Policy — Sendlyio" },
      { property: "og:description", content: "7-day money-back guarantee on all paid plans. Cancel anytime." },
      { property: "og:url", content: "https://sendlyio.com/refund-policy" },
    ],
    links: [{ rel: "canonical", href: "https://sendlyio.com/refund-policy" }],
  }),
});

function RefundPage() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-6 py-20 md:py-28">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Refund Policy</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated: May 21, 2026</p>

        <div className="prose prose-invert mt-10 max-w-none space-y-6 text-muted-foreground [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_a]:text-primary [&_a]:underline">
          <h2>Free credits to start</h2>
          <p>Every new account starts with 100 free credits — no credit card required. 1 credit equals 1 contact (email verification + AI-written email), so you can try Sendlyio end to end before paying. You are only charged when you choose a paid plan or buy a credit top-up.</p>

          <h2>7-day money-back guarantee</h2>
          <p>If you are not satisfied with Sendlyio, you may request a full refund within <strong>7 days</strong> of your first paid charge. To request a refund, email <a href="mailto:support@sendlyio.com">support@sendlyio.com</a> from the email address on your account with the subject "Refund request". Refunds are processed within 5–10 business days back to the original payment method.</p>

          <h2>After the 7-day window</h2>
          <p>After 7 days from the first charge, all sales are final. We do not provide prorated refunds for unused time on monthly or annual subscriptions. You can cancel at any time and continue using the service until the end of your current billing period.</p>

          <h2>Cancellation</h2>
          <p>Cancel anytime from your <a href="/billing">Billing</a> page in one click, or through the customer portal link in your billing emails. Cancellation takes effect at the end of your current billing period — you will not be charged again.</p>

          <h2>Annual plans</h2>
          <p>Annual plans follow the same 7-day money-back window from the date of charge. After 7 days, annual subscriptions are non-refundable but you retain access for the remainder of the prepaid year.</p>

          <h2>Abuse and policy violations</h2>
          <p>Refunds are not available for accounts terminated due to violations of our <a href="/terms">Terms of Service</a> or <a href="/anti-spam-policy">Anti-Spam Policy</a>, including sending spam, scraping, or other prohibited use.</p>

          <h2>Chargebacks</h2>
          <p>Please contact us before initiating a chargeback. We resolve almost every issue within 48 hours. Chargebacks initiated without first contacting support may result in account termination.</p>

          <h2>Payment processor</h2>
          <p>Payments are processed by Paddle.com Market Ltd., who acts as the merchant of record. "Paddle" will appear on your bank or card statement next to the Sendlyio charge. For billing inquiries you can also contact Paddle support directly.</p>

          <h2>Contact</h2>
          <p>Questions about refunds or billing? Email <a href="mailto:support@sendlyio.com">support@sendlyio.com</a>. We respond within one business day.</p>
        </div>
      </article>
    </PublicLayout>
  );
}
