# Concept 4 (Pulse Envelope) — Full Variant Set

## Deliverables (4 PNG files in `/mnt/documents/logos/c4/`)

1. **`c4-lockup-light.png`** (1536×512, transparent)
   - White/light background usage
   - Envelope + pulse stroke: violet→plasma gradient
   - Wordmark "sendlyio": gradient (#7C3AED → #A78BFA), bold Sora

2. **`c4-lockup-dark.png`** (1536×512, transparent)
   - Dark background usage (Midnight `#0F0B1F`)
   - Envelope + pulse stroke: lifted gradient with subtle outer glow
   - Wordmark "sendlyio": gradient (#7C3AED → #A78BFA), bold Sora
   - Subtle violet glow halo behind mark for depth

3. **`c4-mark.png`** (1024×1024, transparent square)
   - Mark only, no wordmark — app icon ready
   - Envelope→pulse, centered, with breathing room
   - Works on both light and dark via transparency

4. **`c4-favicon.png`** (256×256, transparent square)
   - Simplified mark — pulse only or condensed envelope
   - Optimized for 32×32 / 16×16 legibility (thicker stroke, no fine details)

## Build approach

- Pure Python + Pillow / cairosvg — generate as SVG first for crispness, then rasterize at exact sizes
- Sora font downloaded from Google Fonts for accurate wordmark rendering
- Transparent PNGs (no white background baked in)
- QA pass: open each PNG and verify against light + dark mock backgrounds; fix stroke weight / glow / margins before delivery

## After you pick a final

I will not touch the webapp yet — you'll review all 4 files first. Once approved, next step is wiring them into the app:
- Drop mark + lockup into `src/assets/`
- Replace logo in nav/header, footer, and any `<Logo />` component
- Wire favicon + apple-touch-icon in `src/routes/__root.tsx` head
- Update OG image references

Reply "ok" or "approve" to proceed.
