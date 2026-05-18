# Phase 6 — Deliverability & Reply Handling

V1 production launch ka final gate. 4 sub-phases me banayenge, har ek alag se test karenge.

---

## Sub-phase 6.1 — Warmup Schedule + Daily Limits Enforcement

**Goal:** Naya inbox ban hone se bachao. Conservative 2-week ramp (20→40→80).

### DB changes (`inboxes`)
- Add column: `connected_at` timestamptz (default now). Migration sare existing inboxes ke liye `created_at` se backfill kare.
- `daily_limit` ka use already partially hai. Iski jagah computed effective limit use karenge:
  - Day 1-7 (since `connected_at`): `min(20, daily_limit)`
  - Day 8-14: `min(40, daily_limit)`
  - Day 15+: `daily_limit` (user-set, default 80)
- User UI me explicit override option: `daily_limit_override` boolean — agar true to ramp skip karo, sirf `daily_limit` use karo.

### Code changes
- `src/routes/api/public/hooks/send-emails.ts` me pre-send check:
  - Effective limit calculate karo (helper function)
  - Agar `sent_today >= effective_limit` → skip email, log reason "daily_cap_reached"
- New helper: `src/lib/inboxes/warmup-limit.ts` exporting `getEffectiveDailyLimit(inbox)` 
- Cron job (existing daily-reset jo `sent_today=0` karta hai) verify karo working hai

### UI
- Inbox detail page me badge: "Warmup Day 5/14 — Today's limit: 20"
- Settings: toggle "Skip warmup ramp" (advanced users)

### Test
- Naya inbox connect karke 21 emails queue karo → 20 send hone chahiye, 1 next day pe

---

## Sub-phase 6.2 — Unsubscribe Tokens + List-Unsubscribe Header

**Goal:** Legal compliance + Gmail/Outlook one-click unsubscribe button enable.

### DB changes
- `unsubscribe_tokens` table already exist hai. Verify karo:
  - `token` unique index hai
  - Per-email + per-campaign uniqueness rakhi hai

### Code changes
- `src/lib/emails/build-message.ts` (ya jahan email body assemble hota hai):
  - Send time pe ensure token exists for `(lead.email, campaign_id)` pair
  - HTML body footer me inject:
    ```
    <hr/><p style="font-size:11px;color:#999">
    Don't want these emails? <a href="{APP_URL}/unsubscribe?token={token}">Unsubscribe</a>
    </p>
    ```
  - Plain-text variant bhi
- Both Gmail sender (`gmail-sender.ts`) aur SMTP sender me **headers add karo**:
  - `List-Unsubscribe: <{APP_URL}/unsubscribe?token={token}>, <mailto:unsubscribe@{sender_domain}?subject={token}>`
  - `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058)
- Existing `/unsubscribe` page verify karo:
  - Token validate hota hai
  - Click pe `suppressions` table me email add hota hai
  - One-click POST endpoint banao (`/api/public/unsubscribe-oneclick`) jo Gmail "Unsubscribe" button se hit ho

### UI
- Settings → Email tab me unsubscribe footer ka preview (read-only, customization Phase 7)
- Suppressions page me reason filter: "one-click vs link-click"

### Test
- Test send karo, raw headers check karo (Gmail ke "Show original")
- `/unsubscribe?token=xyz` se manual unsubscribe → suppression list me aaye

---

## Sub-phase 6.3 — Bounce Handling

**Goal:** Hard bounce → permanent suppression. Soft bounce → 3 retries phir suppress.

### DB changes
- `leads` table add columns:
  - `bounce_count` integer default 0
  - `bounce_type` text ('hard' | 'soft' | null)
  - `last_bounce_at` timestamptz
  - `last_bounce_reason` text
- `emails` table: `bounced_at` already hai. Add `bounce_type` text.

### Code changes — 2 detection paths

**Path A: SMTP send-time errors** (immediate)
- `src/lib/inboxes/smtp-sender.ts`:
  - Wrap nodemailer send in try/catch
  - SMTP error codes:
    - `5xx` (550, 551, 553, 554) = HARD bounce → mark lead, suppress, cancel pending
    - `4xx` (421, 450, 451, 452) = SOFT bounce → increment `bounce_count`, retry email (reschedule +1 day)
    - 3rd soft → treat as hard

**Path B: Inbox-arrived bounces** (delayed, from `MAILER-DAEMON`)
- Yeh Phase 6.4 ke IMAP poller me hi detect karenge (since IMAP infra wahin banegi)
- Subject line patterns: "Delivery Status Notification", "Undeliverable", "Mail Delivery Failed"
- Body parse karke original Message-ID extract, match to `emails.message_id`
- Same hard/soft logic apply

### Helper functions
- `src/lib/bounce/classify.ts`:
  ```
  classifySmtpError(code: number, message: string) → { type: 'hard'|'soft', reason: string }
  parseBounceEmail(rawBody: string) → { originalMessageId, type, reason } | null
  ```
- `src/lib/bounce/handle.ts`:
  ```
  handleBounce(leadId, emailId, type, reason) → suppress + cancel pending if hard/3rd-soft
  ```

### UI
- Leads list me `bounced` status badge (red)
- Lead detail page: bounce history (count, reason, dates)
- Campaign analytics: bounce rate %

### Test
- SMTP inbox se invalid email pe send → hard bounce → lead `bounced`, suppressed
- Soft bounce simulation: full mailbox response → retry counter chale

---

## Sub-phase 6.4 — IMAP Reply Detection (SMTP inboxes)

**Goal:** Non-Gmail inboxes ke replies + bounce notifications detect karo.

### Approach
- Cron har 2 min: `/api/public/hooks/check-imap-replies`
- Har SMTP inbox jiska `imap_host` set hai uske liye:
  1. IMAP connect (using `imapflow` npm package — Worker compatible)
  2. INBOX folder me last `imap_last_uid` ke baad ki saari emails fetch karo
  3. Har new message:
     - **Reply detection:** Headers me `In-Reply-To` ya `References` se `emails.message_id` match karo
       - Match found → `inbound_replies` me insert, lead status `replied`, pending follow-ups stop
     - **Bounce detection:** From address `MAILER-DAEMON` ya subject patterns → parse karke `handleBounce()` call
  4. `inbox.imap_last_uid` update karo

### DB changes (`inboxes`)
- Add column: `imap_last_uid` integer (default 0) — per-inbox cursor
- Add column: `imap_last_sync_at` timestamptz
- Add column: `imap_last_error` text

### Dependencies
- `bun add imapflow mailparser` — Worker me kaam karte hain (pure JS)

### Code
- New route: `src/routes/api/public/hooks/check-imap-replies.ts`
  - Per-user loop, per-inbox try/catch (1 inbox fail → baaki chalein)
  - Timeout per inbox: 20 sec
- New helper: `src/lib/imap/poller.ts` — IMAP connection + fetch logic
- Existing `check-replies.ts` (Gmail) ke saath coexist karega — alag cron

### Cron setup
- `cron.schedule('check-imap-replies', '*/2 * * * *', ...)` har 2 min
- Existing Gmail check-replies cron unchanged

### Graceful handling
- IMAP creds missing → skip silently, UI me badge "IMAP not configured — replies won't be detected"
- IMAP connection fail → log to `imap_last_error`, UI me show kare, 3 consecutive failures pe email alert (Phase 7)
- IDLE mode use **nahi** karenge (persistent connections too heavy for Worker runtime)

### UI
- Inbox detail page: "Reply detection: ✓ Active via IMAP" ya "⚠ IMAP not configured"
- Settings → Inbox edit me IMAP fields ke liye dedicated section + "Test IMAP connection" button

### Test
- SMTP inbox me real reply bhejo → 2-3 min me detect ho, lead `replied`, follow-ups stop

---

## 📋 Implementation Order

1. **6.1 Warmup limits** (smallest, foundational) — 1 migration + ~3 files
2. **6.2 Unsubscribe + List-Unsubscribe** — 0 new tables, sender code edits + footer
3. **6.3 Bounce handling (SMTP path only)** — 1 migration + bounce helpers + sender wrappers
4. **6.4 IMAP poller** (depends on 6.3 for bounce parsing) — new dependencies, new cron, new route

Har sub-phase ke baad: test → user review → next.

---

## ⚠ Edge Cases

- **Same email in multiple campaigns:** Suppression global hai (user-scoped), unsubscribe sare campaigns me effective
- **Warmup + override:** Agar user explicitly daily_limit set kare to ramp skip
- **Bounce loop:** Suppressed email pe send hi nahi hoga (already filtered in send-emails)
- **IMAP creds wrong:** Sirf wo inbox skip, baaki chalein. UI me clear error message.
- **Time zone:** `sent_today` reset already user-timezone aware hai (verify)

---

## 🚫 Out of Scope (Phase 7 ke liye)

- Open/click tracking pixels (deliverability hurt karta hai cold email me)
- Custom unsubscribe footer wording
- IMAP IDLE real-time mode
- Per-recipient deliverability score (mailbox provider analytics)
- Bounce email custom alerts to user

---

## Ready to Build?

Approve karo to **Sub-phase 6.1 (Warmup limits)** se shuru karunga. Har sub-phase complete hone par tum test karoge, then next pe jayenge.
