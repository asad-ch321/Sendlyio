
ALTER TABLE public.emails ADD COLUMN IF NOT EXISTS step_order integer NOT NULL DEFAULT 0;
ALTER TABLE public.inboxes ADD COLUMN IF NOT EXISTS last_history_id text;

-- Backfill: assign step_order per (campaign_id, lead_id) by created_at, id
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY campaign_id, lead_id
    ORDER BY created_at ASC, id ASC
  ) - 1 AS rn
  FROM public.emails
  WHERE campaign_id IS NOT NULL AND lead_id IS NOT NULL
)
UPDATE public.emails e
SET step_order = ranked.rn
FROM ranked
WHERE e.id = ranked.id AND e.step_order = 0 AND ranked.rn > 0;

CREATE INDEX IF NOT EXISTS emails_lead_step_idx
  ON public.emails (lead_id, campaign_id, step_order);
