
-- 1. Insert Beta plan
INSERT INTO public.plans (id, name, description, monthly_price_cents, annual_price_cents, max_inboxes, max_leads, max_emails_per_month, ai_credits, features, sort_order, is_public)
VALUES (
  'beta',
  'Beta — Founding Member',
  'Limited to 20 founding members. Price locked forever.',
  1500,
  0,
  1,
  500,
  2500,
  1500,
  '["Full platform access","Price locked forever ($15/mo)","Founding Member status","Direct founder support","Limited to 20 members"]'::jsonb,
  -1,
  true
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  monthly_price_cents = EXCLUDED.monthly_price_cents,
  features = EXCLUDED.features,
  sort_order = EXCLUDED.sort_order,
  is_public = EXCLUDED.is_public;

-- 2. beta_signups table
CREATE TABLE IF NOT EXISTS public.beta_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','active','refunded')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.beta_signups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own beta_signups select" ON public.beta_signups
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "admins read all beta_signups" ON public.beta_signups
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- No direct INSERT/UPDATE/DELETE policies — writes only via SECURITY DEFINER function below.

-- 3. Public spots-remaining function
CREATE OR REPLACE FUNCTION public.beta_spots_remaining()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT GREATEST(0, 20 - (SELECT count(*)::int FROM public.beta_signups WHERE status IN ('reserved','active')));
$$;

GRANT EXECUTE ON FUNCTION public.beta_spots_remaining() TO anon, authenticated;

-- 4. Reserve-spot function (atomic, prevents overselling)
CREATE OR REPLACE FUNCTION public.reserve_beta_spot()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text;
  v_taken int;
  v_existing public.beta_signups;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  SELECT * INTO v_existing FROM public.beta_signups WHERE user_id = v_user_id;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'status', v_existing.status);
  END IF;

  -- Lock relevant rows to make count + insert atomic
  PERFORM 1 FROM public.beta_signups WHERE status IN ('reserved','active') FOR UPDATE;
  SELECT count(*) INTO v_taken FROM public.beta_signups WHERE status IN ('reserved','active');
  IF v_taken >= 20 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'sold_out');
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_user_id;

  INSERT INTO public.beta_signups (user_id, email, status)
  VALUES (v_user_id, COALESCE(v_email, ''), 'reserved');

  -- Also flip their subscription to beta plan
  UPDATE public.subscriptions
  SET plan_id = 'beta', status = 'active', billing_cycle = 'monthly', updated_at = now()
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object('ok', true, 'already', false, 'status', 'reserved');
END;
$$;

GRANT EXECUTE ON FUNCTION public.reserve_beta_spot() TO authenticated;
