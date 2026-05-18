# Phase 5.5 — Follow-up Sequences & Reply Detection

## Goal
Step 0 ke baad automatically follow-up steps (1, 2, 3...) schedule hon, aur agar lead reply kare to baqi follow-ups cancel ho jayein.

---

## 1. Follow-up Scheduling

**Trigger**: Jab koi email `sent` ho jaye (send-emails hook ke andar), check karo agar us sequence ka next step exist karta hai.

**Logic**:
- `sequences` table se same campaign ka `step_order = current + 1` fetch karo
- Agar mila to naya `emails` row insert karo:
  - `lead_id`, `campaign_id`, `inbox_id` (same inbox — thread continuity)
  - `sequence_id` = next step
  - `subject` = next step ka subject (ya `Re: <original>` agar blank)
  - `body` = next step ka body (AI-generated already from Phase 4, ya template)
  - `scheduled_at` = `now() + delay_days` (sequence row se), campaign window me snap kiya hua
  - `status = 'queued'` (ya `'approved'` agar approval gate skip karna ho — config se)
  - `thread_id` + `message_id` parent se inherit (taake reply same thread me jaye)
  - `attempts = 0`

**File**: `src/lib/send/followup-scheduler.server.ts` — helper `scheduleNextStep(parentEmail)`.

Send hook me success branch me call:
```ts
await scheduleNextStep(supabaseAdmin, email, result);
```

---

## 2. Reply Detection (Gmail)

**New cron hook**: `src/routes/api/public/hooks/check-replies.ts` (har 5 min)

**Per Gmail inbox**:
- Token refresh
- `GET /gmail/v1/users/me/history?startHistoryId=<inbox.last_history_id>` (incremental)
- Naye `messagesAdded` ke threads collect karo
- Har thread ke liye check: kya hum ne is thread me bheja tha? (`emails.thread_id = X`)
- Agar haan aur incoming message ka `From` != inbox.email:
  - `inbound_replies` row insert (existing table) with `lead_id`, `campaign_id`, `thread_id`, snippet, received_at
  - **Stop follow-ups**: us lead ke baqi `status='queued'` emails ko `status='stopped'` mark karo (same campaign)
  - Lead status `replied` set karo
- `inboxes.last_history_id` update karo

**SMTP inboxes**: skip (no IMAP in Phase 5.5 — user ko bata dena, IMAP Phase 6 ke liye)

---

## 3. DB Changes (migration)

- `inboxes` me column: `last_history_id text` (Gmail watermark)
- `emails.status` enum me `'stopped'` add (agar already nahi)
- `inbound_replies` table verify — agar nahi to create:
  ```sql
  CREATE TABLE inbound_replies (
    id uuid PK default gen_random_uuid(),
    user_id uuid, campaign_id uuid, lead_id uuid, inbox_id uuid,
    thread_id text, from_email text, snippet text,
    received_at timestamptz default now(),
    created_at timestamptz default now()
  );
  -- RLS: user_id = auth.uid()
  ```

---

## 4. pg_cron

```sql
SELECT cron.schedule(
  'check-replies-loop',
  '*/5 * * * *',
  $$ SELECT net.http_post(
    url:='https://project--70ee80aa-bed9-4248-bdfd-7e3c86b23189.lovable.app/api/public/hooks/check-replies',
    headers:='{"Content-Type":"application/json","apikey":"<ANON>"}'::jsonb,
    body:='{}'::jsonb
  ); $$
);
```

---

## 5. UI Changes

**Campaign detail** (`campaigns.$id.tsx`):
- Stat tile add: **Replied** count
- **Stopped** count (optional)

**Replies page** (`_authenticated/replies.tsx`):
- Pehle se exists — verify ke `inbound_replies` se data dikha raha hai
- Per-reply: lead name, snippet, "View thread" (Gmail link), campaign

---

## Files

**New**:
- `src/lib/send/followup-scheduler.server.ts`
- `src/routes/api/public/hooks/check-replies.ts`
- `src/lib/send/gmail-reader.server.ts` — history API + thread fetch

**Edited**:
- `src/routes/api/public/hooks/send-emails.ts` — call `scheduleNextStep` on success
- `src/routes/_authenticated/campaigns.$id.tsx` — Replied tile
- DB migration for `last_history_id` + `stopped` status + `inbound_replies` (if missing)

---

## Open question
Follow-ups ko approval gate se guzarna hai ya direct queue me dalna hai? Default: **direct queue** (faster), kyunki step 0 already approve ho chuka hai. Agar approve chahiye to status `approved` set karo aur user manually launch kare.

Bolo "haan" to start kerdun.
