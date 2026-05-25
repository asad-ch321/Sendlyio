
-- 1) Realtime: restrict subscriptions to user-scoped topic "notifications:{user_id}"
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users can subscribe to own notifications topic" ON realtime.messages;
CREATE POLICY "users can subscribe to own notifications topic"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  realtime.topic() = 'notifications:' || auth.uid()::text
);

-- 2) user_roles: explicit deny for client writes (only service role can write)
DROP POLICY IF EXISTS "no client insert on user_roles" ON public.user_roles;
CREATE POLICY "no client insert on user_roles"
ON public.user_roles
AS RESTRICTIVE
FOR INSERT
TO anon, authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "no client update on user_roles" ON public.user_roles;
CREATE POLICY "no client update on user_roles"
ON public.user_roles
AS RESTRICTIVE
FOR UPDATE
TO anon, authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "no client delete on user_roles" ON public.user_roles;
CREATE POLICY "no client delete on user_roles"
ON public.user_roles
AS RESTRICTIVE
FOR DELETE
TO anon, authenticated
USING (false);
