## Beta Plan ($15/mo, 20 spots) — Implementation Plan

### 1. Database migration
- `plans` table me `beta` row insert: $15/mo, sort_order=-1, max_inboxes=1, max_emails_per_month=2500, max_leads=500, ai_credits=1500, features=["Full platform access", "Price locked forever ($15/mo)", "Founding Member status", "Direct founder support", "Limited to 20 members"]
- Naya table `beta_signups`: `id`, `user_id` (unique), `email`, `status` (reserved/active/refunded), `created_at`
- RLS: user apna row dekh sake; insert sirf authenticated user apne user_id pe
- `SECURITY DEFINER` function `public.beta_spots_remaining()` → `20 - count(*) where status in ('reserved','active')` (public callable)
- Trigger: jab profile create ho aur `raw_user_meta_data->>'plan' = 'beta'`, automatically `beta_signups` me reserved row insert (handle_new_user me extend)

### 2. Server function (`src/lib/paddle/subscription.functions.ts`)
- `getBetaSpotsRemaining` — public, `rpc('beta_spots_remaining')` call kare, `{ remaining: number }` return
- `reserveBetaSpot` — auth-protected, current user ke liye `beta_signups` me insert (agar spots > 0); race-condition handle (count + insert atomic via DB function)

### 3. Signup flow update (`src/routes/signup.tsx`)
- Query param `?plan=beta` detect kare
- Signup karte waqt `raw_user_meta_data.plan = 'beta'` pass kare
- Post-signup: agar beta, dashboard ki bajaye `/onboarding?welcome=beta` ya success toast

### 4. Pricing page redesign (`src/routes/pricing.tsx`)
- `useQuery` se `getBetaSpotsRemaining` fetch (30s refetch)
- Layout (desktop): Beta full-width hero card upar, neeche 3-col grid (Starter / Growth / Agency)
- Layout (mobile, 484px): Beta full-width upar, baqi 3 ek column stack
- Beta card styling:
  - Gradient border: `from-primary via-fuchsia-500 to-primary` (1px ring + outer glow `shadow-[0_0_60px_-10px] shadow-primary/40`)
  - Top badge: "FOUNDING MEMBER" (gradient pill)
  - Urgency badge (top-right corner): `Only {remaining} spots left` with pulse animation; agar `remaining === 0` → "All spots claimed" + CTA disabled
  - Price: `$15` big, sub-line "Price locked forever"
  - 5 features with check icons
  - CTA: "Claim Founding Spot" → `/signup?plan=beta` (logged-out) ya direct `reserveBetaSpot` call (logged-in, redirect to dashboard)
  - Annual toggle disabled hint: "Beta is monthly-only"
- Existing 3 plans: chhote, "Most popular" badge Growth pe rahe (jaisa hai)

### 5. FAQ update
- Naya entry: "What is the Beta plan?" → 20 founding members, $15 forever locked, full access, direct founder support

### Technical notes
- Race condition: `reserveBetaSpot` ek DB function me wrap (count + insert atomic with row lock) — overselling se bachne ke liye
- Paddle integration baad me: jab price ID add ho, existing reserved users ko email se checkout link bhejenge (manual ya cron). Abhi Paddle wiring out of scope.
- Mobile breakpoint: `md:grid-cols-3` baqi plans ke liye, Beta hamesha full-width

### Files affected
- New migration (plans row + beta_signups table + RPC function + trigger update)
- `src/lib/paddle/subscription.functions.ts` (2 new functions)
- `src/routes/pricing.tsx` (full redesign)
- `src/routes/signup.tsx` (plan param handling)

Approve karein to migration se start karta hoon.