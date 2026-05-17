# Phase 1 — Reoon Email Verification (code ready, key added later)

## Approach
Pura Phase 1 code build kar dunga (server function, UI, progress tracking). `REOON_API_KEY` secret abhi add nahi karte — server function key check karega aur agar missing hai to clear error throw karega ("Reoon API key not configured. Add it in Settings."). Jab tum key add karoge, automatically kaam karne lagega — koi code change nahi.

## Files to create

### 1. `src/lib/reoon.server.ts`
Reoon API client wrapper. Reads `process.env.REOON_API_KEY` at call time. Uses Reoon's bulk verify endpoint (`POST /api/v1/verify/email` or bulk endpoint per their docs). Returns normalized status: `valid` | `invalid` | `risky` | `unknown` | `disposable` | `role`.

### 2. `src/lib/verify.functions.ts`
Three server functions (all use `requireSupabaseAuth`):

- **`verifyCampaignLeads({ campaignId })`** — fetches all leads of campaign with `reoon_status IS NULL`, calls Reoon in batches of 100, updates each lead's `reoon_status` + `verified_at`. Returns `{ total, verified, valid, invalid, risky }`.
- **`getVerificationProgress({ campaignId })`** — returns counts: `pending`, `verified`, by-status breakdown. Used by UI polling.
- **`reverifyLead({ leadId })`** — single lead re-check (manual retry).

### 3. `src/components/campaigns/VerifyLeadsPanel.tsx`
Campaign page mein "Verify Emails" tab/section:
- Total leads + verified count + progress bar
- Status breakdown badges (Valid 234 / Invalid 12 / Risky 8 / Unknown 4)
- "Start Verification" button → triggers `verifyCampaignLeads`
- Live progress (5-sec polling via `useQuery` refetchInterval while verifying)
- If `REOON_API_KEY` missing → shows banner "Reoon API key not configured. [Add Key →]" linking to Settings
- Per-lead retry button on risky/unknown

### 4. `src/components/settings/ApiKeysSection.tsx` (or extend existing settings)
Settings page mein new section "API Keys & Integrations":
- Card per integration (Reoon, future: Jina, Gmail OAuth)
- Each card shows: status (Connected / Not configured), key masked (•••••abc12), "Update Key" button
- "Update Key" button triggers Lovable's `add_secret` flow via a small server fn that reports key presence (not value)
- Note: actual secret entry happens through Lovable secrets UI; this panel just shows status + instructions

### 5. `src/lib/integrations.functions.ts`
Server fn `getIntegrationStatus()` → returns which secrets are configured (boolean per integration: `reoon`, `jina`, `gmail`, etc.). Used by ApiKeysSection to show connected status.

## UX flow
1. User uploads leads → campaign status `draft`
2. User clicks "Verify Emails" → campaign status → `verifying`
3. Progress bar streams, results update live
4. Done → campaign status → `verified`, next phase enabled (Enrichment in Phase 2)
5. If key missing → friendly banner with link to Settings

## Tech notes
- Concurrency: 5 parallel Reoon requests, batch size 100 leads
- Rate limit handling: retry with exponential backoff on 429
- Errors per-lead stored in `leads.custom_fields.reoon_error` for debugging
- Use `Output.object` from AI SDK? No — Reoon is HTTP API, just `fetch` with key header
- Status update batched (every 50 leads update DB to reduce writes)

## What needs user input later
- Add `REOON_API_KEY` secret (one-time, ~30 sec in Lovable Settings)
- Then nothing — code already wired

## After approval
Build Phase 1 immediately. Once you confirm it works (or you add the key and we test together), Phase 2 (Jina enrichment) starts.
