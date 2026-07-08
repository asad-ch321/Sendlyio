-- ============ HUBSPOT CONNECTIONS ============
-- Per-user HubSpot CRM connection via OAuth 2.0. One row per user.
--
-- HubSpot access tokens expire (~30 min), so we store the refresh token and
-- refresh on demand server-side. Both tokens are AES-256-GCM encrypted with the
-- server-only key (shared oauth-crypto). Rows are written only by the service
-- role (OAuth callback + token refresh), so there is NO client INSERT policy and
-- clients never receive the token columns.

CREATE TABLE public.hubspot_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  portal_id TEXT,
  scope TEXT,
  access_token_encrypted TEXT NOT NULL,
  refresh_token_encrypted TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  -- Reply categories that trigger a contact push (interested, question, ...).
  sync_categories JSONB NOT NULL DEFAULT '["interested"]'::jsonb,
  -- Create a Deal (in the default pipeline) when an interested reply syncs.
  create_deals BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.hubspot_connections ENABLE ROW LEVEL SECURITY;

-- Users can read their own row (needed for status/prefs). Token columns are
-- opaque ciphertext, but the app never selects them client-side anyway.
CREATE POLICY "own hubspot select" ON public.hubspot_connections
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "own hubspot update" ON public.hubspot_connections
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own hubspot delete" ON public.hubspot_connections
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "no client insert on hubspot_connections" ON public.hubspot_connections
  AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);

CREATE TRIGGER hubspot_connections_touch BEFORE UPDATE ON public.hubspot_connections
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
