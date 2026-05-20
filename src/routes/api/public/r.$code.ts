import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createHash } from "crypto";

export const Route = createFileRoute("/api/public/r/$code")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const code = (params.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
        if (code.length < 4) {
          return new Response(null, { status: 302, headers: { Location: "/" } });
        }
        const { data: codeRow } = await supabaseAdmin
          .from("referral_codes")
          .select("user_id")
          .eq("code", code)
          .maybeSingle();
        if (codeRow) {
          const ua = request.headers.get("user-agent") ?? null;
          const ref = request.headers.get("referer") ?? null;
          const ip = request.headers.get("x-forwarded-for") ?? request.headers.get("cf-connecting-ip") ?? "";
          const ipHash = createHash("sha256").update(ip + code).digest("hex").slice(0, 16);
          await supabaseAdmin.from("referral_clicks").insert({
            code,
            ip_hash: ipHash,
            user_agent: ua,
            referrer_url: ref,
          });
        }
        return new Response(null, {
          status: 302,
          headers: {
            Location: `/?ref=${encodeURIComponent(code)}`,
            "Set-Cookie": `sendly_ref=${encodeURIComponent(code)}; Path=/; Max-Age=2592000; SameSite=Lax`,
          },
        });
      },
    },
  },
});

// Avoid unused import in some builds
void redirect;
