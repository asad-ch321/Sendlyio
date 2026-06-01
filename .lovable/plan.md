## Goal

`/inboxes` par "Connect Gmail" OAuth button hatana hai. Iski jagah ek guided 2-step "Connect inbox" flow banana hai jisme user pehle apna email provider chunay, phir uss provider ke liye specific setup instructions (app password kahan se banani hai) dekhe, aur SMTP/IMAP fields pre-filled mil jayein.

## Scope

Frontend-only changes. SMTP/IMAP backend (`connectSmtpInbox`) already kaam karta hai — usse touch nahi karenge. Google OAuth ki server-side files (`google-oauth.functions.ts`, `/api/oauth/google/callback`) abhi rehne denge (sirf UI se unlink karenge) taake agar baad mein dobara enable karna ho to easy ho.

## Changes

### 1. `src/routes/_authenticated/inboxes.tsx`
- `ConnectGoogleButton` component aur uska usage hatao.
- `startGoogleOAuth` import hatao.
- `useEffect` se `connected=gmail` / `oauth_error` query param handling hatao.
- `ConnectDialog` ko 2-step wizard banao:
  - **Step 1 — Provider pick:** 5 cards/tiles — Gmail, Outlook, Yahoo, Zoho, Custom SMTP. Har card pe icon + name.
  - **Step 2 — Setup + form:**
    - Top par provider-specific "How to get your app password" guide (collapsible/Alert):
      - **Gmail:** 2FA on karo → https://myaccount.google.com/apppasswords → "Mail" app password generate karo → 16-char password ko SMTP/IMAP password mein paste karo.
      - **Outlook:** https://account.microsoft.com/security → Advanced security → App passwords → create. (Note: personal accounts only; work/school accounts mein admin se enable karwana hota hai.)
      - **Yahoo:** https://login.yahoo.com/account/security → "Generate app password" → Mail.
      - **Zoho:** https://accounts.zoho.com/home#security/app_passwords → generate karo.
      - **Custom:** Apne provider ki SMTP/IMAP docs follow karo; host, port, SSL/TLS settings manually.
    - Existing form fields (email, SMTP host/port/user/password, IMAP) — preset se auto-fill, sirf custom mein editable host/port.
    - "Back" button taake user provider change kar sake.
- `PRESETS` mein Yahoo add karo: `smtp.mail.yahoo.com:465 SSL`, `imap.mail.yahoo.com:993 SSL`.

### 2. Naya constants block (same file ya `src/lib/inboxes/providers.ts`)
- Provider metadata array: `{ id, name, icon, preset, guide: { steps: string[], link: string } }`.

## Out of scope
- Backend / DB changes.
- Outlook OAuth implementation.
- Google OAuth server route deletion.
- Marketing pages (`features.tsx`, `integrations.tsx`) mein Gmail OAuth mentions — alag turn mein kar sakte hain agar user bole.

## UX notes
- Dialog width same (`sm:max-w-2xl`).
- Provider tiles grid: 2 cols mobile, 3 cols desktop.
- Setup guide ek `Alert`/bordered box mein numbered list ke saath, external link `target="_blank"`.
