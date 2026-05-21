# Campaign Creation — Agent Mode Only

## Change

Naye campaign create karne pe **mode picker dialog hata do**. Manual mode remove. Direct **Agent mode** open ho jaye.

## Implementation

`src/routes/_authenticated/campaigns.index.tsx`:
- "New Campaign" button ka click handler dialog open karne ke bajaye seedha `/campaigns/new` (agent chat) pe navigate karega.
- `CampaignModeDialog` import + state (`modeOpen`, `setModeOpen`) + render — sab remove.

`src/components/campaign-mode-dialog.tsx`:
- File delete (kahin aur use nahi ho rahi).

## Pending (separate decision)

Pricing plans aur AI cost optimization (Option 2 vs Option 3) — wo alag se finalize karenge. Yeh sirf UI cleanup hai.
