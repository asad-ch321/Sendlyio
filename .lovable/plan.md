# Plan: Naye Logo Variants + Light Theme Rollback

## Part 1 — 4 Logo Variants generate karna

Designer's choice color treatments — har variant alag personality:

| # | Direction | Style | Color treatment |
|---|-----------|-------|-----------------|
| **V1** | Modern minimal wordmark | Geometric sans, custom 'd' aur 'y' ligature, no icon | Solid Deep Indigo `#1E1B4B` — corporate-clean |
| **V2** | Modern minimal wordmark | Rounded humanist sans, dot-over-i as plasma orb | Violet gradient `#7C3AED → #A78BFA` |
| **V3** | Paper plane mark | Origami plane, sharp geometric, lockup right of mark | Black wordmark + violet accent plane |
| **V4** | Paper plane mark | Plane forming an 'S' curve trail, glass/duotone mark | Indigo→Plasma gradient (mark) + indigo wordmark |

Har variant ke 4 deliverables:
- `vN-lockup-light.png` (light bg — primary, since site light hai)
- `vN-lockup-dark.png` (dashboard dark mode ke liye)
- `vN-mark.png` (square icon)
- `vN-favicon.png` (favicon source)

**Files only generated to `/mnt/documents/logo-variants/` for approval — koi project file abhi touch nahi.**

Approval ke baad sirf 1 winning variant ko `src/assets/` + `public/` mein wire karenge (same wiring jo last time hui thi).

## Part 2 — Light theme rollback (public site)

Currently `ThemeProvider` default `"dark"` hai aur poori app pe apply hota hai. Iska scope reduce karenge:

### Changes:
1. **`src/components/theme-provider.tsx`**
   - Default theme `"light"` ho jaye
   - `applyTheme` ko optional `scope` accept karaayenge — body-level dark class sirf `_authenticated` routes ke ander apply ho
   - Theme storage key `"ui-theme"` rahega lekin sirf authenticated section ke liye effective

2. **Public routes (`__root.tsx` shell)**
   - Hard-force light: `<html>` se `dark` class hamesha strip — public layout mount hote hi `document.documentElement.classList.remove('dark')`
   - Public header/footer pe theme toggle button (agar koi hai) hide

3. **Authenticated layout (`src/routes/_authenticated.tsx`)**
   - Yahan ek scoped `<div className={resolvedTheme === 'dark' ? 'dark' : ''}>` wrapper add karenge jo sidebar+main ko wrap kare
   - Existing settings drawer mein theme toggle as-is — sirf dashboard area pe asar daley
   - Note: Tailwind ka `dark:` variant `.dark` ancestor pe depend karta hai, to scoped wrapper kaafi hai

4. **Login / Signup / Onboarding routes**
   - Ye public-ish hain → light theme force

### Resulting behaviour:
- `/`, `/features`, `/pricing`, `/blog`, `/login`, etc. → hamesha light
- `/dashboard`, `/campaigns`, `/inboxes`, `/settings`, etc. → user choice (light/dark), settings drawer mein toggle

## Order of execution
1. 4 logo variants generate karke `/mnt/documents/` mein artifacts ke roop mein dikhaun
2. User select kare jo pasand hai
3. Light theme rollback wire karein
4. Selected logo ko app mein wire karein (assets + favicons)

## Open question
Logo generation ke baad agar koi variant exactly fit nahi karta to refine round chahiye? (Default: haan, 1 refinement round bhi karenge winning variant pe)

Confirm karo to build mode mein shift karke V1–V4 banana shuru karun.
