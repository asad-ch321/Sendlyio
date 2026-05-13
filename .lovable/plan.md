## Phase 2 — Multi-Provider Inbox Sending (Gmail + Outlook + Custom SMTP/IMAP)

User koi bhi inbox connect kar sake: Gmail, Outlook/Microsoft 365, ya apni custom domain ka SMTP/IMAP (e.g. Zoho, Namecheap, cPanel, GoDaddy etc.).

## Architecture

```text
"Connect inbox" → 3 options:
   ├─ Gmail        → Google OAuth     → refresh_token
   ├─ Outlook      → Microsoft OAuth  → refresh_token
   └─ Custom SMTP  → form (host/port/user/pass + IMAP for replies)
                     ↓
              All saved (encrypted) in `inboxes` table
                     ↓
Campaign launch → leads queued
                     ↓
pg_cron (every 1 min) → /api/public/cron/send-emails
   For each pending lead+step:
      pick inbox → check daily_limit, schedule window
      render template + tracking pixel + link rewrite
      send via correct provider adapter:
         - Gmail   → Gmail API (users.messages.send)
         - Outlook → Microsoft Graph (/me/sendMail)
         - SMTP    → nodemailer over SMTP
      log message_id + thread_id → emails table
                     ↓
Reply / bounce polling (every 5 min):
   - Gmail   → history API
   - Outlook → Graph delta query on inbox
   - IMAP    → IDLE / poll inbox folder
                     ↓
Tracking opens/clicks → /api/public/track/*
```

## Provider abstraction

Single interface `EmailProvider` with 3 implementations. Campaign sender doesn't care which one — it just calls `provider.send(message)`, `provider.fetchReplies(since)`.

```ts
interface EmailProvider {
  send(msg): Promise<{ messageId, threadId }>
  fetchNewReplies(since): Promise<Reply[]>
  fetchBounces(since): Promise<Bounce[]>
}
```

## Tasks

### 1. Credentials needed from user
- **`GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`** — Google Cloud Console (Gmail API + OAuth consent screen). I'll guide step-by-step.
- **`MICROSOFT_CLIENT_ID` + `MICROSOFT_CLIENT_SECRET`** — Microsoft Entra (Azure) app registration. I'll guide step-by-step.
- **`OAUTH_ENCRYPTION_KEY`** — random 32-byte key (I'll generate it for you) to encrypt all stored tokens & SMTP passwords at rest.

SMTP/IMAP needs no API setup — user just enters host/port/user/password in the form.

### 2. Database changes (migration)
Existing `inboxes` table needs more columns:
- `provider` enum: `gmail | outlook | smtp`
- `oauth_refresh_token_encrypted`, `oauth_access_token_encrypted`, `oauth_expires_at`
- `smtp_host`, `smtp_port`, `smtp_user`, `smtp_password_encrypted`, `smtp_secure`
- `imap_host`, `imap_port`, `imap_user`, `imap_password_encrypted`, `imap_secure`
- `sent_today`, `last_reset_date`, `last_sync_at`

Existing `emails` table extend:
- `tracking_token` (unique, for pixel/link), `open_count`, `click_count`

New table `email_events`:
- `email_id`, `event_type` (open/click/reply/bounce), `created_at`, `ip`, `user_agent`, `metadata`

pg_cron jobs (3):
- `send-emails` every 1 min
- `poll-replies` every 5 min
- `reset-daily-counters` daily 00:00 UTC

### 3. Server routes (`src/routes/api/public/`)
- `oauth/google/start` + `oauth/google/callback`
- `oauth/microsoft/start` + `oauth/microsoft/callback`
- `cron/send-emails` (HMAC header check)
- `cron/poll-replies`
- `cron/reset-counters`
- `track/open/[token]` → 1×1 gif + log open
- `track/click/[token]` → log click + 302 redirect

### 4. Server functions (`createServerFn`)
- `connectGmail` / `connectOutlook` → return OAuth URL
- `connectSmtp` → validate creds (test SMTP login + IMAP login), save encrypted
- `disconnectInbox`
- `testInbox` → manually trigger SMTP/IMAP login test
- `assignLeadsToCampaign` (bulk)
- `launchCampaign` (gating: ≥1 inbox, ≥1 step, ≥1 lead)

### 5. Provider adapters (`src/lib/email-providers/`)
- `gmail.server.ts` — refresh token, send via Gmail API, history poll
- `outlook.server.ts` — refresh token, send via Graph `/me/sendMail`, delta poll
- `smtp.server.ts` — nodemailer for send, `imapflow` for replies
- `index.ts` — `getProvider(inbox)` factory returning unified `EmailProvider`

### 6. Frontend updates
- **Inboxes page**: 3 big cards on "Connect new inbox" → Gmail / Outlook / Custom SMTP
  - SMTP form: host, port, SSL toggle, user, password + IMAP section + "Test connection" button
  - Inbox list: provider icon, email, daily limit (editable), sent today / limit, health, status, disconnect
- **Campaign detail**: "Assign leads" dialog (multi-select pending leads), Launch button gating + helpful tooltip when disabled, inbox selector (which inboxes this campaign uses — multi-select rotation)
- **Lead row**: status badges (sent/opened/replied/bounced), expand → send history
- **Analytics**: switch from mock to real queries on `emails` + `email_events`

### 7. Tracking
- Generate random 32-char `tracking_token` per email
- Inject `<img src=".../track/open/{token}" width="1" height="1">` before `</body>`
- Rewrite `<a href="X">` → `.../track/click/{token}?u=base64(X)`
- Dedupe opens within 1 hour to avoid Gmail-proxy false positives

## Out of scope (Phase 3)

- Inbox warmup automation
- A/B variant testing
- Paddle billing + plan-limit enforcement
- Custom tracking domain (uses default `*.lovable.app` — no DNS setup needed for users)
- Microsoft 365 shared mailbox / delegated send

## Verification checklist

- Connect 1 Gmail + 1 Outlook + 1 SMTP inbox → all show green health
- Create campaign with 2 steps, 3 leads, assign 2 inboxes → launch
- Within 1 min: emails sent (round-robin between assigned inboxes), DB rows = `sent`
- Open email → opened_at set within 30s, analytics counter goes up
- Click link → redirects + clicked_at logged
- Reply from any provider → within 5 min lead = `replied`, sequence pauses
- Bounce → marked correctly per provider

## Order of implementation

1. Migration (schema + cron job placeholders)
2. Provider adapters + crypto helper
3. OAuth routes (Gmail + Outlook)
4. SMTP/IMAP connect form + validation
5. Inboxes page redesign
6. Cron send-emails route
7. Tracking routes
8. Reply polling + bounce handling
9. Analytics live data
10. Campaign launch gating + lead assignment UI

## Required from user before I start

1. **Confirm**: Gmail + Outlook + SMTP/IMAP — sahi hai? (no other providers like Yahoo/SendGrid API for now)
2. **Google OAuth credentials** — main step-by-step setup guide bhejunga
3. **Microsoft OAuth credentials** — main step-by-step setup guide bhejunga
4. **Encryption key** — main random generate karke add kar dunga, aap kuch nahi karenge

Approve karen to start karta hun. Pehla step migration + crypto helper hoga, phir credentials ke liye guides bhejunga parallelly.
