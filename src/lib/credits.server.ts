/**
 * Credit wallet helpers — server only.
 *
 * The credit balance lives on `profiles.credits_balance` and every movement is
 * recorded in `credit_ledger`. All mutations go through the SECURITY DEFINER
 * Postgres functions `spend_credits` / `grant_credits` (service_role only), so
 * we always call them with the admin client.
 *
 * Model: 1 credit = 1 contact. A contact is billed once, at verify/import time
 * (see `leads.credit_charged`). Top-ups, monthly plan grants and AppSumo code
 * redemptions add credits via grantCredits().
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Current credit balance for a user (0 on any error — fail closed). */
export async function getCreditBalance(userId: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("credits_balance")
    .eq("id", userId)
    .single();
  if (error) {
    console.error("[credits] getCreditBalance", error);
    return 0;
  }
  return ((data as { credits_balance?: number } | null)?.credits_balance) ?? 0;
}

/**
 * Spend `amount` credits atomically.
 * Returns true if charged, false if the user didn't have enough (nothing deducted).
 */
export async function spendCredits(
  userId: string,
  amount: number,
  reason: string,
  ref?: string,
): Promise<boolean> {
  if (amount <= 0) return true;
  const { data, error } = await (supabaseAdmin.rpc as any)("spend_credits", {
    p_user: userId,
    p_amount: amount,
    p_reason: reason,
    p_ref: ref ?? null,
  });
  if (error) {
    console.error("[credits] spendCredits", error);
    return false;
  }
  return data === true;
}

/** Grant `amount` credits (purchase / monthly / signup / appsumo). Returns new balance. */
export async function grantCredits(
  userId: string,
  amount: number,
  reason: string,
  ref?: string,
): Promise<number> {
  const { data, error } = await (supabaseAdmin.rpc as any)("grant_credits", {
    p_user: userId,
    p_amount: amount,
    p_reason: reason,
    p_ref: ref ?? null,
  });
  if (error) {
    console.error("[credits] grantCredits", error);
    throw new Error("Failed to grant credits");
  }
  return (data as number) ?? 0;
}
