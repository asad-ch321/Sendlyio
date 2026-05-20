
-- Settings (single row)
CREATE TABLE public.referral_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  commission_rate NUMERIC NOT NULL DEFAULT 0.30,
  duration_months INTEGER NOT NULL DEFAULT 12,
  cookie_days INTEGER NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT singleton CHECK (id = 1)
);
INSERT INTO public.referral_settings (id) VALUES (1);
ALTER TABLE public.referral_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone reads referral_settings" ON public.referral_settings FOR SELECT USING (true);
CREATE POLICY "admins update referral_settings" ON public.referral_settings FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- Codes
CREATE TABLE public.referral_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_referral_codes_code ON public.referral_codes(code);
ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own code" ON public.referral_codes FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "admins read all codes" ON public.referral_codes FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- Clicks (no RLS write — service role only inserts)
CREATE TABLE public.referral_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL,
  ip_hash TEXT,
  user_agent TEXT,
  referrer_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_referral_clicks_code ON public.referral_clicks(code);
CREATE INDEX idx_referral_clicks_created ON public.referral_clicks(created_at);
ALTER TABLE public.referral_clicks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read clicks" ON public.referral_clicks FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "referrer reads own clicks" ON public.referral_clicks FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.referral_codes c WHERE c.code = referral_clicks.code AND c.user_id = auth.uid())
);

-- Referrals
CREATE TABLE public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id UUID NOT NULL,
  referred_user_id UUID NOT NULL UNIQUE,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'signup' CHECK (status IN ('signup','paid','churned')),
  signed_up_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_referrals_referrer ON public.referrals(referrer_user_id);
CREATE INDEX idx_referrals_status ON public.referrals(status);
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "referrer reads own referrals" ON public.referrals FOR SELECT TO authenticated USING (auth.uid() = referrer_user_id);
CREATE POLICY "admins all referrals" ON public.referrals FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Commissions
CREATE TABLE public.referral_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id UUID NOT NULL,
  referred_user_id UUID NOT NULL,
  amount_cents INTEGER NOT NULL,
  period_month INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','void')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_referral_commissions_referrer ON public.referral_commissions(referrer_user_id);
ALTER TABLE public.referral_commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "referrer reads own commissions" ON public.referral_commissions FOR SELECT TO authenticated USING (auth.uid() = referrer_user_id);
CREATE POLICY "admins all commissions" ON public.referral_commissions FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Payouts
CREATE TABLE public.referral_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id UUID NOT NULL,
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('pending','paid')),
  note TEXT,
  paid_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_referral_payouts_referrer ON public.referral_payouts(referrer_user_id);
ALTER TABLE public.referral_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "referrer reads own payouts" ON public.referral_payouts FOR SELECT TO authenticated USING (auth.uid() = referrer_user_id);
CREATE POLICY "admins all payouts" ON public.referral_payouts FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Update handle_new_user to capture ref_code from signup metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ref_code TEXT;
  v_referrer UUID;
BEGIN
  INSERT INTO public.profiles (id, email) VALUES (NEW.id, NEW.email);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');

  v_ref_code := NEW.raw_user_meta_data->>'ref_code';
  IF v_ref_code IS NOT NULL AND length(v_ref_code) > 0 THEN
    SELECT user_id INTO v_referrer FROM public.referral_codes WHERE code = v_ref_code;
    IF v_referrer IS NOT NULL AND v_referrer <> NEW.id THEN
      INSERT INTO public.referrals (referrer_user_id, referred_user_id, code, status)
      VALUES (v_referrer, NEW.id, v_ref_code, 'signup')
      ON CONFLICT (referred_user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END $function$;
