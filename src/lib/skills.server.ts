import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Skill effect-wiring (server only).
 *
 * Every skill — whether added by the founder in /admin/skills (global,
 * owner_user_id null), uploaded by a user in Settings -> Skills (personal,
 * owner_user_id = them), or inserted directly into the DB — lives in the same
 * `skills` table. This helper resolves the user's *effectively enabled*
 * skills and turns the ai_prompt ones into prompt text, so any source is
 * picked up automatically.
 *
 * Pass a user-scoped Supabase client: RLS already restricts `skills` to
 * published global skills + the user's own, and `user_skills` to their rows.
 *
 * Effective enabled = user_skills override if a row exists, else
 * skills.default_enabled.
 */

type SkillRow = {
  id: string;
  content: string | null;
  default_enabled: boolean;
  feature_key: string | null;
};

async function getEffectiveSkills(
  supabase: SupabaseClient,
  userId: string,
  type: "ai_prompt" | "feature",
): Promise<SkillRow[]> {
  const db = supabase as any;
  const [{ data: skills }, { data: userSkills }] = await Promise.all([
    db
      .from("skills")
      .select("id, content, default_enabled, feature_key")
      .eq("is_published", true)
      .eq("type", type),
    db.from("user_skills").select("skill_id, enabled").eq("user_id", userId),
  ]);
  if (!skills?.length) return [];
  const overrides = new Map<string, boolean>(
    (userSkills ?? []).map((r: any) => [r.skill_id, r.enabled as boolean]),
  );
  return (skills as SkillRow[]).filter((s) => {
    const o = overrides.get(s.id);
    return o === undefined ? s.default_enabled : o;
  });
}

/**
 * Combined instruction text of all enabled ai_prompt skills for this user.
 * Returns "" when none — safe to append to any system prompt unconditionally.
 */
export async function getEnabledSkillPrompt(
  supabase: SupabaseClient,
  userId: string,
): Promise<string> {
  let active: SkillRow[] = [];
  try {
    active = await getEffectiveSkills(supabase, userId, "ai_prompt");
  } catch (e) {
    console.error("getEnabledSkillPrompt failed", e);
    return "";
  }
  const blocks = active
    .map((s) => (s.content ?? "").trim())
    .filter((c) => c.length > 0);
  if (!blocks.length) return "";
  return `\n\n---\nADDITIONAL SKILLS & GUIDELINES (the user enabled these — apply them throughout):\n\n${blocks.join(
    "\n\n---\n\n",
  )}`;
}

/** Whether a `feature` skill (by feature_key) is enabled for this user. */
export async function isSkillEnabled(
  supabase: SupabaseClient,
  userId: string,
  featureKey: string,
): Promise<boolean> {
  try {
    const active = await getEffectiveSkills(supabase, userId, "feature");
    return active.some((s) => s.feature_key === featureKey);
  } catch (e) {
    console.error("isSkillEnabled failed", e);
    return false;
  }
}
