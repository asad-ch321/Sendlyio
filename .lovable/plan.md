# Sendlyio Payments Setup (Paddle)

Aap apna purana approved Paddle account use karenge, aur Sendlyio me proper subscription billing (monthly + yearly) enable karenge.

## Phase 1 — Paddle enable + account linking

- Lovable ka built-in Paddle payments enable karenge (`enable_paddle_payments`).
- Sign-up form me **wahi email** dalna jo aapne purane Lovable project ke approved Paddle account me use ki thi — taake same Paddle account is project se link ho jaye (alag account banane ki zaroorat nahi).
- Pehle test (sandbox) environment milega — pricing aur checkout safely test ho jayega bina real money.
- Live mode purane account ki approval ke base par seamlessly kaam karega.

## Phase 2 — Pricing finalize

Abhi mismatch hai: database me `Starter $79 / Pro $149` hain, lekin public `/pricing` page par `Free / Growth $49 / Scale $149` dikha hai. Ek source of truth banayenge.

Proposed plans (monthly / yearly — yearly ~20% off):

| Plan    | Monthly | Yearly  | Inboxes | Leads   | Emails/mo | AI credits |
| ------- | ------- | ------- | ------- | ------- | --------- | ---------- |
| Trial   | Free    | —       | 1       | 50      | 100       | 50         |
| Starter | $39     | $374    | 2       | 2,000   | 5,000     | 1,500      |
| Growth  | $99     | $950    | 10      | 10,000  | 30,000    | 5,000      |
| Scale   | $249    | $2,390  | Unlimited | 50,000 | 150,000  | 15,000     |

Numbers placeholder hain — confirm/adjust kar lena. `plans` table aur `/pricing` page dono is se sync honge.

## Phase 3 — Products in Paddle

Har plan ke liye Paddle me **2 prices** banayenge (monthly + yearly) using `batch_create_product`. Price IDs database me `subscriptions.paddle_price_id` / nayi `plans.paddle_*` columns me store honge.

## Phase 4 — Checkout flow

- `/billing` page rebuild: current plan, usage bar, upgrade/downgrade buttons.
- `/pricing` page CTAs ko Paddle checkout overlay se connect karenge (logged-in user ka email pre-fill).
- 14-day free trial sab paid plans par (already pricing page promise hai).
- Yearly/monthly toggle.

## Phase 5 — Webhooks + entitlements

- `/api/public/webhooks/paddle` server route — signature verify, phir `subscriptions` table update (status, plan_id, current_period_end, cancel_at).
- Subscription events: `subscription.created`, `subscription.updated`, `subscription.canceled`, `transaction.completed`.
- App ke andar plan limits enforce karenge (max_inboxes, max_emails_per_month, max_leads, ai_credits) — current code me `usage_meters` already hai, bas plan limits ke against check add karenge.

## Phase 6 — Customer portal

Paddle ka hosted customer portal use karenge billing/cancellation/invoices ke liye — `/billing` page se link.

## Technical notes

- Paddle subscriptions table already exist hai (`paddle_customer_id`, `paddle_subscription_id`, `paddle_price_id`, `billing_cycle`, `trial_ends_at`, `current_period_end`).
- Webhook server route TanStack server route hoga (`src/routes/api/public/webhooks/paddle.ts`), service-role Supabase client se DB writes.
- Paddle webhook secret runtime secret me store hoga.
- AI credits + usage meters reset monthly on `current_period_end` rollover.

## Open question before we start

Pricing tiers/limits/prices upar wali table ke hisaab se chalein, ya aap apne numbers dena chahte ho?
