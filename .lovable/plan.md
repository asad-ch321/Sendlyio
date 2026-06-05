## Goal
Beta — Founding Member plan ko saari public pages se hata dena. Backend (plans row, `reserve_beta_spot` RPC, `beta_signups` table, server fns) intact rahega taake future mein wapas la sakein.

## Changes

### 1. `src/routes/pricing.tsx`
- `getBetaSpotsRemaining` / `reserveBetaSpot` imports + `useServerFn` + `useQuery(["beta-spots"])` block hata dein.
- `betaPlan` / `otherPlans` split hata kar sirf `allPlans.filter(p => p.id !== "beta")` use karein.
- Pura "Beta hero card" JSX block (lines ~162–230) aur `handleBetaCta` handler delete.
- FAQ se "What is the Beta..." question hata dein; "free trial" aur "warmup" answers se "(except Beta)" / "Beta," words hata dein.
- `head()` meta + og:description se Beta mentions hata kar generic copy: "Simple, transparent pricing for cold email at scale. Plans from $25/mo."
- Unused imports (`Sparkles` agar sirf beta mein use ho raha tha, `getBetaSpotsRemaining`, `reserveBetaSpot`) clean up.

### 2. `src/routes/signup.tsx`
- `reserveBetaSpot` import + `reserveSpot` hook hata dein.
- `isBeta`, beta-specific branches (pre-signup reserve, post-signup reserve, welcome redirect, AuthShell title/subtitle, "Beta plan will be auto-applied" notice) sab hata dein.
- `?plan=beta` query handling band — agar koi purana link aaye to normal signup flow chale.

### 3. Anywhere else
- `src/routes/_authenticated/admin.notifications.tsx` ka `<SelectItem value="beta">` admin-only audience selector hai, public nahi — chhoo nahi rahe.
- Landing / features / integrations pages mein direct "Beta" mention nahi mila — koi change nahi.

## Out of scope
- `plans` table ki beta row, `reserve_beta_spot` / `beta_spots_remaining` RPCs, `beta_signups` table, `src/lib/paddle/subscription.functions.ts` ke beta server fns — sab as-is rahenge.
- Memory note "Plans: Beta $15..." baad mein update karenge agar permanently kill karna ho.
