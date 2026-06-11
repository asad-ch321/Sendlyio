
CREATE TABLE public.roadmap_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('integration','feature')),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 200),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 4000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','duplicate')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX roadmap_requests_user_idx ON public.roadmap_requests(user_id);
CREATE INDEX roadmap_requests_status_idx ON public.roadmap_requests(status, created_at DESC);

GRANT SELECT, INSERT ON public.roadmap_requests TO authenticated;
GRANT ALL ON public.roadmap_requests TO service_role;

ALTER TABLE public.roadmap_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own requests select" ON public.roadmap_requests
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "own requests insert" ON public.roadmap_requests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "admin update requests" ON public.roadmap_requests
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admin delete requests" ON public.roadmap_requests
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER roadmap_requests_touch
  BEFORE UPDATE ON public.roadmap_requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
