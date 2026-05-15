export const SIGNUP_ALLOWLIST = [
  "asad1209.com@gmail.com",
  "kingasad899@gmail.com",
];

export const COMING_SOON_MESSAGE =
  "Sendlyio is launching on August 1st, 2026. Signups are not open yet — check back then!";

export function isAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return SIGNUP_ALLOWLIST.includes(email.trim().toLowerCase());
}
