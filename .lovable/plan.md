# Full Paddle Checkout Flow

## Current state
- ✅ Paddle webhook (`/api/public/hooks/paddle`) — signed, idempotent, handles subscription + transaction events
- ✅ `subscriptions` table — writes locked to service role
- ✅ Pricing page Subscribe button — already calls `openCheckout` when configured + price IDs exist
- ✅ `@paddle/paddle-js` SDK installed, `useCheckout` hook ready
- ❌ Billing page is a stub
- ❌ No portal-session server fn (Manage Subscription / Update Payment / Cancel)
- ❌ `paddle_price_*_id` values in `plans` table are empty
- ❌ `VITE_PADDLE_CLIENT_TOKEN`, `VITE_PADDLE_ENV`, `PADDLE_WEBHOOK_SECRET` not set

## What I'll build

### 1. Billing page (`src/routes/_authenticated/billing.tsx`)
- **Current plan card** — name, price, status (trial / active / past_due / canceling), trial-ends or next-renewal date
- **Usage meters** — leads, sends, AI credits, inboxes used vs plan limits (progress bars)
- **Plan switcher** — table of all public plans with monthly/annual toggle. Current plan disabled; others show "Upgrade" or "Switch" button that opens Paddle checkout overlay
- **Manage subscription** — button that calls new `getPaddlePortalUrl` fn, redirects to Paddle-hosted portal (update card, view invoices, cancel)
- **Cancel banner** — if `cancel_at` is set, show "Your plan ends on {date}" with re-activate link to portal
- **Success toast** — when URL has `?checkout=success`, show "Subscription activated! It may take a few seconds to reflect"

### 2. New server fn `getPaddlePortalUrl`
- File: `src/lib/paddle/subscription.functions.ts`
- Authenticated, reads user's `paddle_customer_id`
- Calls Paddle Management API: `POST /customers/{id}/portal-sessions` with `PADDLE_API_KEY`
- Picks API base from `PADDLE_ENV` env (`sandbox` → `https://sandbox-api.paddle.com`, else `https://api.paddle.com`)
- Returns `{ url }` (urls.general.overview); throws if no customer ID yet (user must have completed first checkout)

### 3. Signup → checkout handoff (already wired via `?plan=&cycle=` query)
- Verify `src/routes/signup.tsx` reads these params and after successful signup, redirects to `/billing?plan=...&cycle=...&autocheckout=1`. Billing page then auto-opens checkout for that plan on mount.

## What YOU need to do (cannot be automated)

1. **Create products + prices in Paddle dashboard** (sandbox first):
   - Sendlyio Starter — monthly $25, yearly $240
   - Sendlyio Growth  — monthly $47, yearly $451
   - Sendlyio Agency  — monthly $129, yearly $1238
   Note each price ID (`pri_xxxx`).

2. **Give me the price IDs** — I'll run a migration to populate `plans.paddle_price_monthly_id` / `paddle_price_yearly_id`.

3. **Configure secrets** (I'll prompt via `add_secret` when ready):
   - `VITE_PADDLE_CLIENT_TOKEN` — Paddle dashboard → Developer tools → Authentication → Client-side token (build secret — workspace settings)
   - `VITE_PADDLE_ENV` — `sandbox` or `live` (build secret)
   - `PADDLE_WEBHOOK_SECRET` — Paddle → Notifications → create webhook to `https://sendlyio.com/api/public/hooks/paddle`, copy secret
   - `PADDLE_ENV` — `sandbox` or `live` (runtime, for portal API calls)

4. **Configure Paddle webhook** — point at `https://sendlyio.com/api/public/hooks/paddle`, subscribe to: `subscription.created`, `subscription.activated`, `subscription.updated`, `subscription.canceled`, `subscription.paused`, `subscription.resumed`, `transaction.completed`, `transaction.payment_failed`.

## Technical notes
- Portal session API requires a `paddle_customer_id`, which we get after the first checkout. New users see "Subscribe to a plan to unlock portal" instead.
- All subscription writes still flow through the webhook only — no client write paths added.
- Billing page protected by `_authenticated` layout (no SSR auth issue).
- Annual prices displayed as `$X/mo, billed yearly`; checkout sends the yearly `pri_xxxx`.

Confirm and I'll start with steps 1–2 (billing page + portal fn). When that's merged, ping me with your Paddle price IDs and I'll patch the migration + walk you through the secrets.