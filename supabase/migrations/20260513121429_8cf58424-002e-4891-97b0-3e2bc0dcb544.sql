
CREATE TABLE public.roadmap_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','shipped')),
  target_quarter TEXT,
  vote_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.roadmap_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated read roadmap_items"
  ON public.roadmap_items FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "admin insert roadmap_items"
  ON public.roadmap_items FOR INSERT
  TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admin update roadmap_items"
  ON public.roadmap_items FOR UPDATE
  TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admin delete roadmap_items"
  ON public.roadmap_items FOR DELETE
  TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER roadmap_items_touch
  BEFORE UPDATE ON public.roadmap_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.roadmap_votes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  roadmap_item_id UUID NOT NULL REFERENCES public.roadmap_items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (roadmap_item_id, user_id)
);

ALTER TABLE public.roadmap_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own votes select"
  ON public.roadmap_votes FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "own votes insert"
  ON public.roadmap_votes FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own votes delete"
  ON public.roadmap_votes FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX idx_roadmap_votes_item ON public.roadmap_votes(roadmap_item_id);
CREATE INDEX idx_roadmap_votes_user ON public.roadmap_votes(user_id);

CREATE OR REPLACE FUNCTION public.update_roadmap_vote_count()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.roadmap_items SET vote_count = vote_count + 1 WHERE id = NEW.roadmap_item_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.roadmap_items SET vote_count = GREATEST(vote_count - 1, 0) WHERE id = OLD.roadmap_item_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER roadmap_votes_count_ins
  AFTER INSERT ON public.roadmap_votes
  FOR EACH ROW EXECUTE FUNCTION public.update_roadmap_vote_count();

CREATE TRIGGER roadmap_votes_count_del
  AFTER DELETE ON public.roadmap_votes
  FOR EACH ROW EXECUTE FUNCTION public.update_roadmap_vote_count();
