import { timingSafeEqual } from "crypto";

// Verify cron/internal callers using a server-only shared secret (`CRON_SECRET`).
// The secret is NEVER exposed to the client bundle — only the server runtime
// (and the pg_cron scheduler that calls us) ever sees it.
// Returns null if OK, or a 401 Response if not.
export function verifyCronAuth(request: Request): Response | null {
  const provided =
    request.headers.get("x-cron-secret") ??
    request.headers.get("apikey") ??
    request.headers.get("x-api-key") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  const expected = process.env.CRON_SECRET ?? "";

  if (!expected || !provided) {
    console.log(`[cron-auth-debug] missing: expectedLen=${expected.length} providedLen=${provided.length}`);
    return new Response("Unauthorized", { status: 401 });
  }

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    console.log(`[cron-auth-debug] mismatch: expectedLen=${b.length} providedLen=${a.length} expFirst=${expected.slice(0,4)} expLast=${expected.slice(-4)} provFirst=${provided.slice(0,4)} provLast=${provided.slice(-4)}`);
    return new Response("Unauthorized", { status: 401 });
  }
  return null;
}
