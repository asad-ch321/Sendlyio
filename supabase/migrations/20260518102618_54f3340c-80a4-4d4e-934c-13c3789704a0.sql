
-- Drop redundant index + columns I added by mistake
DROP INDEX IF EXISTS public.idx_leads_verification_status;

ALTER TABLE public.leads
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS verification_score,
  DROP COLUMN IF EXISTS verification_provider,
  DROP COLUMN IF EXISTS verification_raw;

DROP TYPE IF EXISTS public.verification_status;

-- Add useful index on existing reoon_status for send-time filter
CREATE INDEX IF NOT EXISTS idx_leads_reoon_status
  ON public.leads (campaign_id, reoon_status);
