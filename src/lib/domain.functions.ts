import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// ---------------------------------------------------------------------------
// Domain email-authentication checker (SPF / DKIM / DMARC / MX).
//
// Runs server-side (Vercel) using DNS-over-HTTPS so it is not affected by the
// caller's local resolver. Powers the dashboard "Domain setup" guide so users
// can confirm their SENDING domain is authenticated before running campaigns —
// the single biggest factor in cold-email deliverability.
// ---------------------------------------------------------------------------

type DohResult = { status: number; answers: string[] };

async function doh(name: string, type: "TXT" | "MX" | "CNAME"): Promise<DohResult> {
  const url = `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`;
  try {
    const res = await fetch(url, { headers: { accept: "application/dns-json" } });
    if (!res.ok) return { status: -1, answers: [] };
    const json: any = await res.json();
    const answers = Array.isArray(json.Answer)
      ? json.Answer.map((a: any) => unquote(String(a?.data ?? ""))).filter(Boolean)
      : [];
    return { status: Number(json?.Status ?? -1), answers };
  } catch {
    return { status: -1, answers: [] };
  }
}

// DoH returns TXT records wrapped in quotes; long records are split into
// multiple quoted chunks ("part1" "part2") that must be concatenated.
function unquote(s: string): string {
  return s.replace(/" "/g, "").replace(/^"|"$/g, "");
}

function cleanDomain(input: string): string {
  let d = input.trim().toLowerCase();
  d = d.replace(/^https?:\/\//, "").replace(/^www\./, "");
  d = d.split("/")[0];
  if (d.includes("@")) d = d.split("@")[1] ?? d; // accept a full email too
  return d.replace(/\.+$/, "");
}

// Common DKIM selectors across the major providers users send from. DKIM
// selectors are provider-specific, so this is best-effort: a miss means
// "not detected at common selectors", NOT a definitive "no DKIM".
const COMMON_DKIM_SELECTORS = [
  "google",        // Google Workspace
  "selector1", "selector2", // Microsoft 365 / Outlook
  "zmail", "zoho", // Zoho
  "k1",            // Mailchimp / Mandrill
  "s1", "s2",      // SendGrid / generic
  "default", "dkim", "mail", "smtp", "key1", "mxvault",
];

export type DomainAuthRecord = {
  ok: boolean;
  value: string | null;
};

export type DomainAuthResult = {
  domain: string;
  spf: DomainAuthRecord;
  dkim: DomainAuthRecord & { selector: string | null };
  dmarc: DomainAuthRecord & { policy: string | null };
  mx: { ok: boolean; hosts: string[] };
  score: number; // 0-4 how many of SPF/DKIM/DMARC/MX are present
  checkedAt: string;
};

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
  .handler(async ({ data }): Promise<DomainAuthResult> => {
    const domain = cleanDomain(data.domain);
    const userSelector = data.selector?.trim().replace(/\._domainkey.*$/i, "").replace(/\.$/, "") || "";

    // SPF + DMARC + MX in parallel.
    const [rootTxt, dmarcTxt, mx] = await Promise.all([
      doh(domain, "TXT"),
      doh(`_dmarc.${domain}`, "TXT"),
      doh(domain, "MX"),
    ]);

    const spfValue = rootTxt.answers.find((t) => /^v=spf1\b/i.test(t)) ?? null;

    const dmarcValue = dmarcTxt.answers.find((t) => /^v=DMARC1\b/i.test(t)) ?? null;
    const policyMatch = dmarcValue?.match(/\bp=([a-z]+)/i);
    const dmarcPolicy = policyMatch ? policyMatch[1].toLowerCase() : null;

    const mxHosts = mx.answers
      .map((a) => a.replace(/^\d+\s+/, "").replace(/\.$/, ""))
      .filter(Boolean);

    // DKIM — check the user-supplied selector first (if any), then probe common
    // selectors (TXT and CNAME), stopping at the first hit.
    let dkimSelector: string | null = null;
    let dkimValue: string | null = null;
    const selectorsToTry = userSelector
      ? [userSelector, ...COMMON_DKIM_SELECTORS.filter((s) => s !== userSelector)]
      : COMMON_DKIM_SELECTORS;
    for (const sel of selectorsToTry) {
      const host = `${sel}._domainkey.${domain}`;
      const [txt, cname] = await Promise.all([doh(host, "TXT"), doh(host, "CNAME")]);
      const hit =
        txt.answers.find((t) => /v=DKIM1|(\bk=rsa\b)|(\bp=[A-Za-z0-9+/]{20,})/i.test(t)) ??
        (cname.answers.length > 0 ? cname.answers[0] : undefined);
      if (hit) {
        dkimSelector = sel;
        dkimValue = hit;
        break;
      }
    }

    const spfOk = !!spfValue;
    const dkimOk = !!dkimSelector;
    const dmarcOk = !!dmarcValue;
    const mxOk = mxHosts.length > 0;

    return {
      domain,
      spf: { ok: spfOk, value: spfValue },
      dkim: { ok: dkimOk, value: dkimValue, selector: dkimSelector },
      dmarc: { ok: dmarcOk, value: dmarcValue, policy: dmarcPolicy },
      mx: { ok: mxOk, hosts: mxHosts },
      score: [spfOk, dkimOk, dmarcOk, mxOk].filter(Boolean).length,
      checkedAt: new Date().toISOString(),
    };
  });
