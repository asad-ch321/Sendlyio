
-- notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  severity text NOT NULL DEFAULT 'info',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id) WHERE read_at IS NULL;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own notifications select" ON public.notifications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "own notifications update" ON public.notifications
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own notifications delete" ON public.notifications
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

-- admin_broadcasts
CREATE TABLE public.admin_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  severity text NOT NULL DEFAULT 'info',
  target_type text NOT NULL CHECK (target_type IN ('all','user','plan')),
  target_value text,
  recipients_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_broadcasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins read broadcasts" ON public.admin_broadcasts
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));

-- RPC
CREATE OR REPLACE FUNCTION public.send_admin_broadcast(
  _title text,
  _body text,
  _link text,
  _severity text,
  _target_type text,
  _target_value text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_count integer := 0;
  v_broadcast_id uuid;
BEGIN
  IF NOT has_role(v_admin, 'admin') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_admin');
  END IF;

  IF _target_type NOT IN ('all','user','plan') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_target');
  END IF;

  IF coalesce(trim(_title), '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'title_required');
  END IF;

  INSERT INTO public.admin_broadcasts (created_by, title, body, link, severity, target_type, target_value)
  VALUES (v_admin, _title, _body, _link, coalesce(_severity, 'info'), _target_type, _target_value)
  RETURNING id INTO v_broadcast_id;

  IF _target_type = 'all' THEN
    INSERT INTO public.notifications (user_id, type, title, body, link, severity)
    SELECT p.id, 'admin_broadcast', _title, _body, _link, coalesce(_severity,'info')
    FROM public.profiles p;
    GET DIAGNOSTICS v_count = ROW_COUNT;
  ELSIF _target_type = 'user' THEN
    INSERT INTO public.notifications (user_id, type, title, body, link, severity)
    VALUES (_target_value::uuid, 'admin_broadcast', _title, _body, _link, coalesce(_severity,'info'));
    v_count := 1;
  ELSIF _target_type = 'plan' THEN
    INSERT INTO public.notifications (user_id, type, title, body, link, severity)
    SELECT s.user_id, 'admin_broadcast', _title, _body, _link, coalesce(_severity,'info')
    FROM public.subscriptions s
    WHERE s.plan_id = _target_value;
    GET DIAGNOSTICS v_count = ROW_COUNT;
  END IF;

  UPDATE public.admin_broadcasts SET recipients_count = v_count WHERE id = v_broadcast_id;

  RETURN jsonb_build_object('ok', true, 'broadcast_id', v_broadcast_id, 'recipients_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.send_admin_broadcast(text,text,text,text,text,text) FROM public;
GRANT EXECUTE ON FUNCTION public.send_admin_broadcast(text,text,text,text,text,text) TO authenticated;
