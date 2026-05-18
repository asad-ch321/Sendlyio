## Phase 5 — Send Loop

User choices:
- Transport: **Gmail API + SMTP** (jo inbox jis tarah connected hai)
- Scheduling: **Smart** (even pace + inbox health adjust)
- Cron: **Har 3 minute**
- Retries: **3 attempts**

---

### 1. Scheduler (campaign launch ke waqt)

Server function: `scheduleCampaignEmails(campaignId)`

- Campaign ke approved leads + sequences (step 0) loop karo
- Har lead ke liye `emails` row insert karo with:
  - `scheduled_at` = campaign timezone ke andar next available slot
  - `inbox_id` = round-robin from `campaign.inbox_ids`
  - `status = 'queued'`
- **Smart pacing formula**:
  - Window minutes = (end_hour − start_hour) × 60
  - Effective limit per inbox = `daily_limit × (health_score / 100)`
  - Gap = window / effective_limit
  - Random jitter ±20% taake natural lage
- Schedule_days respect karo (Mon–Fri default)
- Campaign status `draft → active`

### 2. Cron worker (har 3 min)

Server route: `src/routes/api/public/hooks/send-emails.ts`

- Auth: `apikey` header (Supabase anon key)
- Pick due emails: `status='queued' AND scheduled_at <= now() AND campaign.status='active'`
- Batch size: 20 per run
- Har email ke liye:
  - Inbox load karo, check `sent_today < daily_limit` (CURRENT_DATE reset)
  - Token expired? → refresh (Gmail) ya skip (SMTP)
  - Send karo (Gmail API ya SMTP ke through)
  - Success: `status='sent'`, `sent_at=now()`, `message_id`, `thread_id` save; `increment_inbox_send_count()` call
  - Fail: `attempts++`, `error_message` save
    - `attempts < 3` → `status='queued'`, `scheduled_at = now() + 10 min` (backoff)
    - `attempts >= 3` → `status='failed'`

### 3. Send transports

**Gmail API path** (`inbox.provider='gmail'` + OAuth token):
- Refresh access token agar expired
- RFC 2822 message build karo (with tracking pixel + unsubscribe link)
- POST `/gmail/v1/users/me/messages/send`

**SMTP path** (`inbox.provider='smtp'` + SMTP creds):
- nodemailer transporter banao (decrypt creds)
- `transporter.sendMail({...})`

Dono se `message_id` + `thread_id` capture karo.

### 4. pg_cron setup

```sql
SELECT cron.schedule(
  'send-emails-loop',
  '*/3 * * * *',
  $$
  SELECT net.http_post(
    url:='https://project--70ee80aa-bed9-4248-bdfd-7e3c86b23189.lovable.app/api/public/hooks/send-emails',
    headers:='{"Content-Type":"application/json","apikey":"<ANON_KEY>"}'::jsonb,
    body:='{}'::jsonb
  );
  $$
);
```

### 5. UI changes

**Campaign detail page** (`src/routes/_authenticated/campaigns.$campaignId.tsx`):
- "Launch Campaign" button (when status='draft' & approved leads exist)
  - Confirms → calls `scheduleCampaignEmails` → activates
- "Pause" / "Resume" buttons (active ↔ paused)
- Live counters: Queued / Sent / Failed (poll every 10s)
- Next send time preview

### 6. Files

**New:**
- `src/lib/send/scheduler.functions.ts` — `scheduleCampaignEmails`, `pauseCampaign`, `resumeCampaign`
- `src/lib/send/gmail-sender.server.ts` — Gmail API send + token refresh
- `src/lib/send/smtp-sender.server.ts` — nodemailer wrapper
- `src/lib/send/message-builder.server.ts` — RFC 2822 builder, tracking pixel, unsub link
- `src/routes/api/public/hooks/send-emails.ts` — cron worker

**Edited:**
- `src/routes/_authenticated/campaigns.$campaignId.tsx` — Launch/Pause UI + counters

**Deps:** `bun add nodemailer @types/nodemailer`

### Technical notes
- nodemailer is Worker-compatible (used in pure JS mode, no native deps)
- Token refresh uses `GOOGLE_OAUTH_CLIENT_ID/SECRET` (already in secrets)
- Encryption helper for SMTP/OAuth tokens already exists from Phase 2 (inbox connect)
- All DB writes use `supabaseAdmin` in the cron route (bypasses RLS); user-triggered actions use `requireSupabaseAuth`
