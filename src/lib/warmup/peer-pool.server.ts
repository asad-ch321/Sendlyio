import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type WarmupInbox = {
  id: string;
  user_id: string;
  email: string;
  display_name: string | null;
  provider: string;
  status: string;
  warmup_status: string;
  warmup_enabled: boolean;
  warmup_current_volume: number;
  warmup_daily_target: number;
  oauth_access_token_encrypted: string | null;
  oauth_refresh_token_encrypted: string | null;
  oauth_expires_at: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_user: string | null;
  smtp_password_encrypted: string | null;
  smtp_secure: boolean | null;
  imap_host: string | null;
  imap_port: number | null;
  imap_user: string | null;
  imap_password_encrypted: string | null;
  imap_secure: boolean | null;
};

const SELECT_COLS =
  "id, user_id, email, display_name, provider, status, warmup_status, warmup_enabled, warmup_current_volume, warmup_daily_target, oauth_access_token_encrypted, oauth_refresh_token_encrypted, oauth_expires_at, smtp_host, smtp_port, smtp_user, smtp_password_encrypted, smtp_secure, imap_host, imap_port, imap_user, imap_password_encrypted, imap_secure";

export async function getActiveWarmupInboxes(): Promise<WarmupInbox[]> {
  const { data, error } = await supabaseAdmin
    .from("inboxes")
    .select(SELECT_COLS)
    .eq("warmup_enabled", true)
    .eq("warmup_status", "active")
    .in("status", ["active", "pending"]);
  if (error) throw new Error(error.message);
  return (data ?? []) as WarmupInbox[];
}

function domainOf(email: string): string {
  return email.split("@")[1]?.toLowerCase() ?? "";
}

// Hybrid pool selector: prefer same-user peers, fall back to cross-user warmup pool.
export function pickRecipient(
  sender: WarmupInbox,
  allWarmup: WarmupInbox[],
): WarmupInbox | null {
  const senderDomain = domainOf(sender.email);

  // Step 1 — own peers (different inbox, different domain ideally)
  const ownPeers = allWarmup.filter(
    (i) => i.id !== sender.id && i.user_id === sender.user_id,
  );
  const ownDiffDomain = ownPeers.filter((i) => domainOf(i.email) !== senderDomain);

  if (ownDiffDomain.length > 0) return pickRandom(ownDiffDomain);

  // Step 2 — cross-user shared pool (different domain only)
  const shared = allWarmup.filter(
    (i) =>
      i.id !== sender.id &&
      i.user_id !== sender.user_id &&
      domainOf(i.email) !== senderDomain,
  );
  if (shared.length > 0) return pickRandom(shared);

  // Step 3 — any peer (last resort, even same domain)
  if (ownPeers.length > 0) return pickRandom(ownPeers);

  return null;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateWarmupToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return `wm_${btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
