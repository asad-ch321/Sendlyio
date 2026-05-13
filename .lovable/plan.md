
## Email Warmup Integration Plan

Goal: Aisa system banayein jo **kisi bhi warmup API** (Mailreach, Warmup Inbox, Smartlead, etc.) ke saath kaam kare — provider lock-in na ho. Jab tum future mein decide karo, sirf ek adapter likhna padega.

---

### 1. Database changes (1 migration)

**Extend `inboxes` table** (already exists) — add warmup fields:
- `warmup_provider` text — `'mailreach' | 'warmup_inbox' | 'smartlead' | null`
- `warmup_external_id` text — provider ke side wali inbox ID
- `warmup_status` text — `'inactive' | 'warming' | 'paused' | 'graduated' | 'error'`
- `warmup_started_at` timestamptz
- `warmup_daily_target` int default 40 — max emails/day warmup ka
- `warmup_current_volume` int default 5 — aaj kitne bhej raha hai (ramps up)
- `warmup_reputation_score` int — 0-100, provider se sync hota hai
- `warmup_last_sync_at` timestamptz

**New table `warmup_stats`** — daily snapshots for graphs:
- `id`, `inbox_id`, `user_id`, `date`
- `sent`, `received`, `landed_inbox`, `landed_spam`, `saved_from_spam`
- `reputation_score`
- UNIQUE(`inbox_id`, `date`)

RLS: `auth.uid() = user_id` on both.

---

### 2. Provider adapter pattern

`src/lib/warmup/` folder:

```
warmup/
├── types.ts          # WarmupAdapter interface
├── mailreach.ts      # Mailreach implementation (stub for now)
├── warmup-inbox.ts   # Warmup Inbox implementation (stub)
├── smartlead.ts      # Smartlead implementation (stub)
└── index.ts          # getAdapter(provider) factory
```

**`WarmupAdapter` interface** (sab providers same shape):
```ts
interface WarmupAdapter {
  enrollInbox(input: { email, smtp/imap creds OR oauth tokens }): Promise<{ externalId }>
  pauseInbox(externalId): Promise<void>
  resumeInbox(externalId): Promise<void>
  removeInbox(externalId): Promise<void>
  updateSettings(externalId, { dailyTarget, rampUp }): Promise<void>
  getStats(externalId, dateRange): Promise<WarmupStats>
  getReputationScore(externalId): Promise<number>
}
```

Abhi sab methods sirf **stub** rahenge (`throw new Error('Not configured — add provider API key')`). Jab tum provider choose karoge, sirf us ek file mein real `fetch()` calls add karne padenge.

---

### 3. Server functions (`src/lib/warmup.functions.ts`)

- `enableWarmup({ inboxId, provider })` — adapter call → `enrollInbox()` → DB update
- `disableWarmup({ inboxId })` — adapter `removeInbox()` → reset DB
- `pauseWarmup({ inboxId })` / `resumeWarmup({ inboxId })`
- `updateWarmupSettings({ inboxId, dailyTarget })`
- `getWarmupOverview()` — saare inboxes ka aggregated stats (dashboard ke liye)
- `getInboxWarmupDetails({ inboxId })` — single inbox ki 30-day chart data

Sab `requireSupabaseAuth` middleware ke saath, RLS ownership check.

---

### 4. Sync cron (`src/routes/api/public/hooks/sync-warmup-stats.ts`)

Daily 6 AM UTC pe pg_cron call kare yeh route. Yeh:
1. Sab inboxes jinka `warmup_status = 'warming'` fetch karein
2. Har inbox ke liye adapter ka `getStats()` aur `getReputationScore()` call karein
3. `warmup_stats` mein upsert karein, `inboxes.warmup_reputation_score` update
4. Agar score >85 for 7 days → auto-mark `'graduated'` (optional)

Cron job (pg_cron + pg_net):
```sql
SELECT cron.schedule('sync-warmup-daily', '0 6 * * *',
  $$ SELECT net.http_post(url:='.../api/public/hooks/sync-warmup-stats',
       headers:='{"apikey":"..."}'::jsonb, body:='{}'::jsonb); $$);
```

---

### 5. UI

**`/inboxes` page** (existing placeholder ko build karein with warmup section):
- Har inbox card pe: warmup toggle, status badge, reputation score ring, "Today: 12/40 sent"
- "Configure warmup" dialog: daily target slider, ramp-up speed
- Disabled state agar `warmup_provider` configured nahi: "Warmup provider configure karein Settings → Integrations mein"

**Warmup detail page** (`/inboxes/$id/warmup`):
- 30-day line chart: sent vs received vs spam-saves (recharts)
- Reputation score timeline
- Recent activity log

**Settings → Integrations** (`/settings/integrations`):
- Provider selection card (Mailreach / Warmup Inbox / Smartlead)
- API key input (saved via `add_secret` tool when user picks)
- Connection test button

---

### 6. Roadmap item add

Roadmap mein public entry add karein:
- Title: "Email Warmup (auto deliverability)"
- Status: `in_progress` (since architecture ban raha hai)
- Description: Mention karein ke infra ready hai, provider integration final step hai

---

### What ships now vs later

**Now (this plan):**
- DB schema + RLS
- Adapter interface + stub files
- Server functions (with stub adapter calls — return mock data in dev)
- UI pages with full layout, charts, toggles (using mock data jab tak provider connect na ho)
- Cron route + scheduling
- Settings page for provider config

**Later (when you pick provider):**
- Bas us ek file (`mailreach.ts` ya `warmup-inbox.ts`) mein real API calls fill karna
- Add API key via `add_secret`
- Test enrollment flow

---

### Critical dependency warning

⚠️ Warmup ko **truly** kaam karne ke liye inboxes ka real OAuth/SMTP/IMAP connection chahiye (Inboxes page abhi placeholder hai). Yeh plan UI + infra dega lekin actual warmup tab tak nahi chalega jab tak:
1. User real Gmail/SMTP credentials add na kare (Inboxes connect feature)
2. Provider API key na ho

Ye plan dono ke liye ready foundation banata hai — jab bhi karo, plug-and-play hoga.

---

### Out of scope
- Actual provider API implementation (jab tum decide karoge)
- Custom in-house warmup network (bahut complex, 3rd party use karna better)
- Inbox OAuth/SMTP connect flow (separate plan chahiye)
