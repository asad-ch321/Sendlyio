DROP FUNCTION IF EXISTS public.reserve_beta_spot();
DROP FUNCTION IF EXISTS public.beta_spots_remaining();
DROP TABLE IF EXISTS public.beta_signups CASCADE;
DELETE FROM public.plans WHERE id = 'beta';