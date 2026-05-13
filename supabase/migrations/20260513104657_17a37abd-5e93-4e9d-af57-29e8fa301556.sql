
-- Extend inboxes table
ALTER TABLE public.inboxes
  ADD COLUMN IF NOT EXISTS smtp_host text,
  ADD COLUMN IF NOT EXISTS smtp_port integer,
  ADD COLUMN IF NOT EXISTS smtp_user text,
  ADD COLUMN IF NOT EXISTS smtp_password_encrypted text,
  ADD COLUMN IF NOT EXISTS smtp_secure boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS imap_host text,
  ADD COLUMN IF NOT EXISTS imap_port integer,
  ADD COLUMN IF NOT EXISTS imap_user text,
  ADD COLUMN IF NOT EXISTS imap_password_encrypted text,
  ADD COLUMN IF NOT EXISTS imap_secure boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS sent_today integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_reset_date date NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS last_sync_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_error text;

-- Encrypt existing oauth columns naming alignment (rename if plain columns exist)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='inboxes' AND column_name='oauth_refresh_token') THEN
    ALTER TABLE public.inboxes RENAME COLUMN oauth_refresh_token TO oauth_refresh_token_encrypted;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='inboxes' AND column_name='oauth_access_token') THEN
    ALTER TABLE public.inboxes RENAME COLUMN oauth_access_token TO oauth_access_token_encrypted;
  END IF;
END $$;

-- Extend emails table
ALTER TABLE public.emails
  ADD COLUMN IF NOT EXISTS tracking_token text UNIQUE,
  ADD COLUMN IF NOT EXISTS open_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS click_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS clicked_at timestamptz,
  ADD COLUMN IF NOT EXISTS error_message text,
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_emails_status ON public.emails(status);
CREATE INDEX IF NOT EXISTS idx_emails_campaign ON public.emails(campaign_id);
CREATE INDEX IF NOT EXISTS idx_emails_lead ON public.emails(lead_id);
CREATE INDEX IF NOT EXISTS idx_emails_tracking ON public.emails(tracking_token);

-- email_events table for tracking analytics
CREATE TABLE IF NOT EXISTS public.email_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('open','click','reply','bounce','complaint')),
  metadata jsonb DEFAULT '{}'::jsonb,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own email_events select" ON public.email_events;
CREATE POLICY "own email_events select" ON public.email_events
  FOR SELECT USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_email_events_email ON public.email_events(email_id);
CREATE INDEX IF NOT EXISTS idx_email_events_user_type ON public.email_events(user_id, event_type);

-- Helper function: increment counter with auto-reset at midnight UTC
CREATE OR REPLACE FUNCTION public.increment_inbox_send_count(_inbox_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.inboxes
  SET
    sent_today = CASE WHEN last_reset_date < CURRENT_DATE THEN 1 ELSE sent_today + 1 END,
    last_reset_date = CURRENT_DATE,
    updated_at = now()
  WHERE id = _inbox_id;
END;
$$;

-- Touch updated_at triggers
DROP TRIGGER IF EXISTS touch_inboxes ON public.inboxes;
CREATE TRIGGER touch_inboxes BEFORE UPDATE ON public.inboxes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS touch_campaigns ON public.campaigns;
CREATE TRIGGER touch_campaigns BEFORE UPDATE ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS touch_sequences ON public.sequences;
CREATE TRIGGER touch_sequences BEFORE UPDATE ON public.sequences
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
