-- Add active campaigns limit column (NULL = unlimited)
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS active_campaigns_limit integer;

-- Move existing subscriptions on old plans to new equivalents before changing plan rows
UPDATE public.subscriptions SET plan_id = 'starter' WHERE plan_id = 'starter';
UPDATE public.subscriptions SET plan_id = 'growth' WHERE plan_id = 'growth';
UPDATE public.subscriptions SET plan_id = 'agency' WHERE plan_id = 'scale';

-- Remove plans we're replacing (scale -> agency rename via delete+insert)
DELETE FROM public.plans WHERE id = 'scale';

-- Upsert new plan definitions
INSERT INTO public.plans (id, name, monthly_price_cents, annual_price_cents, max_inboxes, max_leads, max_emails_per_month, ai_credits, active_campaigns_limit, features, sort_order, description, is_public)
VALUES
  ('starter', 'Starter', 2500, 24000, 1, 500, 2500, 1500,  1,
    '["1 inbox", "1 active campaign", "500 leads/mo", "2,500 emails/mo", "Full AI agent", "Email warmup", "Reply detection"]'::jsonb,
    1, 'For solo founders starting cold outreach.', true),
  ('growth', 'Growth', 4700, 45120, 3, 1000, 5000, 5000, 5,
    '["3 inboxes", "5 active campaigns", "1,000 leads/mo", "5,000 emails/mo", "Full AI agent", "Email warmup", "Reply detection + triage", "A/B testing"]'::jsonb,
    2, 'For active outbound teams scaling outreach.', true),
  ('agency', 'Agency', 12900, 123840, 10, 5000, 25000, 15000, NULL,
    '["10 inboxes", "Unlimited active campaigns", "5,000 leads/mo", "25,000 emails/mo", "Full AI agent", "Email warmup", "Reply detection + triage", "A/B testing", "Priority support", "API access"]'::jsonb,
    3, 'For agencies and high-volume outreach teams.', true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  monthly_price_cents = EXCLUDED.monthly_price_cents,
  annual_price_cents = EXCLUDED.annual_price_cents,
  max_inboxes = EXCLUDED.max_inboxes,
  max_leads = EXCLUDED.max_leads,
  max_emails_per_month = EXCLUDED.max_emails_per_month,
  ai_credits = EXCLUDED.ai_credits,
  active_campaigns_limit = EXCLUDED.active_campaigns_limit,
  features = EXCLUDED.features,
  sort_order = EXCLUDED.sort_order,
  description = EXCLUDED.description,
  is_public = EXCLUDED.is_public,
  paddle_price_monthly_id = NULL,
  paddle_price_yearly_id = NULL;