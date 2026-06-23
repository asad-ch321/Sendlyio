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
    return new Response("Unauthorized", { status: 401 });
  }

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return new Response("Unauthorized", { status: 401 });
  }
  return null;
}
