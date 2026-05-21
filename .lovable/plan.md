# Sendlyio — Final AI Stack & Pricing (Option A LOCKED)

## AI Model Stack

| Task | Model |
|---|---|
| Enrichment summarize | `google/gemini-2.5-flash-lite` |
| AI Verdict (Send/Maybe/Skip) | `google/gemini-2.5-flash-lite` |
| **First email** | `openai/gpt-5` |
| Follow-up 1 & 2 | `google/gemini-2.5-flash` |
| Reply classification | `google/gemini-2.5-flash-lite` |

All via Lovable AI Gateway — zero extra setup, `LOVABLE_API_KEY` already configured.

## Per-Lead Cost

| Step | Cost |
|---|---|
| Reoon verify | $0.0010 |
| Jina enrichment scrape | ~$0 |
| Enrichment summarize | $0.0003 |
| AI Verdict | $0.0001 |
| First email (GPT-5) | $0.0120 |
| Follow-up 1 (Flash) | $0.0011 |
| Follow-up 2 (Flash) | $0.0012 |
| Reply classify (~30% leads) | $0.00002 |
| **Total** | **~$0.016 – $0.022** |

## Pricing Plans

| Plan | Leads/mo | COGS | Price | Margin |
|---|---|---|---|---|
| Starter | 200 | ~$3.5 | $29 | 88% |
| Pro | 1,000 | ~$18 | $79 | 77% |
| Business | 5,000 | ~$95 | $279 | 66% |

- Yearly: 20% off (2 months free)
- Free trial: 14 days, card required, 50-lead cap

## Build Roadmap

```text
Phase 0: DB schema + RLS (plans, subscriptions, usage tracking)
Phase 1: Pricing page UI
Phase 2: Paddle checkout integration (PADDLE_API_KEY already set)
Phase 3: Usage enforcement middleware
Phase 4: AI email pipeline (GPT-5 + Gemini routing)
Phase 5: Jina enrichment + Reoon verify integration
Phase 6: Reply classification + AI verdict
```

## Confirmed Decisions

- AI Stack: Option A (Gateway only)
- Pricing: Starter $29 / Pro $79 / Business $279
- Yearly discount: 20%
- Trial: 14-day card-required
- Payments: Paddle (already enabled)
