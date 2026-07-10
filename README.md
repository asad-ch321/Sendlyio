# Sendlyio

Cold email / sales-outreach platform. TanStack Start (React 19 + Nitro) + Supabase (Postgres, Auth, RLS), deployed on Vercel.

## Setup

1. Copy `.env.example` → `.env` and fill in values (see comments in that file for which are secret).
2. `npm install`
3. `npm run dev` (http://localhost:8080)

All real secrets live in the deploy environment (Vercel → Settings → Environment Variables), **not** in git. `.env` is gitignored.

## Security

- **Secrets are env-vars only.** No secret is hardcoded in source. The Supabase _service role_ key and every `*_CLIENT_SECRET` / API key are server-side only and must never reach the browser bundle. Only the Supabase anon/publishable key and `VITE_*` / `PUBLIC_*` / `PADDLE_CLIENT_TOKEN` values are browser-safe — the anon key is safe **only because Row Level Security is enforced on every table**.
- **Rotate previously-exposed keys.** `.env` was committed to git history at one point. Only _public_ values (Supabase URL + anon/publishable key) were ever in it — no secret was committed — but those values remain in history. As a precaution before launch, rotate the Supabase anon/publishable key in the Supabase dashboard. If any real secret is ever committed by accident, **rotate it immediately** (history retains old values even after deletion).
- **Response headers** are set in `vercel.json` (HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy). A **Content-Security-Policy is shipped in Report-Only mode** — after verifying no violations in the browser console on a deployed build (fonts, Supabase, PostHog, Paddle checkout all load), promote it by renaming the header from `Content-Security-Policy-Report-Only` to `Content-Security-Policy`.
- **Rate limiting.** The public contact form is rate-limited server-side (`public.check_rate_limit`). Auth flows (login, signup, password reset, OTP) are rate-limited by Supabase Auth — tune the limits in the Supabase dashboard (Authentication → Rate Limits).
- **Auth model.** Every server function requires a valid Supabase session (`requireSupabaseAuth`); admin actions additionally check the `user_roles` table server-side; user data is scoped by RLS and/or explicit `user_id` filters (no IDOR). Paddle webhooks are verified by re-fetching the entity from Paddle's API (a forged webhook cannot survive).
