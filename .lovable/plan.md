# Warmup Loop Engine — Final V1 Item

Yeh V1 ka aakhri bacha hua piece hai. Defaults jo main use kar raha hoon (aap ne skip kiya):
- **Peer pool**: Hybrid — pehle user ke apne warmup-enabled inboxes try, fallback shared pool (cross-user, sirf warmup mail exchange)
- **Ramp**: Conservative — start 5/day, +3/day, cap 40/day

---

## 1. Database (migration)

Naye columns / tables jahan zarurat ho:
- `warmup_messages` table — track kiya hua har warmup email (sender_inbox_id, recipient_inbox_id, token, sent_at, detected_at, landed, rescued_from_spam)
- `inboxes` already has `warmup_*` columns — bas ensure karna hai

## 2. Templates (`src/lib/warmup/warmup-templates.server.ts`)

~30 realistic short subjects + bodies (project update, quick question, thanks, follow-up, lunch, doc share style). Personalized with sender name. Sab pe hidden `X-Warmup-Token: <uuid>` header + body footer marker.

## 3. Peer pool selector (`src/lib/warmup/peer-pool.server.ts`)

- Own warmup-enabled inboxes filter
- Agar <3 available → shared pool query (sab users ke warmup-enabled, status=active inboxes)
- Random pair selection, avoid same-domain to same-domain spam

## 4. Sender (`src/lib/warmup/warmup-sender.server.ts`)

- Selected sender inbox se SMTP/Gmail API call
- `X-Warmup-Token` header inject
- `warmup_messages` insert
- `warmup_stats` daily upsert (sent++)

## 5. Reader / Auto-rescue (`src/lib/warmup/warmup-reader.server.ts`)

Har warmup-enabled inbox ke liye:
- Gmail API ya IMAP se inbox + spam folder scan (last 24h)
- `X-Warmup-Token` header match → warmup mail confirmed
- Agar spam mein → label remove + move to inbox + mark as read + star (Gmail) / IMAP equivalent
- `warmup_messages.detected_at`, `landed` (inbox|spam), `rescued_from_spam` update
- `warmup_stats` upsert (received++, landed_inbox++, landed_spam++, saved_from_spam++)

## 6. Cron tick (`src/routes/api/public/hooks/warmup-tick.ts`)

Har 30 min:
- Active warmup inboxes loop
- Per inbox: `warmup_current_volume / 48` mails is tick mein bhejo (48 slots/day)
- Sender call
- Sab inboxes pe reader run

## 7. Daily roll-up (`src/routes/api/public/hooks/warmup-daily.ts`)

Roz 02:00 UTC:
- Har inbox: rolling 7-day `landed_inbox / received * 100` = `warmup_reputation_score`
- Ramp: agar reputation > 80 AND `warmup_current_volume < warmup_daily_target` → `current_volume += 3`
- Agar reputation < 50 → `current_volume = max(5, current_volume - 5)` (back-off)
- `inboxes.warmup_reputation_score` update

## 8. Cron jobs (pg_cron)

```
warmup-tick (*/30 * * * *) → /api/public/hooks/warmup-tick
warmup-daily (0 2 * * *)   → /api/public/hooks/warmup-daily
```

## 9. UI updates

- `inboxes.tsx` — warmup status badge (active/inactive/paused), reputation score, current volume / target progress bar
- `inboxes.$id.tsx` (warmup tab) — last 7-day chart: sent, landed_inbox vs spam, rescued, reputation trend
- Toggle: Start/Stop warmup (sets `warmup_status` + `warmup_started_at`)

## Files to create
- `supabase/migrations/<ts>_warmup_messages.sql`
- `src/lib/warmup/warmup-templates.server.ts`
- `src/lib/warmup/peer-pool.server.ts`
- `src/lib/warmup/warmup-sender.server.ts`
- `src/lib/warmup/warmup-reader.server.ts`
- `src/routes/api/public/hooks/warmup-tick.ts`
- `src/routes/api/public/hooks/warmup-daily.ts`

## Files to edit
- `src/lib/warmup.functions.ts` — startWarmup, stopWarmup, getWarmupStats server fns
- `src/routes/_authenticated/inboxes.tsx` — warmup column + toggle
- `src/routes/_authenticated/inboxes.$id.tsx` — warmup tab charts (if exists, else add)

Approve karein to implement kar deta hoon.
