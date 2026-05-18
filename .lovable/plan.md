# Phase 3.5 — Email Verification (Reoon) + Per-Lead Enrichment Toggle

V1 launch ka critical gate: bina verification ke leads pe send karna = bounce rate explosion = domain reputation tabah. Ye phase verification ko sending pipeline me hard gate banata hai.

---

## 🎯 Goals

1. Har lead ka Reoon API se email verification status track karna
2. Bulk verify (manual button) + auto-verify on CSV import (toggle)
3. Sending engine `invalid` aur `risky` leads ko **block** kare
4. Per-lead Jina AI web enrichment toggle (campaign-level default + lead-level override)
5. UI me clear status badges + filters

---

## 🗄 Database Changes

### `leads` table — add columns
- `verification_status` enum: `unverified | valid | invalid | risky | unknown | catch_all | disposable`
- `verification_score` integer (0-100, Reoon ka deliverability score)
- `verified_at` timestamptz
- `verification_provider` text (default `'reoon'`, future-proof)
- `verification_raw` jsonb (full API response for debugging)
- `enable_web_enrichment` boolean (default true, per-lead override)

### `campaigns` table — add columns
- `auto_verify_on_import` boolean (default true)
- `block_risky_sends` boolean (default true) — risky bhi block kare ya sirf invalid
- `default_enable_enrichment` boolean (default true)

### New helper
- Index on `leads(verification_status, campaign_id)` for fast send-time filter

---

## 🔌 Reoon Integration

**Secret needed:** `REOON_API_KEY`
- User Reoon dashboard se generate karega (https://emailverifier.reoon.com)
- `add_secret` tool se securely store karenge

**API endpoint:** `https://emailverifier.reoon.com/api/v1/verify/single/`
- Mode: `power` (most accurate, 1 credit/email ~$0.005)
- Response maps: `status` → our enum, `score` → verification_score

**Bulk endpoint:** `https://emailverifier.reoon.com/api/v1/create-bulk-verification-task/`
- Up to 100k emails per task, poll for results
- Use for CSV imports > 50 leads

---

## 📁 Files to Create / Edit

### New server functions
- `src/lib/verify/reoon.server.ts` — low-level Reoon API client (single + bulk)
- `src/lib/verify/verification.functions.ts` — `verifyLead`, `verifyLeadsBulk`, `pollBulkTask` server fns

### Edits
- `src/lib/leads/import.functions.ts` — after CSV insert, if `campaign.auto_verify_on_import` → enqueue bulk verify
- `src/routes/api/public/hooks/send-emails.ts` — pre-send filter:
  ```
  WHERE leads.verification_status IN ('valid', 'unknown', 'catch_all')
    AND NOT (campaign.block_risky_sends AND leads.verification_status = 'risky')
  ```
- `src/routes/api/public/hooks/poll-verification.ts` — new cron route (every 2 min) to poll pending bulk tasks
- `src/routes/_authenticated/campaigns.$id.tsx` — Leads tab:
  - Verification status badge per row (color-coded)
  - "Verify all unverified" button → triggers bulk
  - Filter dropdown by verification status
  - Settings dialog me toggle: auto-verify on import, block risky, default enrichment
  - Per-lead row me enrichment toggle switch

---

## 🔄 Flow

### CSV Import Flow
```
User uploads CSV
  → Parse + dedup + insert leads (status=unverified)
  → IF campaign.auto_verify_on_import:
      → Create Reoon bulk task with all new emails
      → Store task_id in campaign.pending_verification_task_id
  → Show toast: "Verifying 250 leads in background..."
  → Cron polls every 2min until task done
  → Update leads with results
```

### Manual Verify Flow
```
User clicks "Verify All Unverified"
  → IF count <= 10: synchronous single API calls (instant UI update)
  → IF count > 10: bulk task (background)
```

### Send-Time Gate
```
send-emails cron picks queued email
  → JOIN lead → check verification_status
  → IF invalid OR disposable: skip + mark email.status='blocked_invalid'
  → IF risky AND campaign.block_risky_sends: skip + mark 'blocked_risky'
  → IF unverified AND campaign.require_verification: skip + mark 'blocked_unverified'
  → ELSE: proceed with send
```

---

## 🎨 UI Details

**Status badges:**
- `valid` → green ✓
- `invalid` → red ✗
- `risky` → yellow ⚠
- `catch_all` → blue
- `disposable` → red (blocked)
- `unverified` → gray
- `unknown` → gray

**Leads table additions:**
- New column: Verification (badge + score on hover)
- Filter dropdown above table
- Bulk action: "Verify selected"
- Enrichment column: switch toggle (saves immediately)

**Campaign settings dialog:**
- Section: "Email Verification"
  - Toggle: Auto-verify on import
  - Toggle: Block risky emails from sending
  - Toggle: Require verification before sending (block unverified)
- Section: "Enrichment"
  - Toggle: Enable Jina web enrichment by default for new leads

---

## ⚠ Edge Cases Handled

- Reoon API down → emails stay `unverified`, send blocked if `require_verification=true`
- Bulk task timeout (>1hr) → mark as failed, allow manual retry
- Credit exhausted (Reoon 402) → toast user with link to top up
- Same email in multiple campaigns → verify once, reuse status (lookup by email globally)
- Re-verification after 90 days → optional manual trigger (emails go stale)

---

## 📋 Steps After Plan Approval

1. Request `REOON_API_KEY` secret from user
2. Run migration (new columns + indexes)
3. Create Reoon client + server functions
4. Update CSV import flow
5. Add poll-verification cron route
6. Update send-emails gate logic
7. Update Leads UI (badges, filters, bulk actions, settings dialog)
8. Update `.lovable/plan.md` with Phase 3.5 documentation
9. Manual test: import 5 leads → verify → check blocking on a fake invalid email

---

## ❓ Confirm Before I Build

1. **Reoon account ready?** API key chahiye hogi (~$5 me 1000 verifications)
2. **Default mode:** "Block risky by default" rakhun? (recommended yes for first send)
3. **Jina enrichment:** Phase 3.5 me sirf toggle store karun, ya actual Jina API call bhi abhi wire kar dun? (Phase 4 me prompt me use hoga)
