import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function htmlPage(title: string, body: string, status = 200) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${title}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#0b0f17;color:#e6edf3;display:grid;place-items:center;min-height:100vh;margin:0;padding:1rem;}
  .card{max-width:480px;background:#151a23;border:1px solid #232a36;border-radius:16px;padding:2rem;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.3);}
  h1{margin:0 0 .5rem;font-size:1.4rem;}
  p{margin:.5rem 0 0;color:#9ba6b4;line-height:1.5;}
</style></head>
<body><div class="card">${body}</div></body></html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

type ProcessResult =
  | { ok: true; email: string }
  | { ok: false; status: number; reason: "invalid" | "not_found" | "error" };

async function processUnsubscribe(token: string | null): Promise<ProcessResult> {
  if (!token || token.length < 10 || token.length > 200) {
    return { ok: false, status: 400, reason: "invalid" };
  }
  const { data: row, error } = await supabaseAdmin
    .from("unsubscribe_tokens")
    .select("user_id, email, campaign_id")
    .eq("token", token)
    .maybeSingle();
  if (error) return { ok: false, status: 500, reason: "error" };
  if (!row) return { ok: false, status: 404, reason: "not_found" };

  await supabaseAdmin.from("suppressions").upsert(
    {
      user_id: row.user_id,
      email: row.email,
      reason: "unsubscribe",
      campaign_id: row.campaign_id,
    },
    { onConflict: "user_id,email" },
  );

  await supabaseAdmin
    .from("leads")
    .update({ status: "unsubscribed" })
    .eq("user_id", row.user_id)
    .ilike("email", row.email);

  return { ok: true, email: row.email };
}

export const Route = createFileRoute("/api/public/unsubscribe")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const result = await processUnsubscribe(url.searchParams.get("t"));
        if (!result.ok) {
          if (result.reason === "invalid") {
            return htmlPage(
              "Invalid link",
              `<h1>Invalid link</h1><p>This unsubscribe link is missing or malformed.</p>`,
              400,
            );
          }
          if (result.reason === "not_found") {
            return htmlPage(
              "Invalid link",
              `<h1>Link not recognized</h1><p>This unsubscribe link is invalid or has expired.</p>`,
              404,
            );
          }
          return htmlPage(
            "Error",
            `<h1>Something went wrong</h1><p>Please try again later.</p>`,
            500,
          );
        }
        return htmlPage(
          "Unsubscribed",
          `<h1>You're unsubscribed</h1><p><strong>${escapeHtml(result.email)}</strong> will no longer receive emails from this sender.</p>`,
        );
      },
      // RFC 8058 one-click unsubscribe (Gmail/Apple Mail header button)
      POST: async ({ request }) => {
        const url = new URL(request.url);
        let token = url.searchParams.get("t");
        if (!token) {
          // Some mailbox providers send the token in the form body instead
          try {
            const ct = request.headers.get("content-type") ?? "";
            if (ct.includes("application/x-www-form-urlencoded")) {
              const form = await request.formData();
              token = (form.get("t") as string | null) ?? null;
            }
          } catch {
            // ignore body parse errors — token stays null
          }
        }
        const result = await processUnsubscribe(token);
        if (!result.ok) {
          return new Response(result.reason, {
            status: result.status,
            headers: { "Content-Type": "text/plain" },
          });
        }
        return new Response("ok", {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        });
      },
    },
  },
});

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
  );
}
