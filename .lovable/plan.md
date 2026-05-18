## Phase 6.10A — Deliverability hardening

### Discovery (existing code review)

Aapne jo 3 items chuney the, unmein se **teenon already wired hain**:

| Feature | Status | Location |
|---|---|---|
| Hard-bounce auto-suppress + lead flip | ✅ Done | `src/lib/send/bounce.server.ts` → `handleBounce()`, called from `src/routes/api/public/hooks/send-emails.ts:214` |
| Soft bounce 3-retry then hard | ✅ Done | `SOFT_BOUNCE_THRESHOLD = 3` in `bounce.server.ts` |
| Reply → follow-up auto-cancel | ✅ Done | `stopFollowupsForLead()` called from `check-replies.ts:114` |

Cron bhi chal raha hai: `send-emails-every-minute`, `check-replies-every-5-min`.

### Real gap: Gmail bounces are invisible

SMTP bounces thrown errors ke through pakdi jati hain. **Gmail-sent emails** ke bounces inbox mein `MAILER-DAEMON@googlemail.com` / Delivery Status Notification ke roop mein arrive hote hain. Current `check-replies.ts` un emails ko thread-match kar ke skip kar deta hai (line 49: `if (!sentEmail) continue;`) — to Gmail bounce *never* lead ko flip karta hai aur suppress nahi hota. `bounce.server.ts:8` comment yeh acknowledge bhi karta hai ("Gmail bounces arrive as inbound replies, handled elsewhere") par "elsewhere" exists nahi.

Aur 2 duplicate cron entries hain (`check-replies-loop` + `check-replies-every-5-min`, `send-emails-loop` + `send-emails-every-minute`) — har minute/5-min do baar chal raha hai, waste.

### What this phase delivers

1. **Gmail bounce detection** in `check-replies.ts`
   - Before thread lookup, inspect inbound message: `from_email` matches `mailer-daemon@`, `postmaster@`, ya `noreply-dmarc@`; OR subject matches `/delivery status notification|undelivered|returned|failed delivery/i`.
   - Parse failed-recipient email from message body (regex: `/(?:Final-Recipient|To|Original recipient):\s*(?:rfc822;\s*)?([^\s<>]+@[^\s<>]+)/i` + fallback to common patterns).
   - Lookup lead by that email + inbox's `user_id`. Detect hard vs soft from body keywords (`/permanent|5\.\d\.\d|550|no such user|user unknown/` → hard; else soft).
   - Call existing `handleBounce()` with `campaignId` from lead. Reuses 3-retry escalation.
   - Skip normal reply processing (don't insert into `inbound_replies`, don't mark lead replied, don't draft AI reply).

2. **Bounced leads visibility** — Leads page already shows status, but add:
   - Filter chip "Bounced" in `src/routes/_authenticated/leads.tsx` (if not present)
   - Small bounce reason tooltip on bounced rows showing `last_bounce_reason`
   - Just frontend, no schema change

3. **Cron cleanup migration**
   - Drop duplicate jobs: `check-replies-loop`, `send-emails-loop`
   - Keep: `check-replies-every-5-min`, `send-emails-every-minute`, `sync-warmup-stats-daily`

### Files

**New:**
- `src/lib/send/gmail-bounce-parser.server.ts` — pure helper: `parseBounceNotification(msg) → { failedRecipient, type: 'hard'|'soft', reason } | null`

**Edited:**
- `src/routes/api/public/hooks/check-replies.ts` — call parser first; if bounce, lookup lead + `handleBounce()`; `continue`. Otherwise existing flow.
- `src/routes/_authenticated/leads.tsx` — add "Bounced" filter + reason tooltip
- migration: drop duplicate cron jobs

**Untouched:** `bounce.server.ts` (logic correct), `send-emails.ts` (SMTP path correct), `followup-scheduler.server.ts`.

### Out of scope (V1.1)

- Webhook-based Gmail bounce signals (Pub/Sub push)
- Suppression list bulk import UI
- Bounce rate analytics chart per inbox
- Auto-pause inbox if bounce rate > 10%

### Verification

1. SMTP path bounce test: send to `nonexistent@invaliddomain.example` via SMTP inbox → after send, lead.status = 'bounced', suppressions row exists, queued follow-ups → 'failed'.
2. Gmail bounce simulation: insert a fake MAILER-DAEMON message via Gmail (or use a non-existent address through a Gmail inbox), wait for next `check-replies` cycle → same lead flip occurs, NO `inbound_replies` row, NO AI draft.
3. Soft bounce 3x: trigger 3 transient errors for same lead → 3rd time lead flips to hard/bounced.
4. Reply cancel: trigger inbound reply on a lead with step 2 queued → step 2 status becomes 'stopped'.
5. `SELECT jobname FROM cron.job` shows only 3 entries.
