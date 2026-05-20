// Browser-safe referral cookie helpers
const COOKIE_NAME = "sendly_ref";
const MAX_AGE_DAYS = 30;

export function readRefCookie(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export function setRefCookie(code: string) {
  if (typeof document === "undefined") return;
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
  if (clean.length < 4) return;
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(clean)}; Path=/; Max-Age=${MAX_AGE_DAYS * 86400}; SameSite=Lax`;
}

export function clearRefCookie() {
  if (typeof document === "undefined") return;
  document.cookie = `${COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function captureRefFromUrl() {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const ref = params.get("ref");
  if (ref) setRefCookie(ref);
}
