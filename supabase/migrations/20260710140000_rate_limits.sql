-- ============ RATE LIMITS ============
-- Lightweight, atomic, DB-backed rate limiter for public/unauthenticated
-- endpoints (e.g. the contact form) where Supabase Auth's built-in limits don't
-- apply. One row per limiter key (e.g. "contact:<ip>"); a fixed window resets
-- when it expires.
--
-- Only the service role touches this table (via the SECURITY DEFINER function
-- below), so RLS is enabled with NO policies — clients cannot read or write it.

CREATE TABLE public.rate_limits (
  key TEXT PRIMARY KEY,
  count INT NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Atomically record a hit and return whether it is allowed (under the limit).
-- Uses a row lock (FOR UPDATE) so concurrent requests can't race past the cap.
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key TEXT,
  p_max INT,
  p_window_seconds INT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.rate_limits%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.rate_limits WHERE key = p_key FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.rate_limits(key, count, window_start) VALUES (p_key, 1, now());
    RETURN TRUE;
  END IF;

  -- Window expired → reset.
  IF v_row.window_start < now() - make_interval(secs => p_window_seconds) THEN
    UPDATE public.rate_limits SET count = 1, window_start = now() WHERE key = p_key;
    RETURN TRUE;
  END IF;

  -- Within window and at/over the cap → deny.
  IF v_row.count >= p_max THEN
    RETURN FALSE;
  END IF;

  UPDATE public.rate_limits SET count = count + 1 WHERE key = p_key;
  RETURN TRUE;
END;
$$;

-- Only the service role (used by server-side code) may call this.
REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
