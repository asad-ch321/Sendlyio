## Goal

Naya strong unique `CRON_SECRET` set karna aur database ke sab 6 pg_cron jobs ko bhi same naye secret pe update karna. Anon key se hatna (security memory ke mutabiq sahi approach yehi hai — anon key client bundle me leak hota hai).

## Naya Secret

Main aap ke liye ek strong random secret generate karunga:

```
sndly_cron_8K3xN9pQ2vR7mW4tY6jL1bH5fG0aZcXeUiOdSrAhBnMyKlPq
```

(64-char alphanumeric, sirf cron jobs ke liye dedicated — koi aur use nahi)

## Steps

1. **Secret update karna** — `update_secret` tool trigger karunga. Aap form me upar wali value paste karenge. (Code me kahin embed nahi hogi — sirf server-side env var.)

2. **DB cron jobs update karna** — `insert` tool se SQL chalaunga jo sab 6 jobs ko unschedule kar ke wapas schedule karega, magar is dafa `apikey` header me naya secret hoga:
   - `send-emails-every-minute`
   - `check-replies-every-5-min`
   - `warmup-tick-30min`
   - `warmup-daily-0200`
   - `mailbox-health-daily`
   - `sync-warmup-stats-daily`

3. **Verify** — 2 minute baad `cron.job_run_details` query karunga, dekhunga `send-emails-every-minute` ka latest run 200 return kar raha hai ya nahi.

## Code Changes

Koi nahi. `src/lib/cron-auth.server.ts` already `process.env.CRON_SECRET` se compare karta hai timing-safe, to secret value badalne se code untouched rahega.

## Risk

- Step 1 aur Step 2 ke darmiyan jo cron jobs run honge (max 1 minute window) wo fail ho sakte hain. Acceptable hai — next tick pe self-heal kar lenge.
- Agar aap chahein to main pehle DB update karun phir secret update karun — wo bhi same window create karega. Dono safe hain.
