
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS agent_managed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS agent_brief jsonb;

CREATE TABLE IF NOT EXISTS public.agent_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  campaign_id uuid,
  status text NOT NULL DEFAULT 'gathering' CHECK (status IN ('gathering','proposed','committed')),
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  brief jsonb NOT NULL DEFAULT '{}'::jsonb,
  proposal jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agent_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own agent_sessions all" ON public.agent_sessions;
CREATE POLICY "own agent_sessions all" ON public.agent_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS touch_agent_sessions ON public.agent_sessions;
CREATE TRIGGER touch_agent_sessions BEFORE UPDATE ON public.agent_sessions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.reply_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  campaign_id uuid,
  lead_id uuid,
  email_id uuid,
  category text NOT NULL CHECK (category IN ('interested','not_interested','question','ooo','unsubscribe','other')),
  confidence numeric(3,2) NOT NULL DEFAULT 0.5,
  inbound_subject text,
  inbound_body text,
  draft_subject text,
  draft_body text,
  reasoning text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','sent','dismissed','edited')),
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

ALTER TABLE public.reply_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own reply_drafts all" ON public.reply_drafts;
CREATE POLICY "own reply_drafts all" ON public.reply_drafts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_reply_drafts_status ON public.reply_drafts(user_id, status);
CREATE INDEX IF NOT EXISTS idx_reply_drafts_campaign ON public.reply_drafts(campaign_id);
