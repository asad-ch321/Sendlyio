import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const RedeemInput = z.object({ code: z.string().min(4).max(64) });

export type RedeemResult =
  | { ok: true; creditsAdded: number; balance: number }
  | { ok: false; reason: "used" | "invalid" | "error" };

/**
 * Redeem an AppSumo code for the logged-in user.
 * Each code grants a monthly entitlement (150 credits/mo + 1 inbox), stackable.
 * The actual claim is atomic inside `redeem_appsumo_code` (service-role only).
 */
export const redeemAppsumoCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => RedeemInput.parse(d))
  .handler(async ({ data, context }): Promise<RedeemResult> => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: result, error } = await (supabaseAdmin.rpc as any)("redeem_appsumo_code", {
      p_user: userId,
      p_code: data.code,
    });
    if (error) {
      console.error("[appsumo] redeem rpc", error);
      return { ok: false, reason: "error" };
    }

    if (result === "ok") {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("credits_balance")
        .eq("id", userId)
        .maybeSingle();
      return {
        ok: true,
        creditsAdded: 150,
        balance: ((prof?.credits_balance as number | undefined) ?? 0),
      };
    }
    if (result === "used") return { ok: false, reason: "used" };
    return { ok: false, reason: "invalid" };
  });
