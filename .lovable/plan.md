# Option 3 pricing finalize karna

Hybrid AI cost optimization (Gemini Pro first email, Flash follow-ups) ke saath naye pricing tiers set karne hain. Leads aur active campaign limits previous decision ke mutabiq.

## Naya plan structure

| Plan | Price/mo | Leads/mo | Active campaigns | Inboxes | Emails/mo |
|---|---|---|---|---|---|
| Starter | $29 | 500 | 1 | 2 | 2,500 |
| Pro | $49 | 1,000 | 5 | 10 | 5,000 |
| Business | $199 | 2,500 | 20 | Unlimited | 12,500 |

Annual: ~20% discount (Starter $279, Pro $470, Business $1,910).

Trial plan jaisa hai waisa hi rahega (free, 50 leads).

## Kya kya update hoga

1. **Database `plans` table** — `growth` aur `scale` rows ko `pro` aur `business` se replace karna. `starter` ke leads/emails update. Naya column `active_campaigns_limit` add karna takay enforcement ho sake.

2. **Active campaigns enforcement** — campaign create karte waqt server function mein check lagana ke user apni plan ki active campaign limit cross to nahi kar raha.

3. **Hardcoded pricing references** — in pages ko naye numbers se update karna:
   - `src/routes/index.tsx` (landing page pricing cards)
   - `src/routes/vs.smartlead.tsx`, `vs.lemlist.tsx`, `vs.instantly.tsx` (comparison tables)
   - `src/routes/pricing.tsx` (FAQ text mein "Growth/Scale" ko "Pro/Business" karna)
   - `src/routes/features.tsx` (agar pricing mention hai)

4. **Paddle price IDs** — purane Paddle prices invalid ho jayenge. Aapko Paddle dashboard pe naye products/prices banane padenge, phir hum `paddle_price_monthly_id` aur `paddle_price_yearly_id` DB mein update kar denge. (Yeh aakhri step — abhi placeholder rakhenge.)

## Technical details

- `plans` table migration: rename/replace rows, add `active_campaigns_limit integer not null default 1`.
- Campaign create server fn (`src/lib/campaigns.functions.ts` ya jahan bhi create hota hai) mein query: `SELECT count(*) FROM campaigns WHERE user_id = $1 AND status = 'active'` aur plan limit ke against compare.
- AI cost optimization (Gemini Pro for first email) `src/lib/ai-email.functions.ts` / `generate.functions.ts` mein already discuss ho chuka — wo separate task hai, is plan mein scope nahi.

## Confirm karein

Kya yeh structure theek hai? Active campaigns enforcement ab lagaun ya sirf pricing/DB update karun?
