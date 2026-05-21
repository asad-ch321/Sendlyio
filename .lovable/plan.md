# Sendlyio — Pricing & AI Strategy Plan

## AI Model Strategy (confirmed)

| Use case | Model | Cost/email |
|---|---|---|
| 1st email (with deep research) | `openai/gpt-5.5-pro` | ~$0.05 |
| Follow-up emails (2nd, 3rd, etc.) | `openai/gpt-5-mini` | ~$0.005 |
| Lead research scraping | Firecrawl (website + LinkedIn + news) | ~$0.01 |
| Email verification | Reoon | ~$0.0007 |

**Logic**: 1st email = high-stakes (opens reply rate). Worth premium. Follow-ups = template variations, mini model kaafi hai.

**Total cost per lead (full sequence of 4 emails)**:
- 1st email: $0.05 (pro) + $0.01 (research) + $0.0007 (verify) = ~$0.06
- 3 follow-ups: $0.015
- **Total: ~$0.075 per lead**

## Recommended Pricing (cost-based, 70% margin)

### Starter — $29/mo
- 2 inboxes
- 500 leads/month
- 2,000 emails/month
- Deep research: ON
- COGS: ~$8 → Margin: 72%

### Growth — $79/mo
- 5 inboxes
- 2,000 leads/month
- 10,000 emails/month
- Deep research: ON
- A/B testing
- COGS: ~$22 → Margin: 72%

### Scale — $199/mo
- 15 inboxes
- 8,000 leads/month
- 40,000 emails/month
- Deep research: ON
- Priority support + custom domains
- COGS: ~$60 → Margin: 70%

### Yearly: 20% off (2 months free) — confirmed

### Free trial: 14-day, card required, 50 leads + 200 emails cap

## Pricing Page Implementation

1. **Hero section** — "Simple pricing. Premium AI. No bullshit."
2. **3-tier card grid** — Starter / Growth / Scale, monthly/yearly toggle
3. **Feature comparison table** — limits + features side-by-side
4. **FAQ** — "Cost-per-lead", "AI model used", "What happens if I exceed limits?", "Cancel anytime"
5. **CTA** — "Start 14-day trial" → signup flow

## Technical Notes (build order)

```text
1. Pricing page UI (static, no backend)
2. Paddle checkout integration
3. Subscription state in DB (plan, limits, usage counters)
4. Usage enforcement middleware (block at limit)
5. AI email generation pipeline (gpt-5.5-pro + gpt-5-mini routing)
6. Firecrawl research integration
7. Reoon verification integration
```

## Open decisions (need user input later)

- Logo/branding finalization
- Exact copy for hero + features
- Paddle vs Stripe (recommendation: Paddle — handles VAT/tax globally)
