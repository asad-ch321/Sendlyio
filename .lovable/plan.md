# Hybrid AI Setup — Claude Haiku (1st email) + Gemini 2.5 Flash (rest)

## Goal
Pehla cold email (step 1) **Claude Haiku 4.5** se generate ho — kyunki yeh sab se important conversion-driver hai. Baki sab (follow-ups, spam check, reply classification, strategy preview) **Gemini 2.5 Flash** par rahega — fast aur sasta.

## Setup Required

**Anthropic API key chahiye** — Lovable mein built-in Claude nahi hai. Aap ko:
1. https://console.anthropic.com/ → Sign up → Billing mein $5-10 credits add karein
2. API Keys section se ek key generate karein
3. Plan approve karne ke baad main `ANTHROPIC_API_KEY` add karne ke liye secret form kholunga

## Changes

### 1. New helper: `src/lib/ai/claude.server.ts`
- Anthropic Messages API wrapper (`https://api.anthropic.com/v1/messages`)
- Model: `claude-haiku-4-5`
- Handle 429 / 402 / 401 errors with clear messages
- JSON output parsing (Claude returns markdown-wrapped JSON sometimes)

### 2. Update `src/lib/ai-email.functions.ts`
- `generateEmail` server fn already has `stepNumber` param
- **If `stepNumber === 1`** → call Claude Haiku
- **Else** → keep current Gemini 2.5 Flash path
- Same system prompt structure, same JSON output shape `{subject, body}` → no UI changes needed

### 3. Update `src/lib/onboarding.functions.ts` → `generateStrategyPreview`
- Yeh 3-step sequence ek hi call mein generate karta hai
- **Option A (recommended):** Sirf step 1 Claude se, steps 2-3 Gemini se (2 API calls)
- **Option B:** Pura sequence Gemini par chhor dein (cheaper, current behavior)
- **Default: Option A** — match karega real campaign generation flow

### 4. No changes to:
- `spam-check.functions.ts` (Gemini)
- `classify-reply.server.ts` (Gemini)
- `agent.functions.ts` (Gemini)
- Frontend / UI

## Updated Cost (worst case, 100% limit usage)

| Plan | 1st email calls/mo | Claude cost | Gemini cost | Total AI cost |
|---|---|---|---|---|
| Starter (1K leads) | ~1,000 | $4.00 | $0.30 | **$4.30** |
| Growth (5K leads) | ~5,000 | $20.00 | $1.00 | **$21.00** |
| Agency (15K leads) | ~15,000 | $60.00 | $3.00 | **$63.00** |

**Margin impact:**
- Starter ($25): profit $16 → **64% margin** (was 81%)
- Growth ($47): profit $18 → **38% margin** (was 80%) ⚠️
- Agency ($129): profit $35 → **27% margin** (was 73%) ⚠️

⚠️ **Warning:** Agency aur Growth plans par margin kaafi gir jaayega. Real usage 60-70% hoti hai to actual margin behtar hogi, but worst-case planning zaroori hai.

## Alternative to Consider
Agar margin bachani hai to: **Claude Haiku sirf paid plans (Starter+) ke 1st email ke liye**, trial users ke liye Gemini hi. Yeh add karna easy hai — bas user ki plan check karke route karna hoga.

## Files Changed
- `src/lib/ai/claude.server.ts` (new)
- `src/lib/ai-email.functions.ts` (route step 1 → Claude)
- `src/lib/onboarding.functions.ts` (step 1 → Claude in preview)

## After Approval
1. `ANTHROPIC_API_KEY` secret add karne ka form aayega
2. Code changes apply honge
3. Aap test kar saken ge ek campaign create karke
