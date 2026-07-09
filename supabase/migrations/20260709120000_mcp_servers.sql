-- ============ MCP SERVERS ============
-- Per-user custom MCP (Model Context Protocol) server connections. A user can
-- add multiple REMOTE MCP servers (HTTP/streamable) that the campaign
-- strategist agent may call as tools during campaign setup.
--
-- Only remote (URL-based) servers are supported — the app runs serverless and
-- cannot spawn local/stdio MCP servers. The optional auth token is AES-256-GCM
-- encrypted with the server-only key; the token is set/updated through a server
-- function that encrypts it, and is never selected client-side.

CREATE TABLE public.mcp_servers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  auth_token_encrypted TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  -- Cached discovery from the last successful connection.
  tools JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'unchecked',
  last_error TEXT,
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX mcp_servers_user_idx ON public.mcp_servers(user_id);

ALTER TABLE public.mcp_servers ENABLE ROW LEVEL SECURITY;

-- Users manage their own servers (mirrors the inboxes pattern). The auth token
-- is encrypted in the server function before insert/update.
CREATE POLICY "own mcp servers" ON public.mcp_servers
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER mcp_servers_touch BEFORE UPDATE ON public.mcp_servers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
