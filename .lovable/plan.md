# Sendlyio — Branded Email Sending Setup

Goal: System emails (auth + transactional) ko `notify.sendlyio.com` se branded sender ke saath bhejna, dual-domain (sendlyio.com + app.sendlyio.com) split ke saath align karke.

> Note: Users ke **cold email campaigns** (jo unke connected SMTP/Gmail inboxes se jaate hain) is setup se completely independent hain — un mein koi change nahi.

---

## Phase 1 — Email Domain Provisioning (`notify.sendlyio.com`)

1. Lovable Cloud Email setup dialog open karo aur sender domain register karo: **notify.sendlyio.com**.
2. Lovable 2 NS records dega (`ns3.lovable.cloud`, `ns4.lovable.cloud` jaise). User ye `notify` subdomain ke liye apne registrar par add karega.
3. SPF / DKIM / MX records Lovable automatically manage karega (subdomain delegated hai).
4. Domain status `awaiting_dns` → `active` (DNS propagate hone par, up to 72h).
5. Background mein email infrastructure auto-provision: pgmq queues (`auth_emails`, `transactional_emails`), `email_send_log`, `suppressed_emails`, `email_unsubscribe_tokens`, `process-email-queue` cron job, vault secret.

> Important: `notify.sendlyio.com` subdomain Lovable ke nameservers ko delegate ho jayega. Iska matlab root `sendlyio.com` aur `app.sendlyio.com` untouched rahenge — un par koi farak nahi padega.

---

## Phase 2 — Auth Emails (signup confirm, password reset, magic link)

1. Auth email templates scaffold karo. Ye `auth-email-hook` server route + 6 React Email templates banayega:
   - signup confirmation, magic link, password recovery, invite, email change, reauthentication.
2. Templates Sendlyio brand styling ke saath — Electric Violet / Plasma Purple gradient, Space Grotesk + Inter, Pulse Wave logo, white email background (mandatory).
3. Sab links/CTAs `https://app.sendlyio.com/...` point karenge (kyunki app dashboard wahan hai), **not** `sendlyio.com`.
4. Signup confirmation link → `https://app.sendlyio.com/dashboard`
   Password reset → `https://app.sendlyio.com/reset-password`

---

## Phase 3 — Transactional/Notification Emails

User-facing system emails ke liye templates banaye jayenge. Recommended starter set (ek baar mein scaffold karke baad mein add):

| Template | Trigger | CTA points to |
|---|---|---|
| `welcome` | Signup ke baad | `app.sendlyio.com/onboarding` |
| `new-reply-alert` | Lead ne reply kiya | `app.sendlyio.com/replies` |
| `campaign-finished` | Campaign complete | `app.sendlyio.com/campaigns/$id` |
| `inbox-warning` | Inbox health drop / disconnect | `app.sendlyio.com/inboxes` |
| `weekly-report` | Weekly cron | `app.sendlyio.com/analytics` |
| `invoice-receipt` | Billing event | `app.sendlyio.com/billing` |

Setup steps:
1. Transactional email scaffold — banayega:
   - `send-transactional-email` server route (`/lovable/email/transactional/send`)
   - `handle-email-unsubscribe` server route + branded `/unsubscribe` page on `app.sendlyio.com`
   - `handle-email-suppression` webhook
   - `src/lib/email-templates/registry.ts`
   - `src/lib/email/send.ts` — client helper
2. Branded React Email templates banao (Sendlyio dark theme accents, white body, Pulse Wave logo, footer mein "Sendlyio · sendlyio.com").
3. Suppression + unsubscribe footer system-managed — manually add nahi karna.

---

## Phase 4 — Domain Split Alignment

- `notify.sendlyio.com` ke MX/SPF/DKIM Lovable manage karega → root `sendlyio.com` (marketing site) aur `app.sendlyio.com` (dashboard) par koi DNS impact nahi.
- Auth flows trigger sirf `app.sendlyio.com` se honge (login/signup wahan hain). Email mein `redirectTo` hardcoded `https://app.sendlyio.com/...` (already plan ka part hai dual-domain split mein).
- Marketing site (`sendlyio.com`) se koi system email nahi nikalti — sirf contact form (agar future mein add karein) → wo bhi `notify.sendlyio.com` se hi jayegi.

---

## Phase 5 — Verification

1. DNS verify hone ke baad:
   - Test signup karo → branded confirmation email check
   - Password reset trigger → branded email check
   - `email_send_log` table mein `sent` status verify
2. Test transactional send (e.g., welcome) `sendTransactionalEmail()` helper se trigger karke.
3. Unsubscribe link click karke `/unsubscribe` page test karo.

---

## Aapke liye action items

1. **Confirm karein**: Domain split (sendlyio.com + app.sendlyio.com) wala plan pehle implement hoga ya email setup pehle? (Email setup standalone bhi chal sakta hai, lekin auth email links `app.sendlyio.com` ko hardcode karenge — to dono ek saath karna behtar hai.)
2. **Setup dialog** mein `notify.sendlyio.com` enter karna hoga aur NS records apne registrar par paste karna hoga (Lovable batayega exact records).
3. Approval ke baad main Phase 1 dialog open kardunga, phir Phase 2 + 3 ek hi flow mein scaffold + brand kar dunga.

---

## Technical Details (for reference)

- Templates: React Email (`@react-email/components`), `src/lib/email-templates/*.tsx`
- Queue: pgmq — auth queue priority > transactional, 5s cron, 5 retries → DLQ
- Auth emails TTL: 15 min, transactional: 60 min
- Send helper auto-attaches Supabase JWT — public triggers (e.g., contact form) ke liye dedicated server route with service-role key chahiye
- Suppression list automatic — bounces/complaints handle ho jaate hain
- Body background **always** `#ffffff` (dark theme app, but emails white)