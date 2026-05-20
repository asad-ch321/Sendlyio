import { createFileRoute } from "@tanstack/react-router";
import { ComparePage } from "@/components/public/ComparePage";

export const Route = createFileRoute("/vs/lemlist")({
  component: VsLemlist,
  head: () => ({
    meta: [
      { title: "Sendlyio vs Lemlist — Cold Email Comparison (2026)" },
      { name: "description", content: "Sendlyio vs Lemlist compared: AI agent, deliverability, multichannel, and pricing." },
      { property: "og:title", content: "Sendlyio vs Lemlist" },
      { property: "og:description", content: "Compare features, pricing, AI capabilities, and deliverability." },
    ],
    links: [{ rel: "canonical", href: "/vs/lemlist" }],
  }),
});

function VsLemlist() {
  return (
    <ComparePage
      competitor="Lemlist"
      tagline="The deliverability-first alternative to Lemlist — without the per-seat tax."
      intro="Lemlist is known for personalization and multichannel. Sendlyio gives you a stronger AI agent and pricing that doesn't scale with team size."
      reasons={[
        { title: "Deliverability rails", desc: "Built-in warmup, inbox rotation, and bounce protection on every plan — not gated behind upsells." },
        { title: "AI agent, not just images", desc: "Sendlyio writes, segments, and launches whole campaigns. Lemlist personalizes images well but lacks a true agent." },
        { title: "Predictable pricing", desc: "No per-seat fees. One price scales your whole team." },
      ]}
      rows={[
        { feature: "Unlimited inbox sending", sendlyio: true, competitor: "Limited per plan" },
        { feature: "AI sequence generation", sendlyio: true, competitor: true },
        { feature: "AI campaign agent", sendlyio: true, competitor: false },
        { feature: "Built-in warmup", sendlyio: true, competitor: "Add-on" },
        { feature: "AI reply triage + drafts", sendlyio: true, competitor: false },
        { feature: "Image / video personalization", sendlyio: "Roadmap", competitor: true },
        { feature: "Multichannel (LinkedIn)", sendlyio: "Roadmap", competitor: true },
        { feature: "Per-seat pricing", sendlyio: false, competitor: true },
        { feature: "Free plan", sendlyio: true, competitor: false },
      ]}
      pricing={[
        { plan: "Starter / Free", sendlyio: "$0", competitor: "No free plan" },
        { plan: "Growth", sendlyio: "$49/mo", competitor: "$69/seat" },
        { plan: "Scale", sendlyio: "$149/mo", competitor: "$129/seat" },
      ]}
    />
  );
}
