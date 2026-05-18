import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BusinessInfo = z.object({
  company_name: z.string().min(1).max(200),
  website: z.string().max(300).optional().default(""),
  description: z.string().min(1).max(500),
  industry: z.string().max(100).optional().default(""),
});

const Icp = z.object({
  role: z.string().min(1).max(200),
  company_size: z.string().max(50).optional().default(""),
  geography: z.string().max(100).optional().default(""),
  pain_points: z.array(z.string().min(1).max(200)).min(1).max(5),
});

const Tone = z.object({
  tone: z.enum(["formal", "friendly", "direct", "playful"]),
  length: z.enum(["short", "medium", "long"]).default("short"),
  language: z.string().min(2).max(40).default("English"),
});

export const getOnboardingState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("profiles")
      .select("onboarded, onboarding_step, business_info, icp, tone_preferences, sender_name, timezone")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const { count } = await supabase
      .from("inboxes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    return {
      onboarded: data?.onboarded ?? false,
      step: data?.onboarding_step ?? 0,
      business_info: (data?.business_info as any) ?? {},
      icp: (data?.icp as any) ?? {},
      tone_preferences: (data?.tone_preferences as any) ?? {},
      sender_name: data?.sender_name ?? "",
      timezone: data?.timezone ?? "UTC",
      inbox_count: count ?? 0,
    };
  });

const SaveInput = z.discriminatedUnion("step", [
  z.object({ step: z.literal(1), data: BusinessInfo, sender_name: z.string().min(1).max(100), timezone: z.string().min(1).max(80) }),
  z.object({ step: z.literal(2), data: Icp }),
  z.object({ step: z.literal(3), data: Tone }),
  z.object({ step: z.literal(4), data: z.object({}).optional() }),
]);

export const saveOnboardingStep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => SaveInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    let update: Parameters<typeof supabase.from<"profiles">["prototype"]["update"]>[0] = { onboarding_step: data.step };
    if (data.step === 1) {
      update = {
        onboarding_step: data.step,
        business_info: data.data,
        sender_name: data.sender_name,
        timezone: data.timezone,
        company_website: data.data.website || null,
        company_description: data.data.description,
      };
    } else if (data.step === 2) {
      update = { onboarding_step: data.step, icp: data.data };
    } else if (data.step === 3) {
      update = { onboarding_step: data.step, tone_preferences: data.data };
    }
    const { error } = await supabase.from("profiles").update(update).eq("id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

export const completeOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("profiles")
      .update({ onboarded: true, onboarding_step: 5, onboarding_completed_at: new Date().toISOString() })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

type SequenceStep = { step: number; delay_days: number; subject: string; body: string };

export const generateStrategyPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ sequence: SequenceStep[] }> => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI gateway not configured");
    const { supabase, userId } = context;
    const { data: profile } = await supabase
      .from("profiles")
      .select("business_info, icp, tone_preferences, sender_name")
      .eq("id", userId)
      .maybeSingle();

    const biz = (profile?.business_info as any) ?? {};
    const icp = (profile?.icp as any) ?? {};
    const tone = (profile?.tone_preferences as any) ?? {};

    const system = `You are an expert B2B cold email strategist. Generate a 3-step outreach sequence.
Rules:
- Step 1: initial cold email (60-110 words). Hook + one ask.
- Step 2: follow-up after 3 days (40-80 words). New angle, softer ask.
- Step 3: breakup email after 4 more days (30-60 words). Polite close, one final ask.
- Use {{first_name}}, {{company}} merge tags where natural.
- Plain text, no markdown, no signature block.
- Subjects under 50 chars, no clickbait or spam words.
Return ONLY valid JSON: {"sequence":[{"step":1,"delay_days":0,"subject":"...","body":"..."},{"step":2,"delay_days":3,"subject":"...","body":"..."},{"step":3,"delay_days":4,"subject":"...","body":"..."}]}`;

    const user = `Sender: ${profile?.sender_name || "the sender"}
Company: ${biz.company_name || "(unspecified)"} — ${biz.description || ""}
Industry: ${biz.industry || "(unspecified)"}
Website: ${biz.website || "(none)"}

Target audience: ${icp.role || "B2B prospects"}
Company size: ${icp.company_size || "(any)"}
Geography: ${icp.geography || "(any)"}
Pain points: ${(icp.pain_points ?? []).join("; ") || "(unspecified)"}

Tone: ${tone.tone || "professional"}
Length preference: ${tone.length || "short"}
Language: ${tone.language || "English"}`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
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
    let parsed: { sequence?: SequenceStep[] };
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = {};
    }
    const seq = Array.isArray(parsed.sequence) ? parsed.sequence.slice(0, 3) : [];
    if (seq.length < 3) throw new Error("AI returned an incomplete sequence. Try regenerating.");
    return { sequence: seq };
  });
