
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly','annual')),
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS paddle_customer_id text,
  ADD COLUMN IF NOT EXISTS cancel_at timestamptz,
  ADD COLUMN IF NOT EXISTS paddle_price_id text;

DO $$ BEGIN
  CREATE POLICY "own subscription insert" ON public.subscriptions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.usage_meters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  leads_used int NOT NULL DEFAULT 0,
  sends_used int NOT NULL DEFAULT 0,
  ai_gens_used int NOT NULL DEFAULT 0,
  verifications_used int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, period_start)
);
ALTER TABLE public.usage_meters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own usage_meters select" ON public.usage_meters FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_usage_meters_user_period ON public.usage_meters(user_id, period_end DESC);
CREATE TRIGGER usage_meters_touch BEFORE UPDATE ON public.usage_meters FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.trial_fingerprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email_domain text NOT NULL,
  phone_hash text NOT NULL,
  ip_hash text NOT NULL,
  phone_country text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.trial_fingerprints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own trial_fingerprints select" ON public.trial_fingerprints FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_trial_fp_phone ON public.trial_fingerprints(phone_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trial_fp_ip ON public.trial_fingerprints(ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trial_fp_email_domain ON public.trial_fingerprints(email_domain);

CREATE TABLE IF NOT EXISTS public.phone_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  phone text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.phone_otps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own phone_otps select" ON public.phone_otps FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_phone_otps_user ON public.phone_otps(user_id, created_at DESC);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS phone_country text,
  ADD COLUMN IF NOT EXISTS signup_ip_hash text;
