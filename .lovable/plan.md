# Webapp mein C4 (Pulse Envelope) Logo Wire Karna

## Files jo update honge

### 1. `src/assets/` (new lockup PNGs)
- `src/assets/sendlyio-logo.png` — **replace** existing with `c4-lockup-dark.png` (app dark theme hai, glow + gradient wordmark dikhega)
- `src/assets/sendlyio-logo-light.png` — **new**, `c4-lockup-light.png` (future light surfaces ke liye, e.g. emails)
- `src/assets/sendlyio-mark.png` — **new**, `c4-mark.png` (square mark, agar kahin sirf icon chahiye)

### 2. `public/` (favicons + PWA + apple-touch)
Replace these from `c4-favicon.png` and `c4-mark.png` (resize via Pillow):
- `public/favicon-16.png` (16×16)
- `public/favicon-32.png` (32×32)
- `public/favicon.ico` (multi-size ICO from mark)
- `public/apple-touch-icon.png` (180×180)
- `public/icon-192.png` (192×192, PWA)
- `public/icon-512.png` (512×512, PWA)

### 3. No code changes needed in these (auto-pickup via existing imports)
- `src/components/public/PublicHeader.tsx` — imports `sendlyio-logo.png` ✓
- `src/components/public/PublicFooter.tsx` — same ✓
- `src/routes/_authenticated.tsx` — same ✓
- `src/routes/login.tsx` — same ✓

### 4. `src/routes/__root.tsx` — OG image update
- Update `og:image` to point to new logo URL (upload `c4-mark.png` or use the lockup-dark hosted)
- Decision: keep existing R2 OG image as-is for now (it's a full preview screenshot, more compelling than just a logo). Skip OG image change unless you want logo-only share preview.

## Build steps

1. Copy 3 lockup/mark PNGs into `src/assets/`
2. Generate 6 favicon/icon sizes via Pillow resize from `c4-favicon.png` (small) and `c4-mark.png` (large) — write a small script
3. Build `favicon.ico` (multi-resolution: 16, 32, 48) using Pillow's ICO support
4. Drop them into `public/`

## QA after wiring

- Open `/` (PublicHeader logo visible)
- Open `/login`
- Open `/dashboard` (sidebar logo via `_authenticated`)
- Check footer
- Verify favicon in browser tab
- Mobile viewport (484px) — header logo size sahi ho

Confirm karo to start.
