# Phase 4 — Approval Gate

Goal: Phase 3.5 mein jo AI ne har approved lead ke liye 3 draft emails banaye, unhe user review kare — per-email approve / edit / reject / regenerate. Approved emails Phase 5 (scheduler) ke liye ready ho jayenge.

## Decisions (confirmed)
- **Granularity**: Per-email (har draft alag approve/reject)
- **Regenerate**: Haan, per-lead regenerate button (teenon emails dobara)
- **Rejected emails**: Database mein `status='rejected'` ke saath rakho (audit trail)

## What gets built

### 1. `src/lib/approval.functions.ts` (new)
Server functions, sab `requireSupabaseAuth` protected:

- **`listCampaignDrafts({ campaignId })`** — GET
  - Returns leads grouped with their drafts: `[{ lead: {id, first_name, last_name, email, company, title}, drafts: [{id, subject, body, status, created_at}] }]`
  - Sirf woh leads jin ke paas `draft`/`approved`/`rejected` emails hain
  - Stats: `{ totalDrafts, approved, rejected, pending }`

- **`updateDraftEmail({ id, subject, body })`** — POST
  - User-edited subject/body save kare (sirf `draft` status pe allowed)

- **`setEmailStatus({ id, status })`** — POST
  - `status` ∈ `'approved' | 'rejected' | 'draft'` (last for un-reject)
  - Sirf draft/approved/rejected ke beech transitions allowed

- **`bulkSetStatus({ campaignId, status, filterStatus })`** — POST
  - "Approve all pending drafts" type bulk action

- **`regenerateLeadEmails({ campaignId, leadId })`** — POST
  - Reuses logic from Phase 3.5 (`generate.functions.ts` mein already hai)
  - Existing `draft`/`rejected` rows for that lead delete, fresh generate
  - Approved emails ko touch nahi karta (warn user agar koi approved hai)

### 2. `src/components/campaigns/ApprovalGatePanel.tsx` (new)
- Header: stats row (Total / Pending / Approved / Rejected) + "Approve all pending" button
- Lead list — har lead ek collapsible card:
  - Lead name, title, company, email
  - "Regenerate all 3" button (top-right)
  - 3 email tabs/sections (Initial, Follow-up 1, Follow-up 2):
    - Subject (inline editable input)
    - Body (textarea, mono font, ~12 rows)
    - Status badge (Draft / Approved / Rejected)
    - Action buttons: **Save edits** (if dirty) / **Approve** / **Reject** / **Restore to Draft** (if rejected)
  - Loading/disabled states while mutations in flight
- Empty state: "No drafts yet — generate emails from the panel above"

### 3. `src/routes/_authenticated/campaigns.$id.tsx` (edit)
- Mount `<ApprovalGatePanel />` neeche `<GenerateEmailsPanel />`
- Order: Verdict → Generate → **Approval Gate** → (Phase 5 Send)

## Technical Notes

- **No DB migration** — `emails.status` already `text`, new values `'approved'` / `'rejected'` just convention.
- **Phase 5 scheduler** will only pick `status='approved'` rows with `scheduled_at` set; rejected/draft ignored.
- **Regenerate**: extracts `generateEmailsForLead` helper from Phase 3.5 file aur Phase 4 mein reuse karta hai (refactor needed agar already exported nahi).
- **Optimistic updates**: TanStack Query mutations with cache invalidation on `['campaign-drafts', campaignId]`.
- **Safety**: `updateDraftEmail` aur `setEmailStatus` mein verify `user_id = auth.uid()` (RLS already handles, par defense-in-depth).

## Out of scope (next phases)
- Phase 5: scheduling logic, `scheduled_at` assign, inbox rotation, send loop
- Phase 6: live send status, bounces, replies tracking UI
