
-- =========================================================================
-- 1. Extend `leads` with verification, enrichment, AI verdict, approval flags
-- =========================================================================
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS reoon_status TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS enrichment JSONB,
  ADD COLUMN IF NOT EXISTS enriched_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_verdict TEXT,
  ADD COLUMN IF NOT EXISTS verdict_reason TEXT,
  ADD COLUMN IF NOT EXISTS verdict_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS excluded BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_leads_campaign_status ON public.leads(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_leads_campaign_verdict ON public.leads(campaign_id, ai_verdict);

-- =========================================================================
-- 2. mailbox_health_log — daily snapshot per inbox
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.mailbox_health_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  inbox_id UUID NOT NULL,
  date DATE NOT NULL,
  sent_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  bounced_count INTEGER NOT NULL DEFAULT 0,
  replied_count INTEGER NOT NULL DEFAULT 0,
  spam_count INTEGER NOT NULL DEFAULT 0,
  bounce_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  reply_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  spam_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  health_score INTEGER NOT NULL DEFAULT 100,
  effective_daily_limit INTEGER NOT NULL DEFAULT 50,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (inbox_id, date)
);

ALTER TABLE public.mailbox_health_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own mailbox_health_log all"
  ON public.mailbox_health_log FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_mhl_inbox_date ON public.mailbox_health_log(inbox_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_mhl_user_date ON public.mailbox_health_log(user_id, date DESC);

CREATE TRIGGER trg_mhl_touch_updated_at
  BEFORE UPDATE ON public.mailbox_health_log
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- 3. inbound_replies — raw incoming replies + AI classification
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.inbound_replies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  email_id UUID,           -- references public.emails.id (outbound that was replied to)
  lead_id UUID,            -- references public.leads.id
  campaign_id UUID,        -- references public.campaigns.id
  inbox_id UUID,           -- references public.inboxes.id (which inbox received it)
  message_id TEXT,         -- inbound Message-ID header
  in_reply_to TEXT,        -- In-Reply-To header
  thread_id TEXT,          -- Gmail thread ID or IMAP thread reference
  from_email TEXT NOT NULL,
  from_name TEXT,
  subject TEXT,
  raw_body TEXT,
  snippet TEXT,
  classification TEXT,     -- positive | negative | out_of_office | unsubscribe | auto_reply | other
  classification_reason TEXT,
  classified_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.inbound_replies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own inbound_replies all"
  ON public.inbound_replies FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_inbound_replies_user_received ON public.inbound_replies(user_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbound_replies_email_id ON public.inbound_replies(email_id);
CREATE INDEX IF NOT EXISTS idx_inbound_replies_lead_id ON public.inbound_replies(lead_id);
CREATE INDEX IF NOT EXISTS idx_inbound_replies_classification ON public.inbound_replies(user_id, classification);
CREATE INDEX IF NOT EXISTS idx_inbound_replies_message_id ON public.inbound_replies(message_id);

CREATE TRIGGER trg_inbound_replies_touch_updated_at
  BEFORE UPDATE ON public.inbound_replies
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- 4. campaign_reports — PDF report metadata
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.campaign_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  campaign_id UUID NOT NULL,
  storage_path TEXT NOT NULL,           -- path in `campaign-reports` bucket
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.campaign_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own campaign_reports all"
  ON public.campaign_reports FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_campaign_reports_campaign ON public.campaign_reports(campaign_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_campaign_reports_user ON public.campaign_reports(user_id, generated_at DESC);

CREATE TRIGGER trg_campaign_reports_touch_updated_at
  BEFORE UPDATE ON public.campaign_reports
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =========================================================================
-- 5. Private storage bucket: campaign-reports
-- =========================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('campaign-reports', 'campaign-reports', FALSE)
ON CONFLICT (id) DO NOTHING;

-- Files live under <user_id>/<filename> — owner-only access
CREATE POLICY "own campaign-reports select"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'campaign-reports'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "own campaign-reports insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'campaign-reports'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "own campaign-reports update"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'campaign-reports'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "own campaign-reports delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'campaign-reports'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
