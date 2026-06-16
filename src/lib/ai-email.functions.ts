import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callGatewayJson, MODELS } from "@/lib/ai/gateway.server";
import { getEnabledSkillPrompt } from "@/lib/skills.server";

const Input = z.object({
  goal: z.string().min(1),
  tone: z.enum(["friendly", "professional", "direct", "casual"]).default("professional"),
  audience: z.string().optional().default(""),
  senderName: z.string().optional().default(""),
  companyDescription: z.string().optional().default(""),
  stepNumber: z.number().int().min(1).max(10).default(1),
  previousSubject: z.string().optional().default(""),
});

export const generateEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const stepGuidance =
      data.stepNumber === 1
        ? "This is the FIRST cold outreach email. Hook with relevance, then a single clear ask."
        : `This is FOLLOW-UP #${data.stepNumber - 1}. Keep it short, reference the previous thread implicitly, and add new value or a softer ask. Previous subject was: "${data.previousSubject}".`;

    const system = `You are an expert B2B cold email copywriter. Write concise, high-converting cold emails.
Rules:
- 60-110 words max
- One clear CTA
- No spammy words (guarantee, free!!!, act now)
- Use {{first_name}}, {{company}} merge tags where natural
- Plain text, no markdown, no signature block
- Subject under 50 chars, no clickbait
Return ONLY valid JSON: {"subject": "...", "body": "..."}`;

    const user = `Goal: ${data.goal}
Audience: ${data.audience || "general B2B prospects"}
Tone: ${data.tone}
Sender: ${data.senderName || "the sender"}
Sender's company: ${data.companyDescription || "(unspecified)"}
${stepGuidance}`;

    const skillPrompt = await getEnabledSkillPrompt(context.supabase, context.userId);

    // 1st email → Claude Haiku 4.5 (higher quality). Follow-ups → batch model (cheaper).
    const result = await callGatewayJson<{ subject?: string; body?: string }>({
      model: data.stepNumber === 1 ? MODELS.email : MODELS.batch,
      system: system + skillPrompt,
      user,
      max_tokens: 600,
      temperature: 0.5,
    });
    return {
      subject: result.subject || "Quick question",
      body: result.body || "",
    };
  });
