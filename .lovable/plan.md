# Sendlyio — V1 Build Plan

**Design:** Prism Glass Premium (light bg, indigo `#6366f1` accent, glass cards, ambient gradients, Inter + JetBrains Mono).

Phased so we ship working slices, not a half-built monolith.

---

## Phase 1 — Foundation + App Shell + AI

**Goal:** Logged-in user can create campaigns, generate AI emails, manage leads — sending is mocked.

### 1.1 Setup
- Enable Lovable Cloud (Supabase + AI Gateway)
- Apply Prism Glass design tokens to `src/styles.css` (indigo accent, glass surfaces, gradient blobs, animations)
- Install fonts (Inter, JetBrains Mono)

### 1.2 Auth & Onboarding
- Email/password + Google OAuth (Lovable Cloud built-in)
- `/login`, `/signup`, `/onboarding` routes
- Onboarding: sender name, timezone, company website (for AI context)
- `_authenticated` layout guard

### 1.3 Database Schema
Tables (all with RLS — user owns own rows):
- `profiles` — sender_name, timezone, company_website
- `user_roles` + `app_role` enum + `has_role()` security definer
- `inboxes` — provider, email, oauth tokens (encrypted), daily_limit, health_score, warmup_status
- `leads` — campaign_id, email, first_name, company, custom fields (jsonb), status
- `campaigns` — name, status (draft/active/paused), schedule, sending_inbox_ids[]
- `sequences` — campaign_id, step_order, subject, body, delay_days, condition
- `emails` — campaign_id, lead_id, sequence_step, status (queued/sent/opened/replied/bounced), sent_at
- `analytics_events` — email_id, type, timestamp
- `plans` — plan tier limits (free/starter/pro/scale)
- `subscriptions` — user, plan, paddle_subscription_id, status

### 1.4 App Shell (Prism Glass)
- Sidebar: Dashboard, Campaigns, Leads, Inboxes, Analytics, Settings, Billing
- Topbar with status pill + ambient gradient background
- Dark mode toggle
- Mobile responsive (sidebar → sheet)

### 1.5 Pages (functional, mock-data fallback for sending)
- **Dashboard** — KPI glass cards, active campaigns, inbox health
- **Campaigns** — list + create wizard (lead source → sequence builder → schedule → review)
- **Leads** — table, CSV upload, manual add, filtering
- **Inboxes** — list, add inbox flow (Gmail OAuth in Phase 2)
- **Settings** — profile, sender name, timezone
- **Billing** — plan tiers (UI only in Phase 1)

### 1.6 AI Email Generation
- Server function `generateEmail()` using Lovable AI Gateway (Gemini Flash for cost)
- Inputs: lead data, company info, tone, goal
- Output: subject + body + spam score estimate
- Sequence builder integrates AI "generate" button per step

---

## Phase 2 — Real Gmail Sending

### 2.1 Gmail OAuth (per end-user)
- Custom Google OAuth app (user provides Client ID/Secret as secrets)
- Scopes: `gmail.send`, `gmail.readonly`, `gmail.modify`
- Server route `/api/public/gmail/callback` for OAuth callback
- Store encrypted refresh tokens per inbox

### 2.2 Sending Engine
- Server function: enqueue campaign emails on schedule
- Pg cron job → calls `/api/public/cron/send-queue` every minute
- Respects per-inbox daily limits, sending hours (timezone), random delays
- Calls Gmail API via stored refresh token

### 2.3 Tracking
- Open tracking pixel route `/api/public/track/open/:emailId`
- Click tracking redirect `/api/public/track/click/:emailId`
- Reply detection: poll Gmail inbox via cron, match `In-Reply-To` headers
- Bounce detection from Gmail bounce notifications

### 2.4 Inbox Health
- Background job recalculates health score (bounce %, spam %, reply rate)
- Warmup mode (low daily volume ramping up)

### 2.5 Unsubscribe
- `/unsubscribe/:token` public page
- Auto-append unsubscribe link to outgoing emails
- Suppression list per user

---

## Phase 3 — Paddle Billing

- Enable Paddle via built-in integration (you provide business info)
- 3 plans (Starter / Pro / Scale) + monthly/annual
- Webhook `/api/public/webhooks/paddle` (HMAC-verified) → updates `subscriptions` table
- Quota enforcement: check plan limits before send, AI gen, inbox add
- Billing page: current plan, usage bars, upgrade/cancel

---

## Technical Notes (for the engineer)

- **Stack:** TanStack Start + React 19 + Tailwind v4 + Supabase
- **AI:** Lovable AI Gateway, default `google/gemini-2.5-flash` (cheap), upgradable to Claude for premium tier
- **Server access:** all DB writes via `createServerFn` with `requireSupabaseAuth` middleware; admin client only for cron/webhooks
- **Queueing:** Postgres-based queue (no external Redis needed) — `emails` table acts as queue with status index
- **Cron:** pg_cron + stable URL `project--{id}.lovable.app/api/public/cron/...`
- **Secrets needed (Phase 2+):** `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `PADDLE_WEBHOOK_SECRET`

---

## What I'll build first if you approve

**Phase 1 only** (Foundation + Shell + AI mock-send) — biggest single deliverable, gives you a working app to click around. Gmail real sending + Paddle as separate phases after you confirm Phase 1 looks right.

Approve karo toh Phase 1 start kar deta hoon.
