## Phase 6.9 — Analytics upgrades

### Current state

`/analytics` already renders KPIs (Sent / Open / Reply / Bounce rates), an activity-over-time area chart, top campaigns bar chart, and a funnel. It works, but has three real gaps:

1. **Client-side query, 1000-row cap.** It uses the browser Supabase client with `.limit(1000)`. Any user past ~1k emails sees truncated numbers.
2. **No reply-quality view.** We now have `reply_drafts` with `category` (interested / not_interested / question / ooo / unsubscribe / other) — nothing surfaces this.
3. **No per-step / per-inbox view.** Can't tell if step 1 outperforms follow-ups, or if a specific inbox is dragging deliverability down.

No CSV export, no inbox-health card — but those are nice-to-have, not blockers.

### What ships in 6.9

**1. Move data fetch to a server fn (`getAnalytics` in `src/lib/dashboard.functions.ts`)**
- Input: `{ rangeDays: 7 | 30 | 90, campaignId?: string }`.
- Server-side aggregation using `count: 'exact', head: true` queries per metric — no 1000-row cap, much less data over the wire.
- Returns: totals, daily series (sent/opened/replied per day), top campaigns, per-step breakdown, per-inbox breakdown, reply-category counts.
- Use `requireSupabaseAuth` (RLS applies, scoped to `user_id`).

**2. Reply intelligence card (new)**
- Pie / horizontal-bar of `reply_drafts.category` counts for the range.
- Headline number: "X positive replies" (interested) vs total replies.
- Empty state if no drafts yet.

**3. Per-step performance card (new)**
- Group `emails` by `step_order` within selected campaign filter.
- Show: step, sent, open %, reply %.
- Helps users see which follow-up actually converts.

**4. Per-inbox health card (new)**
- Group sent emails by `inbox_id` → join `inboxes.email` for label.
- Columns: inbox, sent, bounce %, reply %.
- Flags any inbox with bounce % > 5 in red (uses `--destructive`).

**5. Rewire `/analytics` page**
- Replace the current `useEffect`+`supabase.from` block with `useServerFn(getAnalytics)` + `useQuery` (keyed on `[range, campaignFilter]`).
- Keep existing KPI cards, activity chart, top-campaigns chart, funnel — they just consume the new aggregated payload.
- Add the three new cards under the existing grid.

### Out of scope

- CSV export — defer.
- Realtime updates — defer; user clicks Refresh.
- A/B subject-line testing — separate phase.
- Dashboard route changes — only `/analytics` touched.

### Files touched

- `src/lib/dashboard.functions.ts` — add `getAnalytics` server fn (keep `getDashboardStats` untouched; `/dashboard` keeps working).
- `src/routes/_authenticated/analytics.tsx` — swap client query for server fn + add 3 new cards.

### Test plan

1. Open `/analytics` with existing data → all KPIs match what `/dashboard` shows for the overlapping window.
2. Switch range 7 / 30 / 90 + campaign filter → cards update, no client-side row cap.
3. Use the sample-reply tool from `/replies` to seed a few drafts of different categories → reply-intelligence card reflects the mix.
4. With a 3-step sequence that's been running, per-step card shows distinct rows for step 0/1/2 with their own open/reply rates.
5. With ≥2 inboxes, per-inbox card lists both with separate counts.

Approve to proceed.