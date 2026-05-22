# 5 Logo Concepts for Sendlyio

Brand tokens (from `src/styles.css` + memory):
- Electric Violet `#7C3AED`, Plasma Purple `#A78BFA`, Deep Indigo `#1E1B4B`, Midnight `#0F0B1F`
- Wordmark font: Sora (bold), tracking tight
- Vibe: AI-native cold email SaaS, founder-led, modern, premium

## Concepts

1. **Paper Plane Prism** — geometric origami plane fused with a refracting prism; violet→plasma gradient; wordmark right of mark.
2. **Orbit Send** — small circle (email node) orbiting a larger gradient sphere with a motion arc tail; suggests warmup + sending loops.
3. **Monogram "S" Spark** — bold geometric "S" cut from a square, with a small spark/diagonal AI accent inside the negative space; minimal, app-icon ready.
4. **Pulse Envelope** — minimalist envelope outline morphing into a sound/sine pulse on the right edge; thin-stroke modern, gradient stroke.
5. **Beam Arrow** — sharp upward-right arrow built from layered gradient beams (deliverability + growth metaphor); wordmark below or beside.

## Deliverable

- Each concept rendered as a transparent PNG on white-friendly background
- Two variants per concept: **mark-only** (square, app-icon) + **horizontal wordmark+mark**
- All saved under `/mnt/documents/logos/` as `concept-1-mark.png`, `concept-1-lockup.png`, ... `concept-5-*.png`
- Side-by-side comparison sheet `/mnt/documents/logos/compare.png` so you can pick quickly

## After you pick

- Replace logo in webapp (favicon, header/navbar, footer, OG image references)
- Update `src/assets/` with the chosen mark + lockup
- Wire into `__root.tsx` head (favicon + apple-touch-icon) and any `<Logo />` component

Reply with the number (1–5) once you've reviewed.
