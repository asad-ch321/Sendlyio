## V1 Close — 4 Remaining Items

### 1. Warmup loop (sabse bara)

**Goal:** Actual warmup send/receive automation jo inbox reputation build kare.

- Naya hook: `src/routes/api/public/hooks/warmup-tick.ts` (every 30 min cron)
- Naya engine: `src/lib/send/warmup-engine.server.ts`
  - Sab `inboxes` jahan `warmup_enabled=true AND warmup_status='active'` fetch karo
  - Daily target ramp: `warmup_current_volume` se aaj ka quota nikalo, already-sent minus karo
  - **Peer pool**: same user ke doosre warmup-enabled inboxes ko peers ke taur pe use karo (initial — bahar ka shared pool V2 mein)
  - Har peer pair ke liye: realistic short subject + body (5-10 templates), Gmail/SMTP sender se bhejo
  - Marker header `X-Warmup-Token: <uuid>` add karo taake reader pehchaan le
- Reader extension: `gmail-reader` aur `imap-reader` mein warmup-token wale messages detect karo:
  - Inbox mein mila → `landed_inbox++`, label "warmup" laga ke read mark karo
  - Spam mein mila → move to inbox + `saved_from_spam++`, `landed_spam++` increment
  - Auto-reply 30-60% messages pe (random short reply) → next tick mein
- `warmup_stats` daily upsert (sent, received, landed_inbox, landed_spam, saved_from_spam)
- `inboxes.warmup_reputation_score` = rolling 7-day inbox-rate * 100, `warmup_last_sync_at` update
- pg_cron: every 30 min → warmup-tick

### 2. Campaign PDF reports

- Naya: `src/lib/reports/pdf-generator.server.ts` — pure-JS PDF (pdf-lib, Worker-safe, no native binaries)
- Naya server fn: `generateCampaignReport({campaignId})` in `src/lib/reports.functions.ts`
  - Stats aggregate karo (sent, delivered, opened, clicked, replied, bounced, unsub) `emails` + `email_events` se
  - Top 5 replies snippets
  - Deliverability summary
  - PDF generate → `supabaseAdmin.storage.from('campaign-reports').upload(...)`
  - `campaign_reports` mein row insert
- UI: `campaigns.$id.tsx` mein "Generate report" button + list of past reports with signed-URL download

### 3. Mailbox health auto-pause

- Naya hook: `src/routes/api/public/hooks/mailbox-health.ts` (daily cron, 03:00 UTC)
- Logic:
  - Har inbox ke liye last-24h `emails` + `email_events` count karo (sent, delivered, bounced, replied, complaints)
  - `mailbox_health_log` mein daily row upsert (bounce_rate, reply_rate, spam_rate, health_score)
  - Thresholds: bounce_rate > 8% OR spam_rate > 0.3% (rolling 3 days) → `inboxes.status='paused'`, `last_error='Auto-paused: high bounce/spam'`
  - Recovery: 7 days clean → manual unpause sirf (UI ke through)
- `inboxes.tsx` UI mein paused badge + reason tooltip
- pg_cron: daily

### 4. Analytics CSV export + bulk suppression import

**Analytics CSV:**
- `analytics.tsx` mein "Export CSV" button — same date range/filters jo current view use kar raha hai
- Client-side CSV build (papaparse already nahi, manual escape OK) → `download` as `analytics-<range>.csv`
- Columns: date, campaign, sent, delivered, opened, clicked, replied, bounced, unsubscribed

**Bulk suppression import:**
- `suppressions.tsx` mein "Import CSV" button → file picker
- Parse client-side: 1 email per line OR `email,reason` columns
- New server fn `bulkAddSuppressions({items: [{email, reason}]})` → batch upsert (max 5000 per call)
- Progress toast + summary (added/skipped/invalid count)

### Technical Notes

- pg_cron jobs ko `cron.schedule` ke through `apikey` header ke saath setup (Supabase insert tool se, migration nahi)
- PDF generation: `pdf-lib` package (Worker-compatible, no sharp/canvas needed)
- Warmup engine email send: existing `gmail-sender.server.ts` / `smtp-sender.server.ts` reuse karo
- Warmup reader: existing `gmail-reader` / `imap-reader` mein hook add karo — `check-replies` hook already invoke karta hai, wahi warmup-marker processing bhi karega (alag cron nahi chahiye reader ke liye)

### File changes (approx)

```
NEW  src/lib/send/warmup-engine.server.ts
NEW  src/lib/send/warmup-templates.server.ts
NEW  src/routes/api/public/hooks/warmup-tick.ts
NEW  src/routes/api/public/hooks/mailbox-health.ts
NEW  src/lib/reports/pdf-generator.server.ts
NEW  src/lib/reports.functions.ts
EDIT src/lib/send/gmail-reader.server.ts        (warmup marker detect + auto-rescue)
EDIT src/lib/send/imap-reader.server.ts         (same)
EDIT src/lib/suppressions.functions.ts          (bulkAddSuppressions)
EDIT src/routes/_authenticated/campaigns.$id.tsx (report UI)
EDIT src/routes/_authenticated/analytics.tsx     (CSV export button)
EDIT src/routes/_authenticated/suppressions.tsx  (bulk import)
EDIT src/routes/_authenticated/inboxes.tsx       (paused state)
SQL  pg_cron warmup-tick (30 min) + mailbox-health (daily)
DEP  bun add pdf-lib
```

### Sequence

1. Mailbox auto-pause + bulk suppression + analytics CSV (chote, ~1 batch)
2. Campaign PDF reports
3. Warmup loop (sabse bara, end pe)

Approve karein toh start karta hun item 1 se.