import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// 1x1 transparent GIF
const PIXEL = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00,
  0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0x21, 0xf9, 0x04, 0x01, 0x00, 0x00, 0x00,
  0x00, 0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02,
  0x44, 0x01, 0x00, 0x3b,
]);

function pixelResponse() {
  return new Response(PIXEL, {
    status: 200,
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
    },
  });
}

export const Route = createFileRoute("/api/public/track/open")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get("t");
        if (!token || token.length < 10 || token.length > 200) {
          return pixelResponse();
        }

        const { data: email } = await (supabaseAdmin as any)
          .from("emails")
          .select("id, user_id, lead_id, opened_at, open_count")
          .eq("tracking_token", token)
          .maybeSingle();

        if (email) {
          const userAgent = request.headers.get("user-agent") ?? null;
          const ip =
            request.headers.get("cf-connecting-ip") ??
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
            null;

          await supabaseAdmin
            .from("emails")
            .update({
              opened_at: email.opened_at ?? new Date().toISOString(),
              open_count: (email.open_count ?? 0) + 1,
            })
            .eq("id", email.id);

          await supabaseAdmin.from("email_events").insert({
            user_id: email.user_id,
            email_id: email.id,
            event_type: "open",
            ip,
            user_agent: userAgent,
          });

          // Engagement: a cold lead that opened becomes "warm".
          if (email.lead_id) {
            await (supabaseAdmin as any)
              .from("leads")
              .update({ temperature: "warm" })
              .eq("id", email.lead_id)
              .eq("temperature", "cold");
          }
        }

        return pixelResponse();
      },
    },
  },
});
