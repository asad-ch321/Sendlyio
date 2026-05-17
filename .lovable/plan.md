# AI Cold Outreach Platform — Full Build Plan

## Locked Decisions Summary

| Area | Decision |
|---|---|
| AI Provider | Lovable AI Gateway only (no extra API keys) |
| First email model | `openai/gpt-5` (swappable to Claude later via abstraction) |
| Followup model | `google/gemini-2.5-flash` |
| Verdict + classification + enrichment summarize | `google/gemini-2.5-flash-lite` |
| Email verification | Reoon API |
| Web enrichment | Jina AI Reader |
| Reply polling | Gmail API + IMAP (both) |
| Send rate | Mailbox health-based dynamic limit (default 50/day, auto-scale) |
| Approval gate | Bulk approve + per-lead exclude + AI verdict (Send/Maybe/Skip + reason) |
| Cost per lead | ~$0.016 – $0.022 |

## Model Abstraction (future Claude swap)

Single source of truth: `src/lib/ai-models.ts`

```text
MODELS = {
  firstEmail:        "openai/gpt-5",          // future: "anthropic/claude-sonnet-4.5"
  followup:          "google/gemini-2.5-flash",
  verdict:           "google/gemini-2.5-flash-lite",
  classifyReply:     "google/gemini-2.5-flash-lite",
  summarizeContext:  "google/gemini-2.5-flash-lite",
}
```

When Claude switch ho, sirf `firstEmail` value change + provider helper mein Anthropic branch add. Baki saara pipeline untouched.

---

## Build Phases (sequential, test after each)

### Phase 0 — Database schema + RLS (submitting first)
New tables (all with RLS, owner = `auth.uid()`):
- `mailboxes` — connected email accounts (Gmail OAuth + IMAP/SMTP creds), health_score, daily_limit, hourly_limit, warmup_age_days
- `mailbox_health_log` — daily snapshot for graph (bounce_rate, reply_rate, spam_rate, sent_count)
- `campaigns` — name, status (draft/verifying/enriching/generating/awaiting_approval/sending/completed/paused), settings jsonb (ICP, offer, tone, language)
- `leads` — campaign_id, email, name, company, website, linkedin, reoon_status, enrichment jsonb, ai_verdict (send/maybe/skip), verdict_reason, approved boolean, excluded boolean
- `lead_emails` — lead_id, mailbox_id, sequence_step (1/2/3), subject, body, status (queued/sent/bounced/replied/failed), sent_at, message_id, thread_id
- `replies` — lead_email_id, raw_content, classification (positive/negative/ooo/unsubscribe/other), classified_at
- `campaign_reports` — campaign_id, storage_path (PDF), stats jsonb

New private storage bucket: `campaign-reports`

Plus: `app_role` enum, `user_roles` table, `has_role()` SECURITY DEFINER function (for future admin features).

### Phase 1 — Reoon email verification integration
- Settings page: user adds `REOON_API_KEY` (secret)
- Server fn: `verifyLeadsBatch(campaign_id)` — calls Reoon, updates `leads.reoon_status`
- UI: progress bar in campaign view

### Phase 2 — Jina enrichment
- Server fn: `enrichLead(lead_id)` — fetches website + LinkedIn via Jina, summarizes with Flash Lite, stores in `leads.enrichment`
- Batch processor with concurrency limit

### Phase 3 — AI generation (first email + 2 followups) + AI verdict
- Server fn: `generateCampaignEmails(campaign_id)` — for each verified+enriched lead:
  1. Run verdict (Flash Lite) → Send/Maybe/Skip + reason
  2. If Send/Maybe → generate first email (GPT-5) + 2 followups (Flash)
  3. Store in `lead_emails` with status='queued', `leads.ai_verdict` set
- UI: real-time progress

### Phase 4 — Approval gate UI
- Campaign view → "Review & Approve" tab
- Table: lead | verdict badge (color-coded) | reason | preview email | exclude toggle | approve checkbox
- Bulk actions: Approve All, Approve Send-only, Exclude all Skip
- "Send Campaign" button → moves to Phase 5

### Phase 5 — Sending engine + followup scheduler
- Cron-triggered server route `/api/public/process-send-queue` (every 5 min)
- Respects mailbox `hourly_limit` + `daily_limit`
- Sends via SMTP (IMAP mailboxes) or Gmail API (OAuth mailboxes)
- Followup scheduler: F1 after 3 days no-reply, F2 after 5 more days
- Updates `lead_emails.status`, logs to `mailbox_health_log`

### Phase 6 — Reply polling + classification
- Cron `/api/public/poll-replies` (every 10 min)
- Gmail API: pull new messages in thread
- IMAP: IDLE/poll inbox
- Match by `In-Reply-To` / `Message-ID` to `lead_emails`
- Classify with Flash Lite → store in `replies`
- Auto-pause followups for replied/unsubscribed leads

### Phase 7 — Notifications
- In-app notification center (bell icon)
- Triggers: positive reply, bounce spike, health drop, campaign completed
- Optional email digest (daily summary)

### Phase 8 — Mailbox health + dynamic limits
- Daily cron computes health_score per mailbox (formula: bounce_rate, spam_rate, reply_rate, warmup_age)
- Auto-adjust `daily_limit` (fresh mailbox: 20/day → grows to 200+/day over weeks)
- Dashboard widget: health score gauge, sent/limit progress, trend graph

### Phase 9 — PDF report
- Server fn: `generateCampaignReport(campaign_id)` → builds PDF (stats, top replies, health, charts) → upload to `campaign-reports` bucket → store path in `campaign_reports`
- Download button in campaign view

---

## Tech Stack Notes (technical section)

- All server logic: TanStack `createServerFn` + cron via `/api/public/*` routes
- AI calls: AI SDK + Lovable AI Gateway provider helper (`src/lib/ai-gateway.ts`)
- All AI tasks centralized in `src/lib/ai-tasks.ts` with model abstraction
- Secrets needed (added as we reach each phase):
  - `LOVABLE_API_KEY` (auto-provisioned)
  - `REOON_API_KEY` (Phase 1)
  - `JINA_API_KEY` (Phase 2, optional — free tier first)
  - Google OAuth client_id/secret (Phase 5, for Gmail)
- RLS everywhere, user-scoped data
- Validation triggers (not CHECK constraints) for time-based rules

## After Plan Approval
Immediately submit Phase 0 migration for your approval. Once you approve the migration, Phase 0 is done and I start Phase 1.
