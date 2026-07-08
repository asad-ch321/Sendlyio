-- ============ SLACK CONNECTIONS ============
-- Per-user Slack workspace connection created via Slack OAuth v2
-- (scope: incoming-webhook). One row per user.
--
-- Security:
--   * webhook_url_encrypted is AES-256-GCM encrypted (server-only key); the
--     plaintext webhook URL is never stored or returned to the client.
--   * Rows are created/updated only by the service role in the OAuth callback,
--     so there is NO client INSERT policy.
--   * Users may read their own row, toggle prefs (enabled/events), and disconnect.

CREATE TABLE public.slack_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  team_id TEXT,
  team_name TEXT,
  channel_id TEXT,
  channel_name TEXT,
  authed_user_id TEXT,
  scope TEXT,
  webhook_url_encrypted TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  events JSONB NOT NULL DEFAULT '["reply","inbox_health","billing"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.slack_connections ENABLE ROW LEVEL SECURITY;

-- Users can read their own connection metadata.
CREATE POLICY "own slack select" ON public.slack_connections
  FOR SELECT USING (auth.uid() = user_id);

-- Users can toggle enabled/events on their own row.
CREATE POLICY "own slack update" ON public.slack_connections
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Users can disconnect (delete their own row).
CREATE POLICY "own slack delete" ON public.slack_connections
  FOR DELETE USING (auth.uid() = user_id);

-- Defense in depth: explicitly deny client inserts (service role bypasses RLS).
CREATE POLICY "no client insert on slack_connections" ON public.slack_connections
  AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);

CREATE TRIGGER slack_connections_touch BEFORE UPDATE ON public.slack_connections
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
