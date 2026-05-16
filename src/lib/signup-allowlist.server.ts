// Server-side source of truth for the signup allowlist. Keep in sync with
// the client-side copy (src/lib/signup-allowlist.ts), but THIS file is the
// authoritative one — the client check is only a UX hint.
export const SIGNUP_ALLOWLIST_SERVER = [
  "asad1209.com@gmail.com",
  "kingasad899@gmail.com",
];

export function isAllowedEmailServer(email: string | null | undefined): boolean {
  if (!email) return false;
  return SIGNUP_ALLOWLIST_SERVER.includes(email.trim().toLowerCase());
}
