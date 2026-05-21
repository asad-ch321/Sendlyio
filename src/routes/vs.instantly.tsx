import { createFileRoute } from "@tanstack/react-router";
import { ComparePage } from "@/components/public/ComparePage";

export const Route = createFileRoute("/vs/instantly")({
  component: VsInstantly,
  head: () => ({
    meta: [
      { title: "Sendlyio vs Instantly — Which Cold Email Tool Wins in 2026?" },
      { name: "description", content: "Honest side-by-side comparison of Sendlyio and Instantly. Features, pricing, deliverability, and AI capabilities compared." },
      { property: "og:title", content: "Sendlyio vs Instantly" },
      { property: "og:description", content: "Side-by-side comparison: features, pricing, AI, and deliverability." },
    ],
    links: [{ rel: "canonical", href: "/vs/instantly" }],
  }),
});

function VsInstantly() {
  return (
    <ComparePage
      competitor="Instantly"
      tagline="The AI-first alternative to Instantly — without per-inbox fees."
      intro="Instantly pioneered unlimited inbox sending. Sendlyio takes it further with a true AI campaign agent, smarter reply triage, and pricing that doesn't punish you for scaling."
      reasons={[
        { title: "True AI agent", desc: "Tell Sendlyio your offer; it writes sequences, builds the list, and launches. Instantly's AI is mostly subject-line tweaks." },
        { title: "Unlimited campaigns on Agency", desc: "Run as many simultaneous campaigns as you want on the Agency plan. Instantly's higher tiers cap campaigns or charge per seat." },
        { title: "Smarter reply triage", desc: "AI categorizes every reply and drafts a response. Save hours every week." },
      ]}
      rows={[
        { feature: "Multi-inbox sending", sendlyio: "Up to 10", competitor: true },
        { feature: "AI sequence generation", sendlyio: true, competitor: "Limited" },
        { feature: "AI campaign agent", sendlyio: true, competitor: false },
        { feature: "Built-in warmup", sendlyio: true, competitor: true },
        { feature: "AI reply triage + drafts", sendlyio: true, competitor: false },
        { feature: "Email verification", sendlyio: "Built-in", competitor: "Paid add-on" },
        { feature: "A/B testing", sendlyio: true, competitor: true },
        { feature: "Free plan", sendlyio: true, competitor: false },
        { feature: "Public API", sendlyio: true, competitor: "Higher tier" },
      ]}
      pricing={[
        { plan: "Starter / Free", sendlyio: "$0", competitor: "No free plan" },
        { plan: "Growth", sendlyio: "$49/mo", competitor: "$97/mo" },
        { plan: "Scale", sendlyio: "$149/mo", competitor: "$358/mo" },
      ]}
    />
  );
}
