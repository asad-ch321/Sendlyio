-- ============ CALENDLY CONNECTIONS ============
-- Per-user Calendly connection via OAuth 2.0. One row per user.
--
-- On connect we register a Calendly webhook subscription (invitee.created /
-- invitee.canceled) scoped to the user, so bookings stream into Sendlyio and
-- mark the matching lead as "meeting booked". Access tokens expire (~2h) so we
-- store the refresh token and refresh on demand. Tokens + the webhook signing
-- key are AES-256-GCM encrypted with the server-only key. Rows are written only
-- by the service role (OAuth callback / webhook), so there is NO client INSERT.

CREATE TABLE public.calendly_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  owner_uri TEXT,
  organization_uri TEXT,
  webhook_uri TEXT,
  signing_key_encrypted TEXT,
  access_token_encrypted TEXT NOT NULL,
  refresh_token_encrypted TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.calendly_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own calendly select" ON public.calendly_connections
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "own calendly update" ON public.calendly_connections
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own calendly delete" ON public.calendly_connections
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "no client insert on calendly_connections" ON public.calendly_connections
  AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);

CREATE TRIGGER calendly_connections_touch BEFORE UPDATE ON public.calendly_connections
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Fast lookup from the webhook receiver, which identifies the connection by the
-- Calendly organization URI carried in the event payload.
CREATE INDEX calendly_connections_org_idx ON public.calendly_connections(organization_uri);
