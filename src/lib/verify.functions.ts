import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isReoonConfigured,
  ReoonNotConfiguredError,
  verifyEmail,
  verifyEmailsBatch,
  type ReoonStatus,
} from "./reoon.server";
import { getCreditBalance, spendCredits } from "./credits.server";

const CampaignIdInput = z.object({ campaignId: z.string().uuid() });
const LeadIdInput = z.object({ leadId: z.string().uuid() });
const LeadIdsInput = z.object({ leadIds: z.array(z.string().uuid()).min(1).max(1000) });

export type VerificationProgress = {
  total: number;
  pending: number;
  verified: number;
  breakdown: Record<ReoonStatus, number>;
  reoon_configured: boolean;
};

const EMPTY_BREAKDOWN: Record<ReoonStatus, number> = {
  valid: 0,
  invalid: 0,
  risky: 0,
  disposable: 0,
  role: 0,
  unknown: 0,
};

/**
 * Verify all unverified leads in a campaign.
 * - Concurrency: 5 parallel Reoon calls.
 * - Batch DB writes: flush every 25 leads.
 * - Marks the campaign as `verifying` while running, `verified` on completion.
 */
export const verifyCampaignLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CampaignIdInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    if (!isReoonConfigured()) throw new ReoonNotConfiguredError();

    // Confirm campaign ownership
    const { data: camp, error: campErr } = await supabase
      .from("campaigns")
      .select("id, status")
      .eq("id", data.campaignId)
      .eq("user_id", userId)
      .single();
    if (campErr || !camp) throw new Error("Campaign not found");

    // Pull unverified leads
    const { data: allLeads, error: leadsErr } = await supabase
      .from("leads")
      .select("id, email, credit_charged")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .is("reoon_status", null);
    if (leadsErr) throw new Error(leadsErr.message);

    if (!allLeads || allLeads.length === 0) {
      return { total: 0, verified: 0, skipped: 0, breakdown: { ...EMPTY_BREAKDOWN } };
    }

    // Credits: 1 per contact, billed once. Charge the uncharged leads up to the
    // available balance; the remainder is left for next time (out of credits).
    const uncharged = allLeads.filter((l) => !(l as any).credit_charged);
    const newlyChargedIds = new Set<string>();
    if (uncharged.length > 0) {
      const balance = await getCreditBalance(userId);
      const affordable = Math.min(uncharged.length, balance);
      if (affordable > 0) {
        const ok = await spendCredits(userId, affordable, "spend", "campaign_verify");
        if (ok) {
          const chargedIds = uncharged.slice(0, affordable).map((l) => l.id);
          chargedIds.forEach((id) => newlyChargedIds.add(id));
          await supabase
            .from("leads")
            .update({ credit_charged: true } as any)
            .in("id", chargedIds)
            .eq("user_id", userId);
        }
      }
    }
    const skipped = uncharged.length - newlyChargedIds.size;
    const chargedSet = new Set(
      allLeads.filter((l) => (l as any).credit_charged).map((l) => l.id),
    );
    newlyChargedIds.forEach((id) => chargedSet.add(id));
    const leads = allLeads.filter((l) => chargedSet.has(l.id));
    if (leads.length === 0) {
      return { total: 0, verified: 0, skipped, breakdown: { ...EMPTY_BREAKDOWN } };
    }

    // Move campaign to verifying state (best-effort)
    await supabase
      .from("campaigns")
      .update({ status: "verifying" })
      .eq("id", data.campaignId)
      .eq("user_id", userId);

    const emails = leads.map((l) => l.email);
    const results = await verifyEmailsBatch(emails, 5);

    const breakdown = { ...EMPTY_BREAKDOWN };
    const nowIso = new Date().toISOString();

    // Update each lead. Batched in chunks of 25 to limit roundtrips.
    const CHUNK = 25;
    for (let i = 0; i < leads.length; i += CHUNK) {
      const chunk = leads.slice(i, i + CHUNK);
      const chunkResults = results.slice(i, i + CHUNK);
      await Promise.all(
        chunk.map((lead, j) => {
          const r = chunkResults[j];
          breakdown[r.status] = (breakdown[r.status] ?? 0) + 1;
          const unsendable = r.status === "invalid" || r.status === "disposable";
          const needsApproval = ["risky", "catch_all", "catchall", "accept_all", "role"].includes(r.status);
          const update: Record<string, unknown> = {
            reoon_status: r.status,
            verified_at: nowIso,
            custom_fields: r.error
              ? { reoon_error: r.error, reoon_raw: r.raw_status }
              : { reoon_raw: r.raw_status },
          };
          if (unsendable) update.excluded = true;
          else if (needsApproval) update.approved = false;
          else update.approved = true;
          return supabase
            .from("leads")
            .update(update as any)
            .eq("id", lead.id)
            .eq("user_id", userId);
        }),
      );
    }

    // Reset campaign back to draft after verification (so user can move to next phase)
    await supabase
      .from("campaigns")
      .update({ status: "draft" })
      .eq("id", data.campaignId)
      .eq("user_id", userId);

    return { total: leads.length, verified: results.length, skipped, breakdown };
  });

/**
 * Returns current verification progress for the UI to poll.
 */
export const getVerificationProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CampaignIdInput.parse(d))
  .handler(async ({ data, context }): Promise<VerificationProgress> => {
    const { supabase, userId } = context;

    const { data: leads, error } = await supabase
      .from("leads")
      .select("reoon_status")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);

    const breakdown = { ...EMPTY_BREAKDOWN };
    let pending = 0;
    let verified = 0;
    for (const lead of leads ?? []) {
      const s = lead.reoon_status as ReoonStatus | null;
      if (!s) {
        pending++;
      } else {
        verified++;
        breakdown[s] = (breakdown[s] ?? 0) + 1;
      }
    }

    return {
      total: (leads ?? []).length,
      pending,
      verified,
      breakdown,
      reoon_configured: isReoonConfigured(),
    };
  });

/**
 * Re-verify a single lead (manual retry for risky / unknown / error rows).
 */
export const reverifyLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => LeadIdInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!isReoonConfigured()) throw new ReoonNotConfiguredError();

    const { data: lead, error } = await supabase
      .from("leads")
      .select("id, email, custom_fields")
      .eq("id", data.leadId)
      .eq("user_id", userId)
      .single();
    if (error || !lead) throw new Error("Lead not found");

    const result = await verifyEmail(lead.email);
    const existingCustom = (lead.custom_fields ?? {}) as Record<string, unknown>;

    await supabase
      .from("leads")
      .update({
        reoon_status: result.status,
        verified_at: new Date().toISOString(),
        custom_fields: {
          ...existingCustom,
          reoon_raw: result.raw_status,
          reoon_error: result.error ?? null,
        },
      })
      .eq("id", lead.id)
      .eq("user_id", userId);

    return result;
  });

/**
 * Verify a specific set of just-imported / just-added leads (any campaign, or none).
 * Runs at import/add time so the Leads table shows valid/invalid right away.
 * Merges Reoon metadata into custom_fields (does NOT clobber imported columns).
 * If Reoon isn't configured it returns { configured: false } instead of throwing,
 * so it never blocks an import.
 */
export const verifyLeadsByIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => LeadIdsInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!isReoonConfigured()) {
      return { configured: false, total: 0, verified: 0, breakdown: { ...EMPTY_BREAKDOWN } };
    }

    const { data: allLeads, error } = await supabase
      .from("leads")
      .select("id, email, custom_fields, credit_charged")
      .in("id", data.leadIds)
      .eq("user_id", userId)
      .or("reoon_status.is.null,reoon_status.eq.unknown");
    if (error) throw new Error(error.message);
    if (!allLeads || allLeads.length === 0) {
      return { configured: true, total: 0, verified: 0, skipped: 0, breakdown: { ...EMPTY_BREAKDOWN } };
    }

    // Credits: 1 per contact, billed once (credit_charged flag). Charge the
    // not-yet-charged leads up to the available balance; anything beyond the
    // balance is left unprocessed and reported as `skipped` (out of credits).
    const uncharged = allLeads.filter((l) => !(l as any).credit_charged);
    const newlyChargedIds = new Set<string>();
    if (uncharged.length > 0) {
      const balance = await getCreditBalance(userId);
      const affordable = Math.min(uncharged.length, balance);
      if (affordable > 0) {
        const ok = await spendCredits(userId, affordable, "spend", "import_verify");
        if (ok) {
          const chargedIds = uncharged.slice(0, affordable).map((l) => l.id);
          chargedIds.forEach((id) => newlyChargedIds.add(id));
          await supabase
            .from("leads")
            .update({ credit_charged: true } as any)
            .in("id", chargedIds)
            .eq("user_id", userId);
        }
      }
    }
    const skipped = uncharged.length - newlyChargedIds.size;
    // Process only the leads we could pay for: already-charged + newly-charged.
    const chargedSet = new Set(
      allLeads.filter((l) => (l as any).credit_charged).map((l) => l.id),
    );
    newlyChargedIds.forEach((id) => chargedSet.add(id));
    const leads = allLeads.filter((l) => chargedSet.has(l.id));
    if (leads.length === 0) {
      return { configured: true, total: 0, verified: 0, skipped, breakdown: { ...EMPTY_BREAKDOWN } };
    }

    const results = await verifyEmailsBatch(leads.map((l) => l.email), 5);
    const breakdown = { ...EMPTY_BREAKDOWN };
    const nowIso = new Date().toISOString();
    const unsendableEmails: string[] = []; // invalid/disposable → Excluded Contacts

    const CHUNK = 25;
    for (let i = 0; i < leads.length; i += CHUNK) {
      const chunk = leads.slice(i, i + CHUNK);
      const chunkResults = results.slice(i, i + CHUNK);
      await Promise.all(
        chunk.map((lead, j) => {
          const r = chunkResults[j];
          breakdown[r.status] = (breakdown[r.status] ?? 0) + 1;
          const existing = (lead.custom_fields ?? {}) as Record<string, unknown>;
          const unsendable = r.status === "invalid" || r.status === "disposable";
          if (unsendable) unsendableEmails.push(lead.email);
          const needsApproval = ["risky", "catch_all", "catchall", "accept_all", "role"].includes(r.status);
          const update: Record<string, unknown> = {
            reoon_status: r.status,
            verified_at: nowIso,
            custom_fields: { ...existing, reoon_raw: r.raw_status, reoon_error: r.error ?? null },
          };
          // Verification drives sendability: invalid → excluded; risky/role → needs approval;
          // valid / unknown → cleared to send.
          if (unsendable) update.excluded = true;
          else if (needsApproval) update.approved = false;
          else update.approved = true;
          return supabase
            .from("leads")
            .update(update as any)
            .eq("id", lead.id)
            .eq("user_id", userId);
        }),
      );
    }

    // Invalid / disposable emails → Excluded Contacts (suppressions), deduped.
    if (unsendableEmails.length > 0) {
      const uniq = [...new Set(unsendableEmails)];
      const { data: existing } = await supabase
        .from("suppressions")
        .select("email")
        .eq("user_id", userId)
        .in("email", uniq);
      const have = new Set((existing ?? []).map((e: any) => e.email));
      const rows = uniq
        .filter((email) => !have.has(email))
        .map((email) => ({ user_id: userId, email, reason: "Invalid / disposable email", campaign_id: null }));
      if (rows.length) await supabase.from("suppressions").insert(rows);
    }

    return { configured: true, total: leads.length, verified: results.length, skipped, breakdown };
  });
