## Transfer ke baad bachi hui setup

Maine naye workspace me secrets check kiye — **saare 5 critical secrets pehle se add hain**:
- `CRON_SECRET` ✅
- `GOOGLE_OAUTH_CLIENT_ID` ✅
- `GOOGLE_OAUTH_CLIENT_SECRET` ✅
- `PADDLE_API_KEY` ✅
- `REOON_API_KEY` ✅
- `LOVABLE_API_KEY` ✅ (auto-managed)

Bas 2 connectors link karne hain aur end-to-end verify karna hai.

---

### Step 1 — Google Drive connector link karein
`standard_connectors--connect` ke through Google Drive ki connection select/create karni hai. Yeh `GOOGLE_DRIVE_API_KEY` env var inject karega jo backup/reporting features use karte hain.

### Step 2 — Google Search Console connector link karein
Same flow GSC ke liye — `GOOGLE_SEARCH_CONSOLE_API_KEY` inject hoga. Yeh `src/lib/seo.functions.ts` (sitemap submit, URL inspect) ke liye chahiye.

### Step 3 — Custom domain re-verify
- `sendlyio.com` aur `www.sendlyio.com` naye workspace me Publish settings se add + verify karein
- DNS records same hain, sirf Lovable side pe re-link

### Step 4 — Smoke tests
1. **Sign-in test** — email + Google OAuth dono try karein
2. **Gmail inbox connect** — `/inboxes` se ek Gmail connect karke check karein ke OAuth flow + token encryption kaam karta hai (`OAUTH_TOKEN_ENC_KEY` `SUPABASE_SERVICE_ROLE_KEY` se derive hota hai, same Supabase project hai to auto-work karega)
3. **Cron jobs verify** — `SELECT * FROM cron.job` chala ke confirm karein jobs intact hain aur `CRON_SECRET` value anon key se match karta hai
4. **Paddle webhook test** — sandbox event bhejein
5. **Beta signup flow** — end-to-end test

---

### Technical Notes

- Database same Supabase project (`knxaoqkybrnufpfnwzwm`) pe hai — auth users, inboxes, campaigns, sab intact
- `OAUTH_TOKEN_ENC_KEY` alag se add karne ki zaroorat nahi (service role key se derive hoti hai, same hai)
- Connectors (Drive + GSC) **workspace level** pe hote hain — isi liye transfer ke baad re-link karna parta hai
- `fetch_secrets` me Drive/GSC ke `*_API_KEY` connect karne ke baad show honge

---

### Implement plan dabate hi:
1. Pehle `standard_connectors--connect` Google Drive ke liye chalega — aap picker me apni connection select karenge
2. Phir GSC ke liye same
3. `fetch_secrets` se confirm karunga dono inject ho gaye
4. Aap manually domain re-verify + smoke tests karein, koi bhi step fail ho to mujhe batayein
