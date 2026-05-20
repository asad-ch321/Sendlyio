# Phone OTP via Infobip (replaces Twilio/Telnyx/Plivo)

## Why Infobip
- Pakistan se signup easy, KYC narm (Twilio/Telnyx/Plivo block ho gaye)
- Built-in **2FA / Verify API** — OTP generation + verification dono Infobip handle karta hai (hum code khud generate karne ki zaroorat nhi)
- Free trial credit signup pe milta hai
- Pricing: ~$0.0075/SMS US, ~$0.04/SMS PK — Twilio se sasta
- No sender number rent — sender ID directly use hota hai
- Global delivery strong (US/international audience ke liye fit)

## Signup steps (user karega)
1. `infobip.com` → "Try for free" → email + phone verify
2. Dashboard → **Developers → API Keys** → "Create API Key" → copy
3. Dashboard URL note karein (e.g. `xyz123.api.infobip.com`) — har account ka unique base URL hota hai
4. (Optional) **Apps → 2FA** → create application + message template → IDs note karein

User ko 3 cheezein chahiyen:
- `INFOBIP_API_KEY`
- `INFOBIP_BASE_URL` (e.g. `https://xyz123.api.infobip.com`)
- `INFOBIP_SENDER` (alphanumeric sender ID, e.g. `Sendlyio`)

## What we'll build

### 1. Secrets (via add_secret)
- `INFOBIP_API_KEY`
- `INFOBIP_BASE_URL`
- `INFOBIP_SENDER`

### 2. DB migration
- `phone_otps` table: `user_id`, `phone_e164`, `code_hash` (sha256), `expires_at` (5 min), `attempts` (max 3), `verified_at`
- `trial_fingerprints` table: `user_id`, `phone_hash` (sha256, unique 6mo lookup), `ip_hash`, `email_domain`, `created_at`
- RLS: user sirf apni rows dekh sake, writes only via server functions
- Index on `phone_hash` for 1-phone = 1-trial check

### 3. Server functions (`src/lib/otp.functions.ts`)
- `sendOtp({ phone })` — middleware: requireSupabaseAuth
  - Phone fingerprint check (1 phone = 1 trial per 6 months)
  - Generate 6-digit code, hash, store in `phone_otps` with 5-min TTL
  - Call Infobip `POST /sms/2/text/advanced` with sender + text "Your Sendlyio code: 123456"
  - Rate limit: 1 send per 60s per user (DB check on latest row)
- `verifyOtp({ phone, code })` — middleware: requireSupabaseAuth
  - Lookup latest unverified row, check expiry + attempts
  - Increment attempts, compare hash
  - On success: mark verified, insert `trial_fingerprints` row, return ok
  - On 3 failed attempts: invalidate row

### 4. UI — `/verify-phone` route (gated between signup and onboarding)
- Phone input (E.164 with country picker — use `react-phone-number-input`)
- "Send code" button → calls `sendOtp`
- 6-digit OTP input (shadcn `input-otp`)
- "Verify" button → calls `verifyOtp` → redirect to `/onboarding`
- 60s resend countdown
- Error states: invalid code, expired, too many attempts, duplicate phone

### 5. Auth flow wiring
- After `supabase.auth.signUp` → redirect to `/verify-phone` (not `/onboarding`)
- `_authenticated` layout: agar `trial_fingerprints` row nahi hai user ke liye, redirect to `/verify-phone`
- Google OAuth signup → same `/verify-phone` redirect

### 6. Abuse prevention
- 1 phone (sha256 hash) = 1 trial per 6 months (DB unique constraint check)
- IP hash captured but soft-limit (max 3 per IP per 6 months — warning only)
- Disposable email domains: existing `signup-allowlist` already handles

## Out of scope (V2)
- WhatsApp OTP fallback
- Voice OTP
- Country-level SMS geo-blocking (Infobip dashboard mein manually)

## Cost estimate
- US user signup: ~$0.0075 = Rs 2.10 per OTP
- PK user signup: ~$0.04 = Rs 11 per OTP
- 1000 trial signups (mostly US) ≈ $7.50 = ~Rs 2100

## Technical notes
- Infobip Send SMS endpoint: `POST {BASE_URL}/sms/2/text/advanced`
- Auth header: `Authorization: App {INFOBIP_API_KEY}` (NOT Bearer)
- Body shape:
  ```text
  { "messages": [{ "from": "Sendlyio", "destinations": [{"to":"+1..."}], "text": "Your code: 123456" }] }
  ```
- All server fns use `requireSupabaseAuth` middleware
- Phone hashing: `sha256(normalized_e164)` — never store raw phone in fingerprints table

## Execution order
1. Confirm Infobip pick → add 3 secrets
2. DB migration (phone_otps + trial_fingerprints)
3. `otp.functions.ts` server functions
4. `/verify-phone` route + UI
5. Wire signup → verify-phone → onboarding redirect chain
6. Test end-to-end with real Pakistan + US numbers
