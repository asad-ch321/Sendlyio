DROP POLICY IF EXISTS "own subscription insert" ON public.subscriptions;
DROP POLICY IF EXISTS "own subscription update" ON public.subscriptions;

-- Explicitly deny client INSERT/UPDATE/DELETE; only service_role (bypasses RLS) may write.
CREATE POLICY "deny client insert on subscriptions"
  ON public.subscriptions AS RESTRICTIVE FOR INSERT TO authenticated, anon
  WITH CHECK (false);
CREATE POLICY "deny client update on subscriptions"
  ON public.subscriptions AS RESTRICTIVE FOR UPDATE TO authenticated, anon
  USING (false) WITH CHECK (false);
CREATE POLICY "deny client delete on subscriptions"
  ON public.subscriptions AS RESTRICTIVE FOR DELETE TO authenticated, anon
  USING (false);