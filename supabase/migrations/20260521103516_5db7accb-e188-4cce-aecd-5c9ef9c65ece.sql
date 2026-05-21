
-- 1. Add Paddle price ID columns to plans
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS paddle_price_monthly_id text,
  ADD COLUMN IF NOT EXISTS paddle_price_yearly_id text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true;

-- 2. Migrate existing 'pro' subscriptions to 'growth' before renaming
-- First, insert new plans (use upsert-style merge)
INSERT INTO public.plans (id, name, monthly_price_cents, annual_price_cents, max_inboxes, max_leads, max_emails_per_month, ai_credits, features, sort_order, description, is_public)
VALUES
  ('trial',   'Trial',   0,     0,      1, 50,    100,    50,    '["1 inbox","50 leads","100 emails/mo","Basic AI personalization","Email verification"]'::jsonb, 0, 'Try Sendlyio free, no card required.', true),
  ('starter', 'Starter', 2900,  27800,  2, 1000,  5000,   1500,  '["2 inboxes","1,000 leads","5,000 emails/mo","Full AI agent","Email warmup","Reply detection"]'::jsonb, 1, 'For solo founders and SDRs sending daily.', true),
  ('growth',  'Growth',  7900,  75800,  10, 10000, 30000, 5000,  '["10 inboxes","10,000 leads","30,000 emails/mo","Full AI agent","Email warmup","Reply detection + triage","A/B testing","Priority support"]'::jsonb, 2, 'For small B2B sales teams that need scale.', true),
  ('scale',   'Scale',   17900, 171800, 999, 50000, 150000, 15000, '["Unlimited inboxes","50,000 leads","150,000 emails/mo","Full AI agent","Email warmup","Reply detection + triage","A/B testing","Priority support","Custom tracking domains","API access"]'::jsonb, 3, 'For agencies and high-volume outreach teams.', true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  monthly_price_cents = EXCLUDED.monthly_price_cents,
  annual_price_cents = EXCLUDED.annual_price_cents,
  max_inboxes = EXCLUDED.max_inboxes,
  max_leads = EXCLUDED.max_leads,
  max_emails_per_month = EXCLUDED.max_emails_per_month,
  ai_credits = EXCLUDED.ai_credits,
  features = EXCLUDED.features,
  sort_order = EXCLUDED.sort_order,
  description = EXCLUDED.description,
  is_public = EXCLUDED.is_public;

-- 3. Migrate any subscriptions on old 'pro' plan to 'growth'
UPDATE public.subscriptions SET plan_id = 'growth' WHERE plan_id = 'pro';

-- 4. Delete old 'pro' plan if no longer referenced
DELETE FROM public.plans WHERE id = 'pro' AND NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE plan_id = 'pro');

-- 5. Webhook events table for idempotency
CREATE TABLE IF NOT EXISTS public.webhook_events (
  event_id text PRIMARY KEY,
  source text NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  processed_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- Only service role can read/write webhook events (no policies = no client access)
CREATE INDEX IF NOT EXISTS idx_webhook_events_source_type ON public.webhook_events (source, event_type, processed_at DESC);

-- 6. Add UPDATE policy for subscriptions (service role bypasses RLS, but useful for own cancel intent)
DROP POLICY IF EXISTS "own subscription update" ON public.subscriptions;
CREATE POLICY "own subscription update"
  ON public.subscriptions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);
