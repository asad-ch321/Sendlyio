-- 1) Drop referrer-facing SELECT policies that leak referred_user_id
DROP POLICY IF EXISTS "referrer reads own referrals" ON public.referrals;
DROP POLICY IF EXISTS "referrer reads own commissions" ON public.referral_commissions;
DROP POLICY IF EXISTS "referrer reads own payouts" ON public.referral_payouts;
DROP POLICY IF EXISTS "referrer reads own clicks" ON public.referral_clicks;

-- 2) Lock down SECURITY DEFINER functions (anon + authenticated)
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_inbox_send_count(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_roadmap_vote_count() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;

-- 3) Explicit deny-all on webhook_events (service-role only by intent)
CREATE POLICY "deny all client access" ON public.webhook_events
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);