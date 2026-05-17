import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Reports which third-party integrations are configured on the server
 * (presence of API keys, not their values). Used by Settings → Integrations
 * to show connected/not-configured status.
 */
export type IntegrationStatus = {
  reoon: boolean;
  jina: boolean;
  gmail_oauth: boolean;
  lovable_ai: boolean;
};

export const getIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<IntegrationStatus> => {
    return {
      reoon: Boolean(process.env.REOON_API_KEY?.trim()),
      jina: Boolean(process.env.JINA_API_KEY?.trim()),
      gmail_oauth: Boolean(
        process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
          process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim(),
      ),
      lovable_ai: Boolean(process.env.LOVABLE_API_KEY?.trim()),
    };
  });
