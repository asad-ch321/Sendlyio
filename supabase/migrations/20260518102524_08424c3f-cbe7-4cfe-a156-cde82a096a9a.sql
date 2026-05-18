
-- Verification status enum
DO $$ BEGIN
  CREATE TYPE public.verification_status AS ENUM (
    'unverified', 'valid', 'invalid', 'risky', 'unknown', 'catch_all', 'disposable'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Leads table additions
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS verification_status public.verification_status NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS verification_score integer,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_provider text DEFAULT 'reoon',
  ADD COLUMN IF NOT EXISTS verification_raw jsonb,
  ADD COLUMN IF NOT EXISTS enable_web_enrichment boolean NOT NULL DEFAULT true;

-- Campaigns table additions
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS auto_verify_on_import boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS block_risky_sends boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS require_verification boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS default_enable_enrichment boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pending_verification_task_id text,
  ADD COLUMN IF NOT EXISTS pending_verification_started_at timestamptz;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_leads_verification_status
  ON public.leads (campaign_id, verification_status);

CREATE INDEX IF NOT EXISTS idx_campaigns_pending_verification
  ON public.campaigns (pending_verification_task_id)
  WHERE pending_verification_task_id IS NOT NULL;
