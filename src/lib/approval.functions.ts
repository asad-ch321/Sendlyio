import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CampaignInput = z.object({ campaignId: z.string().uuid() });
const UpdateInput = z.object({
  id: z.string().uuid(),
  subject: z.string().min(1).max(500),
  body: z.string().min(1).max(10000),
});
const StatusInput = z.object({
  id: z.string().uuid(),
  status: z.enum(["draft", "approved", "rejected"]),
});
const BulkInput = z.object({
  campaignId: z.string().uuid(),
  fromStatus: z.enum(["draft", "rejected"]),
  toStatus: z.enum(["draft", "approved", "rejected"]),
});

export type DraftEmail = {
  id: string;
  subject: string;
  body: string;
  status: string;
  created_at: string;
};

export type LeadWithDrafts = {
  lead: {
    id: string;
    email: string;
    first_name: string | null;
    last_name: string | null;
    company: string | null;
    title: string | null;
  };
  drafts: DraftEmail[];
  suppressed: boolean;
};

export type DraftsResponse = {
  leads: LeadWithDrafts[];
  stats: { total: number; draft: number; approved: number; rejected: number; suppressed: number };
};

export const listCampaignDrafts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => CampaignInput.parse(d))
  .handler(async ({ data, context }): Promise<DraftsResponse> => {
    const { supabase, userId } = context;

    const { data: emails, error } = await supabase
      .from("emails")
      .select("id, lead_id, subject, body, status, created_at")
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .in("status", ["draft", "approved", "rejected"])
      .order("lead_id", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    if (error) throw new Error(error.message);

    const stats = { total: 0, draft: 0, approved: 0, rejected: 0, suppressed: 0 };
    const byLead = new Map<string, DraftEmail[]>();
    for (const e of emails ?? []) {
      if (!e.lead_id) continue;
      stats.total++;
      if (e.status === "draft") stats.draft++;
      else if (e.status === "approved") stats.approved++;
      else if (e.status === "rejected") stats.rejected++;
      const list = byLead.get(e.lead_id) ?? [];
      list.push({
        id: e.id,
        subject: e.subject ?? "",
        body: e.body ?? "",
        status: e.status,
        created_at: e.created_at,
      });
      byLead.set(e.lead_id, list);
    }

    const leadIds = [...byLead.keys()];
    if (leadIds.length === 0) {
      return { leads: [], stats };
    }

    const [{ data: leadRows, error: leadErr }, { data: suppRows }] = await Promise.all([
      supabase
        .from("leads")
        .select("id, email, first_name, last_name, company, title")
        .in("id", leadIds)
        .eq("user_id", userId),
      supabase
        .from("suppressions")
        .select("email")
        .eq("user_id", userId),
    ]);
    if (leadErr) throw new Error(leadErr.message);

    const suppressedSet = new Set(
      (suppRows ?? []).map((s) => s.email.toLowerCase()),
    );

    const leadMap = new Map((leadRows ?? []).map((l) => [l.id, l]));
    const leads: LeadWithDrafts[] = leadIds
      .map((id) => {
        const l = leadMap.get(id);
        if (!l) return null;
        const suppressed = suppressedSet.has(l.email.toLowerCase());
        if (suppressed) stats.suppressed++;
        return {
          lead: {
            id: l.id,
            email: l.email,
            first_name: l.first_name,
            last_name: l.last_name,
            company: l.company,
            title: l.title,
          },
          drafts: byLead.get(id) ?? [],
          suppressed,
        };
      })
      .filter((x): x is LeadWithDrafts => Boolean(x))
      .sort((a, b) =>
        (a.lead.first_name ?? a.lead.email).localeCompare(b.lead.first_name ?? b.lead.email),
      );

    return { leads, stats };
  });

export const updateDraftEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => UpdateInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("emails")
      .update({ subject: data.subject, body: data.body })
      .eq("id", data.id)
      .eq("user_id", userId)
      .in("status", ["draft", "rejected"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setEmailStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => StatusInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("emails")
      .update({ status: data.status })
      .eq("id", data.id)
      .eq("user_id", userId)
      .in("status", ["draft", "approved", "rejected"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const bulkSetStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => BulkInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error, count } = await supabase
      .from("emails")
      .update({ status: data.toStatus }, { count: "exact" })
      .eq("campaign_id", data.campaignId)
      .eq("user_id", userId)
      .eq("status", data.fromStatus);
    if (error) throw new Error(error.message);
    return { updated: count ?? 0 };
  });
