import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callGatewayJson, MODELS } from "@/lib/ai/gateway.server";

const Input = z.object({
  subject: z.string().max(500),
  body: z.string().min(1).max(10000),
});

export type SpamCheckResult = {
  score: number;
  rating: "great" | "good" | "warning" | "risky";
  issues: string[];
  suggestions: string[];
};

export const checkSpamScore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data }): Promise<SpamCheckResult> => {
    const system = `You are a deliverability expert who scores cold emails for spam risk.
Analyze the subject and body and return ONLY valid JSON:
{
  "score": 0-100 (0=perfect, 100=guaranteed spam),
  "rating": "great" | "good" | "warning" | "risky",
  "issues": ["short reason 1", "short reason 2"],
  "suggestions": ["actionable fix 1", "actionable fix 2"]
}
Check for: spam trigger words (free!!!, guarantee, act now, $$$), ALL CAPS, excessive punctuation, misleading subject, missing personalization, length issues, broken merge tags, link-heavy content, vague CTA.
Be concise. Max 4 items each in issues/suggestions.`;

    const user = `SUBJECT: ${data.subject || "(empty)"}

BODY:
${data.body}`;

    const parsed = await callGatewayJson<any>({ model: MODELS.batch, system, user, max_tokens: 800 });
    const score = Math.max(0, Math.min(100, Number(parsed.score) || 50));
    const rating: SpamCheckResult["rating"] =
      score < 20 ? "great" : score < 40 ? "good" : score < 65 ? "warning" : "risky";

    return {
      score,
      rating,
      issues: Array.isArray(parsed.issues) ? parsed.issues.slice(0, 4).map(String) : [],
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 4).map(String) : [],
    };
  });
