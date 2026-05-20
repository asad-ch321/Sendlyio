import { createFileRoute } from "@tanstack/react-router";
import { ComparePage } from "@/components/public/ComparePage";

export const Route = createFileRoute("/vs/smartlead")({
  component: VsSmartlead,
  head: () => ({
    meta: [
      { title: "Sendlyio vs Smartlead — Cold Email Platforms Compared (2026)" },
      { name: "description", content: "Sendlyio vs Smartlead: features, pricing, AI, deliverability, and ease of use compared side-by-side." },
      { property: "og:title", content: "Sendlyio vs Smartlead" },
      { property: "og:description", content: "Honest comparison: features, pricing, AI capabilities, and UX." },
    ],
    links: [{ rel: "canonical", href: "/vs/smartlead" }],
  }),
});

function VsSmartlead() {
  return (
    <ComparePage
      competitor="Smartlead"
      tagline="A modern, AI-first alternative to Smartlead with a cleaner UX."
      intro="Smartlead is powerful but built for power users with a steep learning curve. Sendlyio gives you the same deliverability rails with a clean, agent-driven workflow."
      reasons={[
        { title: "Easier to learn", desc: "Sendlyio's onboarding has you live in under 10 minutes. Smartlead has more knobs but more friction." },
        { title: "Native AI agent", desc: "Sendlyio writes, segments, and launches. Smartlead leans on third-party tools for the heavy AI lifting." },
        { title: "Reply intelligence built-in", desc: "Auto-classify replies, draft responses, and route hot leads — no Zapier needed." },
      ]}
      rows={[
        { feature: "Unlimited inbox sending", sendlyio: true, competitor: true },
        { feature: "Master inbox", sendlyio: true, competitor: true },
        { feature: "AI sequence generation", sendlyio: true, competitor: "Add-on" },
        { feature: "AI campaign agent", sendlyio: true, competitor: false },
        { feature: "Built-in warmup", sendlyio: true, competitor: true },
        { feature: "AI reply triage + drafts", sendlyio: true, competitor: "Basic" },
        { feature: "Email verification", sendlyio: "Built-in", competitor: "Add-on credits" },
        { feature: "Clean onboarding UX", sendlyio: true, competitor: "Steep" },
        { feature: "Free plan", sendlyio: true, competitor: false },
      ]}
      pricing={[
        { plan: "Starter / Free", sendlyio: "$0", competitor: "No free plan" },
        { plan: "Growth", sendlyio: "$49/mo", competitor: "$94/mo" },
        { plan: "Scale", sendlyio: "$149/mo", competitor: "$174/mo" },
      ]}
    />
  );
}
