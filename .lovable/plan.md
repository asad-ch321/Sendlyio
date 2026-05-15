# Sendlyio Branding Kit — Plan

Aapke liye complete branding package banaunga: ek polished PDF guidelines + 6 ready-to-share social media posts. Sab kuch `/mnt/documents/` mein deliver hoga, aap directly download karke use kar sakte hain.

## Deliverables

### 1. Brand Guidelines PDF (`Sendlyio-Brand-Guidelines.pdf`)
Ek 8-page magazine-style PDF jisme:
- **Cover** — Sendlyio logo + gradient hero
- **Brand Story** — 1-line manifesto ("Cold email that actually replies")
- **Logo System** — mark + wordmark, clear space rules, do/don'ts
- **Color Palette** — swatches with hex/oklch values (Electric Violet, Plasma Purple, Deep Indigo, Midnight, Cloud White, Soft Lavender, Mint Reply, Warm Coral) + signature gradient
- **Typography** — Space Grotesk (headlines) + Inter (body) + JetBrains Mono (stats), with hierarchy samples
- **Visual Style** — glassmorphism, purple bloom glow, geometric shapes, grid patterns
- **Voice & Tone** — short list of brand voice principles
- **Application Examples** — preview tiles of social posts

### 2. Social Media Post Pack (1080×1080 PNG, Instagram/LinkedIn ready)
6 distinct posts covering the most common content types:

1. **Hero/Launch Post** — Big "Cold email that actually replies" headline on midnight gradient with violet glow
2. **Stat Post** — Huge "3.2×" number in JetBrains Mono with "more replies" subtitle
3. **Feature Highlight** — Glass card showing "AI Personalization" with icon + short description
4. **Tip/Quote Post** — White text on dark bg with gradient accent line ("Personalization > Volume")
5. **Carousel Cover** — "5 cold email mistakes killing your reply rate" hook style
6. **Testimonial Template** — Quote card with avatar placeholder + gradient border

Har post mein consistent: Sendlyio logo bottom-left, signature gradient accent, Space Grotesk headline, midnight/violet background palette.

## Technical Approach

- **PDF**: Generate via `reportlab` (Python) using exact hex values from Sendlyio's existing `src/styles.css` so guidelines match the live app
- **Posts**: Generate via `Pillow` (Python) — programmatic canvas with gradient backgrounds, embedded fonts (Space Grotesk + Inter from Google Fonts), and Sendlyio logo mark drawn as gradient square
- **QA**: Render every PDF page + post to JPG and visually inspect for overflow/contrast/alignment before delivering
- **Output**: Sab files `/mnt/documents/` mein, aapko `<presentation-artifact>` tags ke through download links milenge

## What I Won't Touch

Aapki app code (src/) bilkul untouched rahegi — yeh purely standalone branding assets hain jo aap social media, pitch decks, ya marketing kahin bhi use kar sakte hain.

Approve karein toh main banana shuru kar dunga.
