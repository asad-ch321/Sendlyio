ALTER TABLE public.inboxes
  ADD COLUMN IF NOT EXISTS connected_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS daily_limit_override boolean NOT NULL DEFAULT false;

UPDATE public.inboxes SET connected_at = created_at WHERE connected_at > created_at;