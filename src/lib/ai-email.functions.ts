import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateEmailWithClaude, isClaudeAvailable } from "@/lib/ai/claude.server";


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
  .handler(async ({ data }) => {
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

    // Claude Haiku for 1st email (highest conversion impact) when key is available
    if (data.stepNumber === 1 && isClaudeAvailable()) {
      try {
        return await generateEmailWithClaude({ system, user });
      } catch (e: any) {
        // Log but fall through to Gemini on any Claude failure
        console.warn("Claude 1st-email failed, falling back to Gemini:", e?.message ?? e);
      }
    }

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (res.status === 429) throw new Error("AI rate limit reached. Try again in a moment.");
    if (res.status === 402) throw new Error("AI credits exhausted. Add credits in Settings → Workspace → Usage.");
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    const content = json.choices?.[0]?.message?.content ?? "{}";
    let parsed: { subject?: string; body?: string };
    try {
      parsed = JSON.parse(content);
    } catch {
      // Fallback: try to extract from text
      parsed = { subject: "Quick question", body: content };
    }
    return {
      subject: parsed.subject || "Quick question",
      body: parsed.body || "",
    };
  });
