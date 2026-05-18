
CREATE TABLE IF NOT EXISTS public.warmup_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  sender_inbox_id uuid NOT NULL,
  sender_user_id uuid NOT NULL,
  recipient_inbox_id uuid NOT NULL,
  recipient_user_id uuid NOT NULL,
  subject text,
  message_id text,
  status text NOT NULL DEFAULT 'sent',
  landed text,
  rescued_from_spam boolean NOT NULL DEFAULT false,
  sent_at timestamptz NOT NULL DEFAULT now(),
  detected_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS warmup_messages_sender_idx ON public.warmup_messages (sender_inbox_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS warmup_messages_recipient_idx ON public.warmup_messages (recipient_inbox_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS warmup_messages_token_idx ON public.warmup_messages (token);
CREATE INDEX IF NOT EXISTS warmup_messages_pending_idx ON public.warmup_messages (status, sent_at) WHERE status = 'sent';

ALTER TABLE public.warmup_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own warmup_messages select"
  ON public.warmup_messages FOR SELECT
  TO authenticated
  USING (auth.uid() = sender_user_id OR auth.uid() = recipient_user_id);
