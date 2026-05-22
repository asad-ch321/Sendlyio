## Goal
Headings ke liye **Sora** aur body ke liye **Manrope** font use karna (existing Space Grotesk + Inter ki jagah). JetBrains Mono (code/mono) waise hi rahega.

## Changes

**1. `src/routes/__root.tsx`** (line ~79)
Google Fonts stylesheet URL update karna:
- Remove: `Inter` + `Space Grotesk`
- Add: `Sora:wght@500;600;700;800` + `Manrope:wght@400;500;600;700;800`
- JetBrains Mono untouched

**2. `src/styles.css`** (lines 10–11)
Theme tokens update:
```css
--font-sans: "Manrope", ui-sans-serif, system-ui, sans-serif;
--font-display: "Sora", "Manrope", ui-sans-serif, system-ui, sans-serif;
```

## Scope
- Sirf font tokens + Google Fonts link change honge
- Headings (`h1`–`h6`) automatically Sora pe switch ho jayengi (already `var(--font-display)` use kar rahi hain styles.css line 192 pe)
- Body text Manrope pe switch ho jaye gi
- Koi component file edit nh hogi
