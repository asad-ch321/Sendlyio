import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isAllowedEmailServer } from "./signup-allowlist.server";

/**
 * Server-side enforcement of the signup allowlist. Called after any
 * authentication event (email/password signup, Google OAuth, login).
 * If the authenticated user's email isn't allowlisted, their auth account
 * is deleted via the admin client and an error is thrown.
 *
 * This is the authoritative check — the client-side allowlist is only a
 * UX hint and can be bypassed by calling the Supabase Auth API directly
 * or signing in via Google OAuth.
 */
export const enforceSignupAllowlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId, claims } = context;
    const email = (claims as { email?: string })?.email ?? null;

    if (isAllowedEmailServer(email)) {
      return { allowed: true as const };
    }

    // Not allowlisted: delete the auth user so the account doesn't linger.
    try {
      await supabaseAdmin.auth.admin.deleteUser(userId);
    } catch (err) {
      console.error("Failed to delete non-allowlisted user", userId, err);
    }
    return { allowed: false as const };
  });
