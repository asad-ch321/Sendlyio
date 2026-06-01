## Sendlyio Workspace Transfer Plan

Kyunke abhi koi real user nahi hai, transfer ka window aaram se le sakte hain. CRON_SECRET naya banayenge aur pg_cron jobs ko naye value se update karenge.

---

### Phase 1: Pre-Transfer Backup (transfer se pehle)

1. **Code zip** — already Google Drive pe save hai ✅
2. **Secrets list export** — main aapko ek table dunga jisme har secret ka naam + jahan se value milegi (Google Cloud Console, Paddle dashboard, etc.) likha hoga
3. **Database backup** — Lovable Cloud database same Supabase project pe rahega (transfer se affect nahi hota), lekin safety ke liye ek SQL dump le lenge
4. **Cron jobs list export** — `SELECT * FROM cron.job` chala ke current schedules note kar lenge (jobname, schedule, command)

---

### Phase 2: Workspace Transfer

5. Lovable dashboard se project ko naye workspace mein transfer karein
6. Project ID, URLs, custom domain (sendlyio.com) — sab same rahega
7. Database, storage bucket (`campaign-reports`), auth users — sab intact

---

### Phase 3: Post-Transfer Setup (naye workspace mein)

8. **Auto-managed secrets verify karein** (Lovable Cloud auto-create karega):
   - `LOVABLE_API_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`

9. **Manual secrets add karein** (`add_secret` tool se):
   - `GOOGLE_OAUTH_CLIENT_ID` — Google Cloud Console se
   - `GOOGLE_OAUTH_CLIENT_SECRET` — Google Cloud Console se
   - `PADDLE_API_KEY` — Paddle dashboard se
   - `REOON_API_KEY` — Reoon dashboard se
   - `JINA_API_KEY` — agar use ho raha hai
   - `OAUTH_TOKEN_ENC_KEY` (ya jo bhi naam hai) — Gmail token encryption ke liye (agar exist karta hai)
   - `CRON_SECRET` — **NAYA value generate karein** (32+ random chars)

10. **Connectors reconnect karein:**
    - Google Drive connector → re-link (backup ke liye)
    - Google Search Console connector → re-link (SEO features ke liye)

11. **pg_cron jobs ko naye CRON_SECRET se update karein:**
    - Saare existing cron jobs unschedule karein (`cron.unschedule('job-name')`)
    - Phir naye `CRON_SECRET` ke saath dobara schedule karein
    - Affected jobs: `send-emails`, `warmup-tick`, `warmup-daily`, `check-replies`, `mailbox-health`, `paddle-sync` (jo bhi exist karte hain)

12. **Custom domain re-add karein:**
    - `sendlyio.com` aur `www.sendlyio.com` naye workspace mein add + verify
    - DNS records same hain, sirf Lovable side pe re-link

---

### Phase 4: Verification

13. Sign-in test (email + Google OAuth)
14. Gmail inbox connect test (`/inboxes` se Gmail OAuth flow)
15. Cron job manually trigger karke logs check karein (pg_cron history)
16. Paddle webhook test (sandbox event)
17. Beta signup + payment flow test

---

### Technical Notes

- **Database NAHI badlegi** — same Supabase project (`knxaoqkybrnufpfnwzwm`) rahega, sirf Lovable workspace ownership change ho rahi hai
- **Total downtime estimate**: 10-15 minutes (mainly DNS re-link aur secrets propagation)
- **Risk**: Agar koi secret galat add hua to specific feature break hoga, lekin database safe rahegi
- **AI Credits**: workspace-level hain — naye workspace mein fresh balance milega

---

### Mera role transfer ke baad

Aap transfer kar lein, phir mujhe batayein "transfer done". Main:
1. `fetch_secrets` chala ke verify karunga kya kya missing hai
2. `add_secret` se ek-ek karke missing secrets request karunga
3. pg_cron jobs ka naya SQL likh ke `supabase--insert` ke through deploy karunga (naye CRON_SECRET ke saath)
4. End-to-end smoke test guide karunga
