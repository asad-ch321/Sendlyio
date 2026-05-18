## Phase 6.6 — Cron the outbound send-emails hook

### Why

`/api/public/hooks/send-emails` already does the right thing on each call: picks due `queued` emails, respects per-inbox daily limits, retries with backoff, schedules follow-ups, handles bounces. But nothing calls it on a schedule — queued emails just sit there until someone manually fires the endpoint. This is the last gap before the outbound pipeline runs unattended.

### What changes

One `pg_cron` job, scheduled via the `supabase--insert` tool (not a migration — contains project-specific URL + anon key, same pattern as the `check-replies-every-5-min` job we already added).

- Job name: `send-emails-every-minute`
- Schedule: `* * * * *` (every minute)
- Target: `POST https://project--70ee80aa-bed9-4248-bdfd-7e3c86b23189.lovable.app/api/public/hooks/send-emails`
- Body: `{}` (route reads no body fields)
- Auth: `apikey` header with the project anon key, matching the existing reply cron

### Why every minute (not every 5 min like replies)

- Send windows are enforced inside the route via `campaigns.schedule_start_hour` / `schedule_end_hour` — frequent polling means a campaign that becomes "open" at 9:00 starts within ~60s instead of waiting up to 5 min.
- Batch size is capped at 20 per run and per-inbox daily limits are enforced, so a 1-minute cadence cannot blow past daily quotas.
- `pg_net.http_post` is fire-and-forget; if a previous invocation is still running, the next one just picks whatever rows it didn't claim.

### Out of scope (next phases per your sequence)

- IMAP fields in the SMTP connect UI → Phase 6.7
- Actually sending approved reply drafts (right now `approveDraft` just marks status=sent) → Phase 6.8
- Analytics dashboard → Phase 6.9

### Verification

1. Queue a campaign with at least one lead in a send window that's currently open.
2. Wait ≤60s.
3. Check `emails` rows for that campaign — `status` should flip `queued → sent`, `sent_at` populated.
4. `inboxes.sent_today` increments.

### Technical detail

```sql
SELECT cron.schedule(
  'send-emails-every-minute',
  '* * * * *',
  $$
  SELECT net.http_post(
    url:='https://project--70ee80aa-bed9-4248-bdfd-7e3c86b23189.lovable.app/api/public/hooks/send-emails',
    headers:='{"Content-Type":"application/json","apikey":"<anon-key>"}'::jsonb,
    body:='{}'::jsonb
  );
  $$
);
```

Approve to proceed.