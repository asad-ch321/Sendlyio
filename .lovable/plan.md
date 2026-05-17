# Phase 3.5 — AI Email Generation (per-lead, enrichment-aware)

Goal: For every **approved** lead in a campaign, generate 3 personalized emails (initial + 2 follow-ups) using the lead's enrichment data + ICP + sender's company context, and save them as `draft` rows in the `emails` table. This feeds Phase 4 (Approval Gate).

## What gets built

### 1. `src/lib/generate.functions.ts` (new)
Three server functions, all using `requireSupabaseAuth` + Lovable AI Gateway (`google/gemini-2.5-flash`):

- **`generateCampaignEmails()`** — POST
  - Loads campaign + ICP (from `campaigns.agent_brief`) + sender profile (`profiles.sender_name`, `company_website`, `company_description`)
  - Picks all leads where `approved = true` AND no existing `draft`/`queued` emails for that lead in this campaign
  - For each lead (concurrency 3), calls `generateEmailsForLead()`:
    - Builds prompt with: ICP, sender context, lead name/title/company, enrichment markdown (truncated to ~2000 chars)
    - Asks Gemini for structured JSON: `{ first: {subject, body}, followup1: {subject, body}, followup2: {subject, body} }`
    - Inserts 3 rows into `emails` (status=`draft`, sequence_id=null, scheduled_at=null, lead_id, campaign_id, user_id)
  - Handles 429/402 with clear error messages
  - Returns `{ generated: N, skipped: N, failed: N }`

- **`getGenerationProgress()`** — POST
  - Returns `{ approved_leads, leads_with_drafts, leads_pending, total_drafts }`

- **`regenerateLeadEmails()`** — POST
  - Deletes existing draft emails for one lead, regenerates fresh

### 2. `src/components/campaigns/GenerateEmailsPanel.tsx` (new)
- Shows count of approved leads + how many already have drafts
- "Generate Emails for All Approved Leads" button → triggers `generateCampaignEmails`, polls progress
- Progress bar + stats (generated / skipped / failed)
- "All approved leads have drafts" state when complete
- Lovable AI key setup flow (same pattern as `VerdictPanel`)

### 3. `src/routes/_authenticated/campaigns.$id.tsx` (edit)
- Import + mount `<GenerateEmailsPanel />` below `<VerdictPanel />`
- Sits between Phase 3 (Verdict) and Phase 4 (Approval Gate — next phase)

## Technical Notes

- **No DB migration needed** — `emails` table already has `subject`, `body`, `status='draft'`, `lead_id`, `campaign_id`, `user_id`. We just insert 3 rows per lead.
- **Sequence_id stays null** for draft emails — they're per-lead generated, not template-driven. When user approves in Phase 4, scheduler picks them up using `scheduled_at`.
- **Enrichment context**: pulled from `leads.enrichment` (markdown from Jina, set in Phase 2.5). If a lead has no enrichment, generation still works but with less personalization.
- **ICP source**: `campaigns.agent_brief.icp` (saved by Phase 3 VerdictPanel) — if missing, panel shows "Run verdict first to set ICP".
- **Model**: `google/gemini-2.5-flash` (same as verdict, fast + cheap for batch).
- **Concurrency 3** — slower than verdict because each call generates more tokens.

## Out of scope (next phase)
- Approval gate UI (Phase 4) — viewing/editing/approving the drafts
- Send scheduling logic — that's Phase 5
