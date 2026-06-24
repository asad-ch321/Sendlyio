import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface TopupPack {
  id: string;
  name: string;
  credits: number;
  price_cents: number;
  paddle_price_id: string | null;
}

export interface LedgerEntry {
  id: string;
  delta: number;
  reason: string;
  ref: string | null;
  balance_after: number;
  created_at: string;
}

/** Authenticated — the user's current credit balance + recent ledger. */
export const getMyCredits = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ balance: number; ledger: LedgerEntry[] }> => {
    const { supabase, userId } = context;
    const { data: prof } = await supabase
      .from("profiles")
      .select("credits_balance")
      .eq("id", userId)
      .maybeSingle();
    const { data: ledger } = await supabase
      .from("credit_ledger")
      .select("id, delta, reason, ref, balance_after, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    return {
      balance: (prof?.credits_balance as number | undefined) ?? 0,
      ledger: (ledger ?? []) as LedgerEntry[],
    };
  });

/**
 * Public — the one-time top-up packs. Paddle price ids come from env so they can
 * be wired after the Paddle products are created (null = not yet purchasable).
 */
// Paddle one-time price ids for the credit top-up packs (production catalog).
// These are publishable identifiers (not secrets), so they live in code; an env
// var still overrides per-environment if ever needed.
const TOPUP_SMALL_PRICE_ID = process.env.PADDLE_TOPUP_SMALL_PRICE_ID ?? "pri_01kvwmr52ryh5s0taj59np4r3j";
const TOPUP_MEDIUM_PRICE_ID = process.env.PADDLE_TOPUP_MEDIUM_PRICE_ID ?? "pri_01kvwms519jtj3tt4jqa7ayrw1";
const TOPUP_LARGE_PRICE_ID = process.env.PADDLE_TOPUP_LARGE_PRICE_ID ?? "pri_01kvwmt3z1zw1pdzx0eanmcqzq";

export const listTopupPacks = createServerFn({ method: "GET" }).handler(async () => {
  const packs: TopupPack[] = [
    { id: "small",  name: "Small",  credits: 1000, price_cents: 1500, paddle_price_id: TOPUP_SMALL_PRICE_ID },
    { id: "medium", name: "Medium", credits: 3000, price_cents: 3900, paddle_price_id: TOPUP_MEDIUM_PRICE_ID },
    { id: "large",  name: "Large",  credits: 8000, price_cents: 9900, paddle_price_id: TOPUP_LARGE_PRICE_ID },
  ];
  return { packs };
});
