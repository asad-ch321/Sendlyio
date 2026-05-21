# Sendlyio Payments — Manual Paddle Integration

Stripe Pakistan support nahi karta, aur Lovable ka automated Paddle setup cold-email category me block hai — so hum **manual Paddle integration** banayenge aapke already-approved account se. Parallel me aap Paddle dashboard me Sendlyio ko naye product ke roop me compliance review pe submit karenge.

## Pricing structure (3 tiers, Smartlead/Instantly match, volume + low price)

Yearly ~20% off (2 mahine free). Sab paid plans pe **14-day free trial, no card required**.

| Plan    | Monthly | Yearly  | Inboxes    | Leads   | Emails/mo | AI credits | Persona             |
| ------- | ------- | ------- | ---------- | ------- | --------- | ---------- | ------------------- |
| Trial   | Free    | —       | 1          | 50      | 100       | 50         | (signup default)    |
| Starter | $29     | $278    | 2          | 1,000   | 5,000     | 1,500      | Solo founder / SDR  |
| Growth  | $79     | $758    | 10         | 10,000  | 30,000    | 5,000      | Small B2B team      |
| Scale   | $179    | $1,718  | Unlimited  | 50,000  | 150,000   | 15,000     | Agency / scale-up   |

Numbers confirm karne ke baad `plans` table aur `/pricing` page is ek source of truth se sync honge (currently dono mismatched hain).

## Build approach: sandbox-first, parallel approval

Aap Paddle dashboard me Sendlyio ko submit karo compliance ke liye. Sath sath main yeh sandbox me build kar deta hoon — koi real charge nahi, koi risk nahi. Jab Paddle approve kare, ek env-var flip se live mode pe switch.

## Phase 1 — Legal pages (compliance ke liye zaroori)

Paddle review ke liye website pe yeh chahiye honge:
- `/terms` — Terms of Service
- `/privacy` — Privacy Policy
- `/refund-policy` — Refund / cancellation policy
- `/anti-spam-policy` — Cold email AUP (sender responsibilities, CAN-SPAM/GDPR mention, prohibited use)
- `/contact` — Support email + business address

Sab pages footer me link honge. Content placeholder hoga — aap business details fill kar lena.

## Phase 2 — Database schema

Plans table ko sync karo new pricing ke sath. Migrations:
- `plans` table update: naye prices, limits, aur `paddle_price_monthly_id` / `paddle_price_yearly_id` columns add.
- `subscriptions` table already exist hai (`paddle_customer_id`, `paddle_subscription_id`, `billing_cycle`, `trial_ends_at`, `current_period_end`) — bas verify karenge.
- `webhook_events` table (idempotency ke liye) — `event_id PK`, prevents duplicate processing.

## Phase 3 — Paddle.js client integration

- `Paddle.js` script `__root.tsx` me lazy-load.
- Environment flag (`VITE_PADDLE_ENV` = `sandbox` / `production`) aur `VITE_PADDLE_CLIENT_TOKEN` se initialize.
- `/pricing` aur `/billing` ke "Upgrade" buttons Paddle overlay checkout open karenge, logged-in user ka email + `user_id` (custom_data) pre-fill.

## Phase 4 — Server function: get current subscription + plan

`getMySubscription()` server fn — current plan, status, trial end, next renewal, usage vs limits. `/billing` page is se hydrate hoga.

## Phase 5 — Webhook handler

`src/routes/api/public/webhooks/paddle.ts` server route:
- HMAC signature verify (`PADDLE_WEBHOOK_SECRET`)
- Idempotency check via `webhook_events` table
- Handle: `subscription.created`, `subscription.updated`, `subscription.canceled`, `subscription.paused`, `subscription.resumed`, `transaction.completed`, `transaction.payment_failed`
- `subscriptions` row upsert (status, plan_id derived from `paddle_price_id`, `current_period_end`, `cancel_at`)
- Trial expiry → downgrade to Trial plan limits

## Phase 6 — `/billing` page rebuild

- Current plan card (name, price, billing cycle, next renewal / trial end)
- Usage bars: inboxes used/max, leads used/max, emails sent this period, AI credits remaining
- Upgrade / downgrade / cancel buttons → Paddle hosted customer portal
- Past invoices list (Paddle transactions API)

## Phase 7 — `/pricing` page sync

- Pricing tiers DB ke `plans` table se hydrate (no more hardcoded mismatch).
- Monthly / Yearly toggle.
- "Start 14-day trial" CTA → signed-in user direct checkout, signed-out → signup → checkout.

## Phase 8 — Plan limits enforcement

App ke andar limits enforce karenge:
- Add inbox → check `inboxes.count < plan.max_inboxes`
- Send email → daily/monthly usage meter check
- Add leads → `leads.count < plan.max_leads`
- AI personalization → AI credits debit, 0 hone pe block
- Limit hit → upgrade prompt modal.

## Phase 9 — Sandbox → Live switch

Sirf 2 env vars badalne hain (`PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `VITE_PADDLE_ENV`, `VITE_PADDLE_CLIENT_TOKEN`). Code change nahi.

## Secrets jo aapko provide karne honge

Phase 3 ke time:
- `PADDLE_API_KEY` (sandbox + later production)
- `PADDLE_WEBHOOK_SECRET` (Paddle dashboard → Notifications → webhook endpoint create karne ke baad)
- `VITE_PADDLE_CLIENT_TOKEN` (Paddle dashboard → Developer tools → Authentication → client-side token)
- Har plan ke `price_id` (monthly + yearly) — total 6 IDs

## Open questions before we start

1. Pricing table upar ki numbers OK hain? (Starter $29, Growth $79, Scale $179)
2. Agency-specific features (white-label, sub-accounts, workspaces) abhi Scale me include karne hain ya later?
3. Refund policy ka tone — "no refunds, cancel anytime" ya "7-day money-back guarantee"?
