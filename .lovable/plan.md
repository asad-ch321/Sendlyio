# Naya pricing structure implement karna

## Final plans

| Plan | Price/mo | Inbox | Active campaigns | Leads/mo | Emails/mo |
|---|---|---|---|---|---|
| Starter | $25 | 1 | 1 | 500 | 2,500 |
| Growth | $47 | 3 | 5 | 1,000 | 5,000 |
| Agency | $129 | 10 | Unlimited | 5,000 | 25,000 |

Annual: ~20% discount (Starter $240, Growth $451, Agency $1,238).

Extra inbox add-on: $20/mo (inbox-only, no extra leads).

Trial plan (free, 50 leads) jaisa hai waisa hi rahega.

## Changes scope

1. **Database `plans` table update**
   - `growth` aur `scale` rows replace karke naye `starter`/`growth`/`agency` set karna
   - Naya column `active_campaigns_limit integer` add karna (NULL = unlimited)
   - Features JSON aur description update

2. **Active campaigns enforcement**
   - Campaign create/activate server function me check: user ke active campaigns count vs plan limit
   - Limit cross ho to error throw karna

3. **Frontend hardcoded references update**
   - `src/routes/index.tsx` — landing page pricing cards
   - `src/routes/pricing.tsx` — FAQ text ("Growth/Scale" → "Growth/Agency")
   - `src/routes/vs.smartlead.tsx`, `vs.lemlist.tsx`, `vs.instantly.tsx` — comparison tables
   - `src/routes/features.tsx` — agar pricing mention hai

4. **Paddle price IDs**
   - Purane Paddle prices invalid honge. Aapko Paddle dashboard pe naye products banane padenge
   - Filhaal placeholder rakhenge, jab Paddle me ban jaye to DB update kar denge

## Out of scope (alag task)

- AI cost optimization (GPT-5-mini for first email, Gemini Flash for follow-ups) — pricing assumption iss pe based hai, lekin actual code change separate plan me karenge

## Confirm karein

Yeh implement karoon?
