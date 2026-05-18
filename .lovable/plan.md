# Phase 4.5 — Pre-Send Essentials

Phase 5 (scheduler + send loop) se pehle do critical pieces add karne hain: **inbox readiness** (kaunsi inbox use hogi, capacity kya hai) aur **compliance infrastructure** (unsubscribe + open tracking).

---

## 1. Inbox Readiness Panel

**File:** `src/components/campaigns/InboxReadinessPanel.tsx` (new)
**Mount:** `src/routes/_authenticated/campaigns.$id.tsx` (above ApprovalGatePanel)

UI:
- List of connected inboxes (from `inboxes` table) with checkboxes
- Selected inboxes saved to `campaigns.inbox_ids` (already exists)
- Per-inbox row shows: email, status badge (active/pending/error), `sent_today / daily_limit`, health_score, warmup status
- Capacity summary at top: "Selected: 2 inboxes · ~80 emails/day capacity · ~120 approved emails ready"
- Warning banners:
  - No inbox selected → red "Cannot send without an inbox"
  - All selected inboxes at limit → amber "Daily limit reached, sends will resume tomorrow"
  - Pending/error inboxes selected → amber "Some inboxes not ready"

**Server functions:** `src/lib/inboxReadiness.functions.ts` (new)
- `listInboxesForCampaign({ campaignId })` → inboxes + currently selected ids
- `updateCampaignInboxes({ campaignId, inboxIds })` → updates `campaigns.inbox_ids`

---

## 2. Unsubscribe Infrastructure

**Server function:** add to `src/lib/generate.functions.ts` (or new `compliance.functions.ts`)
- During email generation, ensure each lead has a row in `unsubscribe_tokens` (table exists). Generate random token if missing.

**Email body templating:** update `generateEmailsForLead` in `src/lib/generate.functions.ts`
- Append unsubscribe footer to every generated body:
  `\n\n---\nIf you'd prefer not to receive these emails, unsubscribe: {UNSUBSCRIBE_URL}`
- `{UNSUBSCRIBE_URL}` = `https://<app-domain>/api/public/unsubscribe?t=<token>`

**Public route:** `src/routes/api/public/unsubscribe.ts` (new)
- GET handler: looks up token → inserts into `suppressions` table → renders simple HTML confirmation page
- Idempotent (re-clicking shows same confirmation)
- No auth needed (token IS the auth)

**Suppression check:** update `regenerateLeadEmails` and generation logic
- Before generating/sending, skip leads whose email is in `suppressions` for this user
- Show as "Suppressed" badge in ApprovalGatePanel

---

## 3. Open Tracking

**During generation:** in `generateEmailsForLead`
- Generate random `tracking_token` per email row (column already exists in `emails`)
- Append 1x1 pixel `<img>` to body (HTML emails) OR to a separate `body_html` — for now append to body since current schema only has `body`. We'll inject:
  `<img src="https://<app-domain>/api/public/track/open?t=<token>" width="1" height="1" alt="" />`

**Public route:** `src/routes/api/public/track/open.ts` (new)
- GET handler: looks up email by `tracking_token` → updates `emails.opened_at` (if null) and increments `open_count` → returns 1x1 transparent GIF
- Also inserts row into `email_events` (table exists) with `event_type='open'`

**Decision:** since emails are currently plain text in `body`, the tracking pixel will appear as raw HTML in plain-text clients. Two options:
- **A**: Add `body_html` column now (mini migration), generate both versions, pixel only in HTML
- **B**: Defer HTML support; only inject pixel when we have HTML rendering (Phase 5+). For 4.5, just create the route + token, wire pixel injection later.

**Recommendation: B** — create infrastructure (route + token generation), but don't append raw `<img>` tag to plain-text body yet. This avoids ugly emails.

---

## 4. ApprovalGatePanel additions

- Show "Suppressed" badge for leads in `suppressions`
- Disable Approve button for suppressed leads
- Small unsubscribe-link preview note: "Unsubscribe footer auto-appended on send"

---

## Out of Scope (Phase 5)

- Scheduler / cron / `scheduled_at` population
- Inbox rotation logic during send
- Actual SMTP send loop
- Bounce/reply handling
- HTML email rendering (`body_html` column)

---

## Technical Notes

- No DB migration needed (`campaigns.inbox_ids`, `unsubscribe_tokens`, `suppressions`, `tracking_token`, `open_count` all exist)
- Public routes go under `/api/public/*` (auth bypass), no signature needed for unsubscribe/open since token IS the secret
- App domain for URLs: read from request origin OR `process.env.APP_URL` — use request origin to keep it simple
- `suppressions` is per-user-scoped (`user_id` column), so token lookup must set user_id from token row

---

## Files Summary

**New:**
- `src/components/campaigns/InboxReadinessPanel.tsx`
- `src/lib/inboxReadiness.functions.ts`
- `src/lib/compliance.functions.ts` (token generation helper)
- `src/routes/api/public/unsubscribe.ts`
- `src/routes/api/public/track/open.ts`

**Edited:**
- `src/routes/_authenticated/campaigns.$id.tsx` (mount InboxReadinessPanel)
- `src/lib/generate.functions.ts` (append unsubscribe footer, generate tokens)
- `src/components/campaigns/ApprovalGatePanel.tsx` (suppressed badge)
