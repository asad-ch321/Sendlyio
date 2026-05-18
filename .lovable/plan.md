# Sendly V1 — Pricing, Trial, Billing + Onboarding

## Pricing (Premium Positioning — "AI Sales Agent", not "another cold email tool")

### Starter — $79/mo ($63/mo annual, $756/yr — save $192)
- 1 inbox, 1,000 leads/mo, 3,000 sends/mo
- **AI Agent on every lead** (default behavior)
- Auto-reply + intent classification + sentiment
- Warmup, unlimited campaigns, CSV+PDF reports
- Email support (24h)
- **Cost ~$10/user → 87% margin**

### Pro — $149/mo ($119/mo annual, $1,428/yr — save $360)
- 3 inboxes, 3,000 leads/mo, 8,000 sends/mo
- Everything in Starter +
- **Meeting booking automation** (Cal.com / Calendly)
- **Multi-step custom workflows** (if reply contains X → do Y)
- **A/B testing** (agent picks winner)
- Priority sentiment + intent
- Slack / webhook integrations
- Email + chat support (12h)
- **Cost ~$22/user → 85% margin**

### Annual discount: 20% off
### Refund: 7-day money-back (Paddle managed)
### No free plan — trial only

---

## Free Trial — 14 days, NO card

**Trial caps:**
- 1 inbox, 50 leads, 100 sends, 50 verifications, full agent enabled
- Agent on every lead (so user experiences full value)
- Meeting booking + multi-step locked (Pro upsell)

**Mandatory verification BEFORE trial activates:**
1. Email verification link (Lovable Emails)
2. Phone OTP via Twilio SMS (6-digit, 60s resend, all countries allowed)
3. IP fingerprint capture (hashed, stored)

**Abuse limits:**
- 1 phone = 1 trial per 6 months (lookup `trial_fingerprints.phone_hash`)
- 1 IP = max 3 trials per 6 months (soft block, manual override possible)
- Disposable email domains blocked
- Twilio SMS Pumping Protection enabled (recommend user activate in Twilio console post-launch)

Trial expiry → soft wall ("Pick a plan to continue"), no auto-charge.

---

## Build Scope

### 1. Payments — Paddle (Lovable Payments)
- Run `recommend_payment_provider` → `enable_paddle_payments`
- Create 4 Paddle products via `batch_create_product`:
  - Starter Monthly $79, Starter Annual $756
  - Pro Monthly $149, Pro Annual $1,428
- Webhook: `src/routes/api/public/hooks/paddle-webhook.ts` (signature verify, handle subscription lifecycle)

### 2. Twilio (Phone OTP)
- Connect Twilio via `standard_connectors--connect`
- Server fn `sendOtp(phone)` + `verifyOtp(phone, code)` via gateway
- Store OTP hash + expiry in new `phone_otps` table (5-min TTL, 3 attempts max)

### 3. Database (migration)
```
plans                  (already exists — UPDATE rows: prices, limits, features)
subscriptions          (already exists — extend: billing_cycle, trial_ends_at, paddle_customer_id)
usage_meters           (NEW: user_id, period_start/end, leads_used, sends_used, ai_gens_used, verifications_used)
trial_fingerprints     (NEW: user_id, email_domain, phone_hash, ip_hash, created_at, INDEX on phone_hash + ip_hash)
phone_otps             (NEW: user_id, phone, code_hash, expires_at, attempts)
```
All RLS-protected (user owns rows), service-role for webhook writes.

### 4. Plan limits constants
`src/lib/plan-limits.ts` — single source of truth. All gates read here.

### 5. Server functions (`src/lib/`)
- `checkout.functions.ts` — `createCheckoutSession(planId, cycle)`
- `subscription.functions.ts` — `getMySubscription()`, `cancelSubscription()`
- `usage.functions.ts` — `getMyUsage()`, `checkLimit(metric)` (called before send/AI/verify)
- `trial.functions.ts` — `startTrial()` (after email+phone verified), fingerprint check
- `otp.functions.ts` — `sendOtp()`, `verifyOtp()`

Wire `checkLimit()` into existing send-email, AI-gen, enrich, inbox-connect flows.

### 6. Auth + Onboarding
**Auth flow update:**
1. Email/password signup (existing) → email verify (Lovable Emails)
2. After email verified → **Phone verification screen** (mandatory)
3. After phone verified → fingerprint check → trial created
4. Then → 5-step onboarding wizard

**Onboarding wizard (`/onboarding`)** (uses existing `profiles.onboarding_step`):
1. Welcome + 3 value props
2. Business info (ICP, tone) — agent training
3. Connect inbox (Gmail OAuth / Outlook / SMTP)
4. Import first leads (CSV or skip)
5. Launch first campaign or skip → dashboard

### 7. Billing page (`/billing`)
- Current plan + status badge + renewal date
- Usage bars (leads, sends, AI gens, verifications) with reset date
- Monthly/Annual toggle showing savings
- Upgrade → Paddle checkout overlay
- Cancel + Paddle invoice history link

### 8. Trial enforcement (pg_cron)
- Daily cron → `/api/public/hooks/trial-check`
  - Expired trials → mark `subscription.status = 'trial_expired'`, lock sending
  - 3-day warning email
  - 1-day warning email

### 9. UI Upgrade nudges
- 80% usage banner: "Upgrade to Pro for 3x leads"
- Pro-only feature lock icons + tooltips on Starter
- Trial countdown badge in nav (Day X of 14)

---

## Lovable Emails Setup
- Configure `notify.sendlyio.com` as sender domain
- Auth email templates (verify, magic link, password reset)
- Transactional templates (trial expiry warnings, payment receipts, invoice failed)

---

## Order of Execution

**Session 1 — Foundation (~12 credits)**
1. Update `plans` table rows with new prices/limits
2. DB migration: extend `subscriptions`, create `usage_meters`, `trial_fingerprints`, `phone_otps`
3. `plan-limits.ts` constants
4. Twilio connector + OTP server fns
5. Email/phone verification UI flow
6. Paddle eligibility check + enable + 4 products + webhook

**Session 2 — Enforcement + UI (~12 credits)**
7. `checkLimit()` gates wired into send/AI/verify
8. `/billing` page (plan cards, usage bars, upgrade)
9. 5-step onboarding wizard
10. Trial creation + fingerprint check on signup
11. pg_cron trial expiry job + warning emails
12. Upgrade nudges + Pro lock icons
13. Lovable Emails domain setup + templates
14. End-to-end test: signup → email verify → phone verify → trial → upgrade → cancel

---

## Out of Scope (V2)
- Scale tier ($299/mo, 10 inboxes, 10K leads)
- Regional pricing / PPP discount
- Add-on packs (extra leads/sends mid-cycle)
- Launch promo codes
- White-label / agency multi-workspace
- Voice OTP fallback
