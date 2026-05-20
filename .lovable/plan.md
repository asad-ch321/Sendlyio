# Sendlyio Public Website — Plan

Existing dark theme, gradients, brand colors aur typography sab same rahegi. Sirf naye public marketing pages add honge. Authenticated app (dashboard, campaigns, inboxes, etc.) ko haath nahi lagega.

## Final pages list (10 naye + 1 existing redesign-light)

| Route | Purpose |
|---|---|
| `/` | Landing (already exists — small polish only) |
| `/features` | Full feature breakdown: multi-inbox, AI personalization, warmup, reply detection, analytics, scheduling |
| `/pricing` | Plans + comparison table + FAQ (plans table se data) |
| `/contact` | Form → email aapke inbox pe forward (Resend connector) |
| `/integrations` | Gmail, Outlook, SMTP + future CRM logos grid |
| `/blog` | Public blog listing (DB-backed) |
| `/blog/$slug` | Individual blog post page |
| `/vs/instantly` | Comparison vs Instantly |
| `/vs/smartlead` | Comparison vs Smartlead |
| `/vs/lemlist` | Comparison vs Lemlist |
| `/partners` | Affiliate program landing |
| `/privacy` | Privacy Policy |
| `/terms` | Terms of Service |

Plus: admin-only blog CMS (`/admin/blog`) — sirf `admin` role wale users posts likh/edit/delete kar sakte hain.

## Backend changes

1. **`blog_posts` table** (DB-backed CMS)
   - Fields: `id`, `slug` (unique), `title`, `excerpt`, `body` (markdown), `cover_image_url`, `author_name`, `published`, `published_at`, `created_at`, `updated_at`
   - RLS: anyone reads `published = true`; admin role full CRUD

2. **`contact_submissions` table** (audit log)
   - Fields: `id`, `name`, `email`, `company`, `message`, `created_at`
   - RLS: insert public allowed; select admin-only
   - Server function bhi email forward karega aapke inbox pe

3. **Contact email forwarding** — `send-contact-email` server function (Resend connector use karega, ya Lovable Emails). Aapko apna receiving email batana hoga.

## Frontend changes

- Naya shared `PublicLayout` component: header (logo + nav: Features, Pricing, Integrations, Blog, Compare ▾, Contact) + footer (links, legal, social)
- Har route apni `head()` metadata ke saath (SEO: unique title, description, og tags)
- Existing dark theme tokens (`src/styles.css`) use honge — koi naye colors nahi
- Comparison pages: feature-by-feature table + pricing comparison + "why switch" CTA
- Blog: card grid listing, individual post pages with markdown rendering

## Technical details

```text
src/routes/
  index.tsx                  (existing — minor polish)
  features.tsx               (new)
  pricing.tsx                (new)
  contact.tsx                (new)
  integrations.tsx           (new)
  blog.tsx                   (new — listing)
  blog.$slug.tsx             (new — post detail)
  vs.instantly.tsx           (new)
  vs.smartlead.tsx           (new)
  vs.lemlist.tsx             (new)
  partners.tsx               (new)
  privacy.tsx                (new)
  terms.tsx                  (new)
  _authenticated/
    admin.blog.tsx           (new — list/manage posts)
    admin.blog.new.tsx       (new — create post)
    admin.blog.$id.edit.tsx  (new — edit post)
  api/
    contact.ts               (new — POST handler, validation, email forward)

src/components/public/
  PublicLayout.tsx
  PublicHeader.tsx
  PublicFooter.tsx
```

- Server function `getPublishedPosts`, `getPostBySlug` (no auth)
- Server function `createPost`, `updatePost`, `deletePost` (admin role check via `has_role`)
- Markdown rendering: `react-markdown` + `remark-gfm`
- Contact form: zod validation, rate limit per IP

## Implementation order

1. DB migration: `blog_posts` + `contact_submissions` tables + RLS
2. PublicLayout / Header / Footer shared components
3. Static pages first: `/features`, `/pricing`, `/integrations`, `/privacy`, `/terms`, `/partners`
4. Comparison pages: 3x `/vs/*`
5. Contact page + email forwarding (need your receiving email)
6. Blog: public listing + post pages + admin CMS
7. Landing page polish (nav update, footer)

## Out of scope (confirmed skipped)

- About, Use Cases, Changelog, Security pages
- Public roadmap (login-only rahega)
- Auth/dashboard pages mein koi change nahi

## Need from you before starting

- **Contact form recipient email** — kahan emails forward karein?
- **Email provider** — Lovable Emails use karein (domain setup karna hoga) ya Resend connector?
