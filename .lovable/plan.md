# Plan: Sendlyio English Overview PDF

User already has the Roman Urdu version (`Sendlyio_Overview.pdf`). Now create a fully English version with the same comprehensive structure.

## Deliverable
`/mnt/documents/Sendlyio_Overview_EN.pdf` — 6-page professional PDF in English.

## Content structure (English)

**Page 1 — Cover + What is Sendlyio**
- Brand header with V2 plasma logo treatment
- Tagline: "Cold email that actually replies"
- One-paragraph product definition: AI-native cold email outreach SaaS

**Page 2 — Who It's For**
- B2B Sales teams
- Agencies (multi-client management)
- Founders / Solopreneurs
- Recruiters & Talent agencies
- Freelancers & Consultants
- SaaS startups doing outbound

**Page 3 — Key Benefits**
- AI writes personalized sequences
- Unlimited inbox connections
- Built-in deliverability warmup
- Reply auto-detection & AI triage
- Email verification before send
- No domain burning — safety guardrails
- All-in-one (Instantly + Smartlead + Lemlist alternative)

**Page 4 — Feature Map**
- Public site: Landing, Features (12), Pricing tiers, Integrations, Blog, Comparisons, Partners, Contact, Legal pages
- Authenticated app: Dashboard, Onboarding, Inboxes (Gmail/Outlook OAuth + SMTP), Warmup, Campaigns (Enrich → Verify → Generate → Approval Gate → Verdict → Inbox Readiness → Reports), Leads, Replies, Analytics, Suppressions, Billing, Settings, Roadmap
- Admin panel: Users, Blog editor, SEO tools, Roadmap management

**Page 5 — End-to-End Workflow (14 steps)**
1. Signup → 2. Onboarding → 3. Connect inboxes → 4. Warmup → 5. New campaign → 6. Upload leads → 7. Enrich → 8. Verify → 9. AI generate emails → 10. Approval gate → 11. Inbox readiness check → 12. Launch → 13. Auto follow-ups → 14. Reply triage & analytics

**Page 6 — Tech Stack & Pricing**
- Tech: Lovable Cloud, Lovable AI, Paddle, Google OAuth, Reoon, Jina, IMAP/SMTP, pg_cron
- Pricing: Starter $25 / Growth $47 / Agency $129

## Technical approach
- Python + ReportLab (same as previous PDF — TTF Liberation Sans for clean kerning)
- Use Sendlyio brand colors: deep indigo `#1E1B4B`, electric violet `#7C3AED`, plasma `#A78BFA`, mint reply `#34D399`
- Embed the new V2 logo on cover page (`src/assets/sendlyio-logo.png`)
- Page numbers in footer
- Consistent typography hierarchy

## QA
After generation, convert each page to image via `pdftoppm` and visually inspect for layout/overflow/kerning issues. Iterate until clean.

Confirm to build.
