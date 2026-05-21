# Brand Guidelines vs Current Website — Audit

Brand guidelines PDF aur current website ka comparison. Pehle audit, phir agar aap chahein to align kar denge.

## Quick verdict

Mostly aligned hai — purple palette + glass + Inter body sahi direction me hai. Lekin **4 important mismatches** hain jo brand book se hat ke hain.

## Mismatches (fix karne layak)

### 1. Display font — Space Grotesk MISSING
- Brand: Display = **Space Grotesk Bold** (headlines, hero, H1/H2).
- Current: sirf **Inter** load hoti hai (`__root.tsx` line 76). Saare headings Inter Extrabold use kar rahe hain.
- Impact: Hero "Email, reimagined" jaisi headings brand voice me nahi.

### 2. Default theme — light mode
- Brand: dark-first identity. Background = **Midnight #0F0B1F**, surface = **Deep Indigo #1E1B4B**. PDF saari mockups dark dikhati hai.
- Current: light mode default hai (system preference par). `:root` me near-white background.
- Impact: Naye visitors ko brand "calm dark intelligent" feel nahi milti.

### 3. Primary purple — slight hue/chroma shift
- Brand: Electric Violet **#7C3AED** (≈ oklch 0.55 0.26 285).
- Current: `--primary: oklch(0.58 0.21 280)` — thoda light, kam chroma, thoda neela.
- Impact: chhota hai but exact brand match ke liye tune karna chahiye.

### 4. Supporting colors missing as tokens
Brand defines but `styles.css` me nahi hain:
- **Mint Reply #34D399** (success states ke liye — abhi success token alag green hai)
- **Warm Coral #FB7185** (alerts/highlights)
- **Soft Lavender #EDE9FE** (subtle surfaces)
- **Cloud White #FAFAFB**

## Already aligned (good)

- Glassmorphism (`.glass`, `.glass-strong`, blur 16/24px) ✓
- Purple bloom ambient background (`.ambient-bg` with floating purple blobs) ✓
- Signature gradient `linear-gradient(135deg, primary → primary-glow)` ✓ (brand wants 7C3AED → A78BFA → C4B5FD, current 2-stop — minor)
- Inter body font ✓
- JetBrains Mono for caption/mono ✓
- Rounded radius (`--radius: 0.875rem`) consistent with soft modern feel ✓
- Logo (sendlyio-logo.png) Pulse Wave envelope mark — matches brand ✓

## Voice & tone — UX copy

Brand says: short, confident, "you" not "the user", no exclamation marks, no jargon ("LLM", "prompt").
Audit: marketing copy is mostly aligned; haven't deep-scanned every CTA. Agar chahein to ek pass kar denge.

## Proposed fixes (if you say go)

```text
File                                  Change
────────────────────────────────────  ───────────────────────────────────────────
src/routes/__root.tsx                 Add Space Grotesk to Google Fonts <link>
src/styles.css                        --font-display: "Space Grotesk"
                                      --background (root) → dark Midnight
                                      OR force dark as default theme
                                      --primary tune to exact #7C3AED
                                      Add tokens: --mint-reply, --warm-coral,
                                      --soft-lavender, --cloud-white
                                      Update --gradient-primary to 3-stop
Headings (Hero, section titles)       className: font-display
```

## Recommendation

Sirf cosmetic + token-level changes hain, koi layout rework nahi. Safe aur fast.

Agar approve karein to ek hi turn me sab apply ho jayega.
