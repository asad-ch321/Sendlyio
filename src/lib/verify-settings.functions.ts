import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CampaignIdInput = z.object({ campaignId: z.string().uuid() });

const UpdateSettingsInput = z.object({
  campaignId: z.string().uuid(),
  block_risky_sends: z.boolean().optional(),
  require_verification: z.boolean().optional(),
  auto_verify_on_import: z.boolean().optional(),
  default_enable_enrichment: z.boolean().optional(),
});

export type VerificationSettings = {
  block_risky_sends: boolean;
  require_verification: boolean;
  auto_verify_on_import: boolean;
  default_enable_enrichment: boolean;
};

export const getVerificationSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CampaignIdInput.parse(d))
  .handler(async ({ data, context }): Promise<VerificationSettings> => {
    const { supabase, userId } = context;
    const { data: camp, error } = await supabase
      .from("campaigns")
      .select(
        "block_risky_sends, require_verification, auto_verify_on_import, default_enable_enrichment",
      )
      .eq("id", data.campaignId)
      .eq("user_id", userId)
      .single();
    if (error || !camp) throw new Error("Campaign not found");
    return {
      block_risky_sends: camp.block_risky_sends ?? false,
      require_verification: camp.require_verification ?? false,
      auto_verify_on_import: camp.auto_verify_on_import ?? true,
      default_enable_enrichment: camp.default_enable_enrichment ?? true,
    };
  });

export const updateVerificationSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => UpdateSettingsInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const patch: {
      block_risky_sends?: boolean;
      require_verification?: boolean;
      auto_verify_on_import?: boolean;
      default_enable_enrichment?: boolean;
    } = {};
    if (data.block_risky_sends !== undefined)
      patch.block_risky_sends = data.block_risky_sends;
    if (data.require_verification !== undefined)
      patch.require_verification = data.require_verification;
    if (data.auto_verify_on_import !== undefined)
      patch.auto_verify_on_import = data.auto_verify_on_import;
    if (data.default_enable_enrichment !== undefined)
      patch.default_enable_enrichment = data.default_enable_enrichment;

    if (Object.keys(patch).length === 0) return { ok: true };

    const { error } = await supabase
      .from("campaigns")
      .update(patch)
      .eq("id", data.campaignId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
