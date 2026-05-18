
# Phase 6.10B — Onboarding 5-Step Wizard

Replace the current 1-step `/onboarding` with a guided 5-step wizard. Last step generates a real 3-step email sequence preview using Gemini based on the user's inputs — the "wow moment" that drives activation.

## Flow

```text
Step 1: Business Info   → company name, website, one-line description, industry
Step 2: Target Audience → ICP role, company size, geography, top 3 pain points
Step 3: Tone & Style    → tone (formal / friendly / direct / playful), email length, language
Step 4: Connect Mailbox → Gmail OAuth OR SMTP/IMAP (reuses existing /inboxes logic)
Step 5: Strategy Preview→ Gemini-generated 3-step sequence (subject + body preview) + "Launch first campaign" CTA
```

Progress bar + back/next buttons on every step. State persisted to DB on each "Next" so reload resumes from last completed step.

## Database changes

Add to `profiles`:
- `onboarding_step` (int, default 0) — last completed step (0–5)
- `business_info` (jsonb) — `{ company_name, website, description, industry }`
- `icp` (jsonb) — `{ role, company_size, geography, pain_points: string[] }`
- `tone_preferences` (jsonb) — `{ tone, length, language }`
- `onboarding_completed_at` (timestamptz, nullable)

Keep existing `onboarded` boolean — set true when wizard finishes.

## Routing & guard

- Replace `src/routes/_authenticated/onboarding.tsx` with the new wizard (single route, internal step state synced to `onboarding_step`).
- Add `beforeLoad` check in `src/routes/_authenticated.tsx`: if `profiles.onboarded = false` AND current path ≠ `/onboarding`, redirect to `/onboarding`. Avoids users skipping the wizard by URL-hacking.

## Server functions (new)

`src/lib/onboarding.functions.ts`:
- `getOnboardingState()` — returns current step + saved data
- `saveOnboardingStep({ step, data })` — upserts the relevant jsonb column, bumps `onboarding_step`
- `generateStrategyPreview()` — reads profile data, calls Gemini, returns `{ sequence: [{ step, delay_days, subject, body }] }` (not persisted; user can regenerate)
- `completeOnboarding()` — sets `onboarded = true`, `onboarding_completed_at = now()`

Gemini call uses existing Lovable AI Gateway pattern from `ai-email.functions.ts` with model `google/gemini-3-flash-preview`. System prompt feeds business + ICP + tone; returns structured JSON via `Output.object()`.

## UI components (new)

Under `src/components/onboarding/`:
- `WizardShell.tsx` — progress bar, step indicator, back/next, persists on next
- `Step1BusinessInfo.tsx`
- `Step2Audience.tsx` (pain points = dynamic chip input, max 5)
- `Step3Tone.tsx` (radio cards for tone, slider for length)
- `Step4Mailbox.tsx` — embeds existing Gmail OAuth button + SMTP form from `/inboxes`. "Skip for now" allowed (warning shown).
- `Step5Preview.tsx` — calls `generateStrategyPreview`, shows 3 sequence cards in sender-eye preview style, "Regenerate" + "Looks good, finish" buttons

All styled with existing semantic tokens from `src/styles.css`. Mobile-first (484px viewport tested).

## Edge cases

- Step 4 skip → mark step complete but show banner on `/dashboard` ("Connect a mailbox to start sending")
- Step 5 Gemini failure → show error + manual "Skip preview, finish setup" fallback
- Returning user mid-wizard → resume at `onboarding_step`, prefill saved data
- Already-onboarded user visiting `/onboarding` → redirect to `/dashboard`

## Out of scope (saved for 6.10A / V1.1)

- Hard-bounce UI surfacing
- Configurable soft-bounce thresholds
- Campaign PDF reports
- CSV exports
- Warmup loop

## Verification

After build:
1. Fresh signup → lands on `/onboarding` step 1
2. Walks through all 5 steps, Step 5 shows real Gemini output
3. Reload mid-flow → resumes correct step
4. After finish → `onboarded = true`, redirects to `/dashboard`
5. Mobile viewport (484px) — all steps fit, no horizontal scroll
