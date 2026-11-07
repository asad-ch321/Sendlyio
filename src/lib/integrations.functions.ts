import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Reports which third-party integrations are configured on the server
 * (presence of API keys, not their values). Used by Settings → Integrations
 * to show connected/not-configured status.
 */
export type IntegrationStatus = {
  reoon: boolean;
  tinyfish: boolean;
  gateway: boolean;
};

export const getIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<IntegrationStatus> => {
    return {
      reoon: Boolean(process.env.REOON_API_KEY?.trim()),
      tinyfish: Boolean(process.env.TINYFISH_API_KEY?.trim()),
      gateway: Boolean(process.env.AI_GATEWAY_API_KEY?.trim()),
    };
  });
