// Verify cron/internal callers using the Supabase anon (publishable) key
// passed via the `apikey` header. Returns null if OK, or a Response if not.
export function verifyCronAuth(request: Request): Response | null {
  const provided =
    request.headers.get("apikey") ??
    request.headers.get("x-api-key") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  const expected =
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    "";
  if (!expected || !provided || provided !== expected) {
    return new Response("Unauthorized", { status: 401 });
  }
  return null;
}
