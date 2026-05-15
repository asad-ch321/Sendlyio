
CREATE TABLE public.suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL,
  reason text NOT NULL DEFAULT 'unsubscribe',
  campaign_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, email)
);
CREATE INDEX suppressions_user_email_idx ON public.suppressions (user_id, lower(email));

ALTER TABLE public.suppressions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own suppressions all" ON public.suppressions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.unsubscribe_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL,
  lead_id uuid,
  campaign_id uuid,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.unsubscribe_tokens ENABLE ROW LEVEL SECURITY;
-- No user policies: only service role (server route) can read/insert.
