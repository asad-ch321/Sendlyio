import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { createHash } from "crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function generateCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export const ensureReferralCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { data: existing } = await supabaseAdmin
      .from("referral_codes")
      .select("code")
      .eq("user_id", userId)
      .maybeSingle();
    if (existing?.code) return { code: existing.code };

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateCode();
      const { data, error } = await supabaseAdmin
        .from("referral_codes")
        .insert({ user_id: userId, code })
        .select("code")
        .single();
      if (!error && data) return { code: data.code };
    }
    throw new Error("Could not generate referral code");
  });

export const getMyReferralData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;

    let { data: codeRow } = await supabaseAdmin
      .from("referral_codes")
      .select("code")
      .eq("user_id", userId)
      .maybeSingle();

    if (!codeRow) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateCode();
        const { data, error } = await supabaseAdmin
          .from("referral_codes")
          .insert({ user_id: userId, code })
          .select("code")
          .single();
        if (!error && data) { codeRow = data; break; }
      }
    }

    const code = codeRow!.code;

    const [{ data: settings }, { count: clicks }, { data: referrals }, { data: commissions }, { data: payouts }] = await Promise.all([
      supabaseAdmin.from("referral_settings").select("*").eq("id", 1).single(),
      supabaseAdmin.from("referral_clicks").select("id", { count: "exact", head: true }).eq("code", code),
      supabaseAdmin.from("referrals").select("id,referred_user_id,status,signed_up_at,paid_at").eq("referrer_user_id", userId).order("signed_up_at", { ascending: false }),
      supabaseAdmin.from("referral_commissions").select("*").eq("referrer_user_id", userId).order("created_at", { ascending: false }),
      supabaseAdmin.from("referral_payouts").select("*").eq("referrer_user_id", userId).order("created_at", { ascending: false }),
    ]);

    // Mask referred user emails
    const ids = (referrals ?? []).map((r) => r.referred_user_id);
    const emails: Record<string, string> = {};
    if (ids.length) {
      const { data: profs } = await supabaseAdmin.from("profiles").select("id,email").in("id", ids);
      for (const p of profs ?? []) {
        const e = (p.email ?? "").toString();
        const at = e.indexOf("@");
        emails[p.id] = at > 1 ? `${e[0]}***${e.slice(at)}` : "***";
      }
    }

    const signups = (referrals ?? []).length;
    const paidCount = (referrals ?? []).filter((r) => r.status === "paid").length;
    const totalEarnedCents = (commissions ?? []).reduce((s, c) => s + (c.amount_cents ?? 0), 0);
    const paidOutCents = (payouts ?? []).filter((p) => p.status === "paid").reduce((s, p) => s + (p.amount_cents ?? 0), 0);
    const pendingCents = totalEarnedCents - paidOutCents;

    return {
      code,
      settings,
      stats: { clicks: clicks ?? 0, signups, paid: paidCount, totalEarnedCents, paidOutCents, pendingCents },
      referrals: (referrals ?? []).map((r) => ({ ...r, masked_email: emails[r.referred_user_id] ?? "***" })),
      commissions: commissions ?? [],
      payouts: payouts ?? [],
    };
  });

export const attachReferralFromCookie = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ code: z.string().min(4).max(16).regex(/^[A-Z0-9]+$/) }).parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: existing } = await supabaseAdmin
      .from("referrals")
      .select("id")
      .eq("referred_user_id", userId)
      .maybeSingle();
    if (existing) return { ok: true, alreadyAttached: true };

    const { data: ref } = await supabaseAdmin
      .from("referral_codes")
      .select("user_id")
      .eq("code", data.code)
      .maybeSingle();
    if (!ref || ref.user_id === userId) return { ok: false };

    await supabaseAdmin.from("referrals").insert({
      referrer_user_id: ref.user_id,
      referred_user_id: userId,
      code: data.code,
      status: "signup",
    });
    return { ok: true };
  });

export const trackReferralClick = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      code: z.string().min(4).max(16).regex(/^[A-Z0-9]+$/),
      userAgent: z.string().max(500).optional(),
      referrer: z.string().max(500).optional(),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const { data: codeRow } = await supabaseAdmin
      .from("referral_codes")
      .select("user_id")
      .eq("code", data.code)
      .maybeSingle();
    if (!codeRow) return { ok: false };

    // Derive a stable ip_hash from the real client IP (with a daily salt rotation
    // so the same visitor on the same day collapses to one click per code).
    const ipRaw =
      (getRequestHeader("cf-connecting-ip") ??
        getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
        getRequestHeader("x-real-ip") ??
        "0.0.0.0").toString();
    const day = new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
    const ipHash = createHash("sha256")
      .update(`${data.code}|${ipRaw}|${day}`)
      .digest("hex")
      .slice(0, 32);

    // Per-IP, per-code, per-day uniqueness check to stop click inflation.
    const { data: existingClick } = await supabaseAdmin
      .from("referral_clicks")
      .select("id")
      .eq("code", data.code)
      .eq("ip_hash", ipHash)
      .limit(1)
      .maybeSingle();
    if (existingClick) return { ok: true, deduped: true };

    await supabaseAdmin.from("referral_clicks").insert({
      code: data.code,
      ip_hash: ipHash,
      user_agent: data.userAgent ?? null,
      referrer_url: data.referrer ?? null,
    });
    return { ok: true };
  });

// ============== Admin ==============

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: admin only");
}

export const adminListReferrers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const { data: codes } = await supabaseAdmin
      .from("referral_codes")
      .select("user_id,code,created_at")
      .order("created_at", { ascending: false });

    const userIds = (codes ?? []).map((c) => c.user_id);
    if (!userIds.length) return { referrers: [] };

    const [{ data: profiles }, { data: refs }, { data: commissions }, { data: payouts }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id,email").in("id", userIds),
      supabaseAdmin.from("referrals").select("referrer_user_id,status").in("referrer_user_id", userIds),
      supabaseAdmin.from("referral_commissions").select("referrer_user_id,amount_cents").in("referrer_user_id", userIds),
      supabaseAdmin.from("referral_payouts").select("referrer_user_id,amount_cents,status").in("referrer_user_id", userIds),
    ]);

    const profMap = new Map((profiles ?? []).map((p) => [p.id, p.email]));
    const referrers = (codes ?? []).map((c) => {
      const userRefs = (refs ?? []).filter((r) => r.referrer_user_id === c.user_id);
      const earned = (commissions ?? []).filter((x) => x.referrer_user_id === c.user_id).reduce((s, x) => s + (x.amount_cents ?? 0), 0);
      const paid = (payouts ?? []).filter((x) => x.referrer_user_id === c.user_id && x.status === "paid").reduce((s, x) => s + (x.amount_cents ?? 0), 0);
      return {
        user_id: c.user_id,
        email: profMap.get(c.user_id) ?? "—",
        code: c.code,
        signups: userRefs.length,
        paidCount: userRefs.filter((r) => r.status === "paid").length,
        earnedCents: earned,
        paidOutCents: paid,
        pendingCents: earned - paid,
      };
    });

    return { referrers };
  });

export const adminMarkReferralPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      referralId: z.string().uuid(),
      amountCents: z.number().int().min(0).max(10_000_000),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: ref, error } = await supabaseAdmin
      .from("referrals")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", data.referralId)
      .select("referrer_user_id,referred_user_id")
      .single();
    if (error || !ref) throw new Error(error?.message ?? "Referral not found");
    if (data.amountCents > 0) {
      await supabaseAdmin.from("referral_commissions").insert({
        referrer_user_id: ref.referrer_user_id,
        referred_user_id: ref.referred_user_id,
        amount_cents: data.amountCents,
        period_month: 1,
        status: "pending",
      });
    }
    return { ok: true };
  });

export const adminAddCommission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      referrerUserId: z.string().uuid(),
      referredUserId: z.string().uuid(),
      amountCents: z.number().int().min(1).max(10_000_000),
      periodMonth: z.number().int().min(1).max(12).default(1),
      note: z.string().max(500).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await supabaseAdmin.from("referral_commissions").insert({
      referrer_user_id: data.referrerUserId,
      referred_user_id: data.referredUserId,
      amount_cents: data.amountCents,
      period_month: data.periodMonth,
      status: "pending",
      note: data.note ?? null,
    });
    return { ok: true };
  });

export const adminMarkPayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      referrerUserId: z.string().uuid(),
      amountCents: z.number().int().min(1).max(10_000_000),
      note: z.string().max(500).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await supabaseAdmin.from("referral_payouts").insert({
      referrer_user_id: data.referrerUserId,
      amount_cents: data.amountCents,
      status: "paid",
      note: data.note ?? null,
      paid_at: new Date().toISOString(),
    });
    // Mark all pending commissions as paid up to payout amount (simple approach: mark all pending paid)
    await supabaseAdmin
      .from("referral_commissions")
      .update({ status: "paid" })
      .eq("referrer_user_id", data.referrerUserId)
      .eq("status", "pending");
    return { ok: true };
  });

export const adminUpdateReferralSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      commissionRate: z.number().min(0).max(1),
      durationMonths: z.number().int().min(1).max(60),
      cookieDays: z.number().int().min(1).max(365),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    await supabaseAdmin
      .from("referral_settings")
      .update({
        commission_rate: data.commissionRate,
        duration_months: data.durationMonths,
        cookie_days: data.cookieDays,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    return { ok: true };
  });

export const getReferralSettingsPublic = createServerFn({ method: "GET" })
  .handler(async () => {
    const { data } = await supabaseAdmin.from("referral_settings").select("*").eq("id", 1).single();
    return data;
  });
