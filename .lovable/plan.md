# Auto-indexing via Google Search Console API

Sendlyio.com ke har naye blog post ko Google ke saamne automatically pesh karna — bina manual Search Console ke chakkar ke.

## Kya banega

1. **One-time domain verification flow** (`/admin/seo/verify` page ya simple server function trigger)
   - Google se META verification token mango
   - Token automatically `__root.tsx` ke `head()` me inject ho jaye (DB me store karke)
   - "Verify" button → Google ko bolo verify karo → site ko Search Console properties me add karo

2. **Auto-submit naye posts** (DB trigger pattern)
   - Jab koi `blog_posts` row `published=true` ke saath insert/update ho → ek server function call ho jaye
   - Server function 2 kaam kare:
     - Sitemap ping: Google ko bole ke sitemap recheck karo
     - URL Inspection API → `requestIndexing` for the new post URL

3. **Manual "Reindex" button** admin blog list pe (kabhi-kabhi purani post update ho to)

## Technical Details

- **Connector**: `google_search_console` already linked. Secret `GOOGLE_SEARCH_CONSOLE_API_KEY` available.
- **Gateway**: `https://connector-gateway.lovable.dev/google_search_console/...`
- **Server functions** (`src/lib/seo.functions.ts`):
  - `getVerificationToken()` — POST `/siteVerification/v1/token` with `verificationMethod: META`
  - `verifyDomain()` — POST `/siteVerification/v1/webResource?verificationMethod=META`
  - `addSiteToConsole()` — PUT `/webmasters/v3/sites/{encoded-url}`
  - `requestIndexing(url)` — uses Indexing API (`/indexing/v3/urlNotifications:publish`)
- **DB**: ek chhoti `seo_config` table (single row) — store the verification meta token so `__root.tsx` always renders it.
- **Auto-trigger**: Supabase DB webhook OR a `pg_notify` → public API route `/api/public/blog-published` (HMAC signed) → calls `requestIndexing`.
  - Simpler approach: admin "Publish" action calls the server function directly in same request.

## Pre-requisites

- Google Search Console connector me **Indexing API scope** hona chahiye. Agar nahi hai, reconnect karwana parega missing scope ke saath.
- Domain `sendlyio.com` admin email connector ke Google account ka same hona chahiye (verification ke liye).

## Steps

1. Check connector scopes; reconnect if Indexing API scope missing.
2. Create `seo_config` table + RLS (admin-only write).
3. Add `verification_token` meta tag rendering in `__root.tsx` (reads from DB).
4. Build `src/lib/seo.functions.ts` with the 4 server functions above.
5. Create `/admin/seo` page: one-time verify button + "Resubmit sitemap" + "Reindex URL" input.
6. Hook auto-indexing into the publish action (whoever flips `published=true` triggers `requestIndexing`).
7. Verify sendlyio.com end-to-end: token → verify → add site → submit 3 existing posts.

## Out of scope

- Bing/IndexNow (alag se ho sakta hai baad me).
- Sitemap regeneration (already dynamic).
