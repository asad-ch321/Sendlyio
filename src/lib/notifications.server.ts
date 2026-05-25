import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type NotificationSeverity = "info" | "success" | "warning" | "error";
export type NotificationType =
  | "admin_broadcast"
  | "campaign"
  | "reply"
  | "inbox_health"
  | "warmup"
  | "billing"
  | "product_update";

export interface NotifyPayload {
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
  severity?: NotificationSeverity;
}

export async function notifyUser(userId: string, p: NotifyPayload) {
  if (!userId) return;
  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    type: p.type,
    title: p.title,
    body: p.body ?? null,
    link: p.link ?? null,
    severity: p.severity ?? "info",
  });
  if (error) console.error("notifyUser failed:", error.message);
}

export async function notifyUsers(userIds: string[], p: NotifyPayload) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return;
  const rows = ids.map((user_id) => ({
    user_id,
    type: p.type,
    title: p.title,
    body: p.body ?? null,
    link: p.link ?? null,
    severity: p.severity ?? "info",
  }));
  const { error } = await supabaseAdmin.from("notifications").insert(rows);
  if (error) console.error("notifyUsers failed:", error.message);
}
