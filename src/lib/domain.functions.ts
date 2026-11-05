import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lookupDomainAuth, type DomainAuthResult } from "@/lib/domain-auth.server";

// ---------------------------------------------------------------------------
// Domain email-authentication checker (SPF / DKIM / DMARC / MX).
//
// Powers the dashboard "Domain setup" guide so users can confirm their SENDING
// domain is authenticated before running campaigns — the single biggest factor
// in cold-email deliverability. The DNS lookup itself lives in domain-auth.server.
// ---------------------------------------------------------------------------

export type { DomainAuthRecord, DomainAuthResult } from "@/lib/domain-auth.server";

export const checkDomainAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      domain: z.string().min(3).max(253),
      // Optional DKIM selector for providers that use a custom/non-standard one
      // (e.g. Lark's "lark2606191055"), which can't be auto-detected.
      selector: z.string().max(120).optional(),
    }).parse(d),
  )
  .handler(async ({ data }): Promise<DomainAuthResult> => lookupDomainAuth(data.domain, data.selector));
