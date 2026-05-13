
ALTER TABLE public.inboxes
  ADD COLUMN IF NOT EXISTS warmup_provider text,
  ADD COLUMN IF NOT EXISTS warmup_external_id text,
  ADD COLUMN IF NOT EXISTS warmup_status text NOT NULL DEFAULT 'inactive',
  ADD COLUMN IF NOT EXISTS warmup_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS warmup_daily_target int NOT NULL DEFAULT 40,
  ADD COLUMN IF NOT EXISTS warmup_current_volume int NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS warmup_reputation_score int,
  ADD COLUMN IF NOT EXISTS warmup_last_sync_at timestamptz;

CREATE TABLE IF NOT EXISTS public.warmup_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inbox_id uuid NOT NULL REFERENCES public.inboxes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  date date NOT NULL,
  sent int NOT NULL DEFAULT 0,
  received int NOT NULL DEFAULT 0,
  landed_inbox int NOT NULL DEFAULT 0,
  landed_spam int NOT NULL DEFAULT 0,
  saved_from_spam int NOT NULL DEFAULT 0,
  reputation_score int,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (inbox_id, date)
);

CREATE INDEX IF NOT EXISTS idx_warmup_stats_inbox_date ON public.warmup_stats(inbox_id, date DESC);

ALTER TABLE public.warmup_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own warmup_stats select" ON public.warmup_stats
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "own warmup_stats insert" ON public.warmup_stats
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own warmup_stats update" ON public.warmup_stats
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "own warmup_stats delete" ON public.warmup_stats
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
