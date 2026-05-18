ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS bounce_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bounce_type text,
  ADD COLUMN IF NOT EXISTS last_bounce_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS last_bounce_reason text;

CREATE INDEX IF NOT EXISTS idx_leads_bounce_type ON public.leads(bounce_type) WHERE bounce_type IS NOT NULL;