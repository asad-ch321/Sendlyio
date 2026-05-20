import { Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/public/PublicLayout";
import { Button } from "@/components/ui/button";
import { Check, X, Minus } from "lucide-react";

export type CompareRow = {
  feature: string;
  sendlyio: true | false | string;
  competitor: true | false | string;
};

export type CompareProps = {
  competitor: string;
  tagline: string;
  intro: string;
  reasons: { title: string; desc: string }[];
  rows: CompareRow[];
  pricing: { plan: string; sendlyio: string; competitor: string }[];
};

function Cell({ value }: { value: true | false | string }) {
  if (value === true) return <Check className="mx-auto size-5 text-primary" />;
  if (value === false) return <X className="mx-auto size-5 text-muted-foreground/50" />;
  if (value === "—") return <Minus className="mx-auto size-5 text-muted-foreground/50" />;
  return <span className="text-sm">{value}</span>;
}

export function ComparePage(props: CompareProps) {
  const { competitor, tagline, intro, reasons, rows, pricing } = props;
  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-6 pt-20 pb-12 text-center md:pt-28">
        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs text-primary">
          Comparison
        </div>
        <h1 className="text-balance text-4xl font-extrabold tracking-tight md:text-6xl">
          Sendlyio <span className="text-gradient">vs {competitor}</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">{tagline}</p>
        <p className="mx-auto mt-4 max-w-3xl text-sm text-muted-foreground/80">{intro}</p>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-16">
        <h2 className="mb-6 text-center text-2xl font-semibold">Why teams switch to Sendlyio</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {reasons.map((r) => (
            <div key={r.title} className="glass rounded-2xl p-6">
              <h3 className="font-semibold">{r.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{r.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-16">
        <h2 className="mb-6 text-center text-2xl font-semibold">Feature comparison</h2>
        <div className="glass overflow-hidden rounded-2xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/50 bg-card/40">
                <th className="px-4 py-3 text-left font-medium">Feature</th>
                <th className="px-4 py-3 text-center font-semibold text-primary">Sendlyio</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">{competitor}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">{r.feature}</td>
                  <td className="px-4 py-3 text-center"><Cell value={r.sendlyio} /></td>
                  <td className="px-4 py-3 text-center"><Cell value={r.competitor} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-16">
        <h2 className="mb-6 text-center text-2xl font-semibold">Pricing compared</h2>
        <div className="glass overflow-hidden rounded-2xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/50 bg-card/40">
                <th className="px-4 py-3 text-left font-medium">Plan</th>
                <th className="px-4 py-3 text-center font-semibold text-primary">Sendlyio</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">{competitor}</th>
              </tr>
            </thead>
            <tbody>
              {pricing.map((p, i) => (
                <tr key={i} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">{p.plan}</td>
                  <td className="px-4 py-3 text-center font-medium">{p.sendlyio}</td>
                  <td className="px-4 py-3 text-center text-muted-foreground">{p.competitor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-center text-xs text-muted-foreground">Pricing as publicly listed at the time of writing. {competitor} pricing may have changed.</p>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-24 text-center">
        <div className="glass-strong rounded-3xl p-12">
          <h2 className="text-3xl font-extrabold tracking-tight">Ready to switch?</h2>
          <p className="mt-3 text-muted-foreground">Migrate from {competitor} in minutes. Import your sequences and lead lists in one click.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/pricing"><Button size="lg" variant="outline">See pricing</Button></Link>
            <Link to="/signup"><Button size="lg" className="gradient-primary border-0 text-primary-foreground">Get started</Button></Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
