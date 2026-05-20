# Referral Program — Simple

Har signed-up user ko apna referral link milay. Track signups + paid conversions. Admin manually payouts mark karega.

## User experience

- **Dashboard pe naya tab "Referrals"** (`/referrals`):
  - Unique link: `https://sendlyio.com/?ref=ABC123` — copy button
  - Stats cards: Clicks · Signups · Paid conversions · Total earned
  - "Referred users" table: masked email (`j***@gmail.com`), signup date, status (Free / Paid), commission
  - "Payouts" table: amount, status (pending / paid), date, admin note

- **Landing page** (`/` aur baki public routes): agar URL main `?ref=CODE` ho, to 30-din cookie set ho jaye. Signup ke waqt cookie read karke attribution save.

- **Admin pe naya tab "Referrals"** (`/admin/referrals`):
  - Saare referrers list with totals
  - Per-user: signups, paid count, pending commission, paid commission
  - Payout mark karne ka button (amount + note)
  - Commission rate config (default 30% for 12 months)

## Tracking flow

```text
1. User clicks https://sendlyio.com/?ref=ABC123
   -> Cookie "sendly_ref" = "ABC123" set (30 days)
   -> referral_clicks row inserted (code, ip_hash, ua)

2. User signs up
   -> handle_new_user trigger reads cookie via signup metadata
   -> referrals row inserted (referrer_user_id, referred_user_id, status='signup')

3. User pays first subscription (Paddle webhook)
   -> referrals.status = 'paid', paid_at = now()
   -> referral_commissions row inserted (amount = 30% of first payment, recurring 12 months)

4. Admin marks payout
   -> referral_payouts row inserted (linked to commissions)
```

## Technical details

### DB tables (new)

- **referral_codes** — `user_id` (unique), `code` (unique 8-char), `created_at`
- **referral_clicks** — `code`, `ip_hash`, `user_agent`, `referrer_url`, `created_at`
- **referrals** — `referrer_user_id`, `referred_user_id` (unique), `code`, `status` (signup / paid / churned), `signed_up_at`, `paid_at`
- **referral_commissions** — `referrer_user_id`, `referred_user_id`, `subscription_id`, `amount_cents`, `period_month` (1-12), `status` (pending / paid), `created_at`
- **referral_payouts** — `referrer_user_id`, `amount_cents`, `status`, `note`, `paid_at`, `created_at`
- **referral_settings** (single row) — `commission_rate` (default 0.30), `duration_months` (12), `cookie_days` (30)

RLS: user sirf apni rows dekhe; admin sab kuch (`has_role('admin')`).

### Server functions (`src/lib/referrals.functions.ts`)

- `getMyReferralData()` — link, stats, referred list, commissions, payouts
- `ensureReferralCode()` — agar code nhi hai to generate
- `trackReferralClick({ code })` — public, rate-limited
- Admin: `listReferrers()`, `markPayout({ userId, amountCents, note })`, `updateSettings()`

### Public route

- `src/routes/api/public/r/$code.ts` — optional redirect endpoint `sendlyio.com/r/ABC123 → /?ref=ABC123` (sharable short URL)

### Cookie + signup attribution

- Root layout: `useEffect` reads `?ref=` from URL, sets `sendly_ref` cookie (`max-age=2592000; sameSite=Lax`).
- Signup flow (`src/routes/signup.tsx` / Google OAuth): cookie value ko `supabase.auth.signUp({ options: { data: { ref_code: cookieValue } } })` main bhejein.
- `handle_new_user` trigger update: agar `raw_user_meta_data->>'ref_code'` ho, to `referrals` row insert kare.

### Paddle webhook → commission

- Existing webhook handler main: jab `subscription_created` ya pehla `transaction.completed` aaye, check karein agar user ka `referrals` row hai with `status='signup'`. Update to `paid`, aur first `referral_commissions` row insert (30% of payment).
- Recurring: har month subscription renewal pe (12 months tak) aur ek `referral_commissions` row insert.

### Routes added

- `src/routes/_authenticated/referrals.tsx` — user dashboard
- `src/routes/_authenticated/admin.referrals.tsx` — admin view
- Sidebar link: "Referrals" (user) aur admin nav main "Referrals"

## Out of scope (future)

- Affiliate application/approval workflow
- Multi-tier / custom rates
- Automatic payouts (Paddle/Stripe Connect)
- Marketing materials, banners, etc.
