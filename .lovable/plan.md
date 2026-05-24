## Security findings cleanup — 3 actionable fixes + 3 ignores

Aap ne kaha "sab kuch tighten". Findings ko 2 group mein divide kar raha hoon: jo actually fix karne layak hain, aur jo as-accepted hain (memory mein note hojayenge).

---

### A. Actionable fixes (1 migration)

**1. `referrals` & `referral_commissions` — referred_user_id exposure**

Hamare apne server functions (`getMyReferralData`, admin functions) `supabaseAdmin` use karte hain — yani client-side RLS policies in functions ke liye zaruri nahi. Lekin maujooda policies authenticated client ko seedha `supabase.from("referrals").select("*").eq("referrer_user_id", me)` karke har refer kiye gaye user ka UUID dekhne deti hain.

Fix: in dono tables se `referrer reads own referrals` aur `referrer reads own commissions` SELECT policies **drop** kar dein. Admin SELECT policy aur server-fn admin access intact rahega. Client UI sirf server-fn (`getMyReferralData`) se data leta hai (already does), jo masked emails return karta hai.

**2. SECURITY DEFINER functions — lock down anon/auth EXECUTE**

In internal helpers se anon + authenticated ka EXECUTE revoke karenge (sirf service_role bulayega):
- `enqueue_email`, `delete_email`, `read_email_batch`, `move_to_dlq`
- `increment_inbox_send_count`
- `handle_new_user`, `touch_updated_at`, `update_roadmap_vote_count` (yeh sab triggers hain, RPC se call hone ki zarurat nahi)
- `has_role` (RLS ke andar SECURITY DEFINER chain se chalti hai, direct RPC zaruri nahi — agar koi jagah client se bulati ho to ham rok dein)

**Public/authenticated rakhenge** (intentional, memory mein already noted):
- `beta_spots_remaining` (anon — pricing page)
- `reserve_beta_spot` (authenticated — signup)

**3. `webhook_events` — RLS enabled, no policy**

Linter complain karta hai. Service-role-only access intentional hai. Ek explicit `USING (false)` deny-all policy add karenge taa ke linter satisfied ho jaye aur intent code mein dikhayi de.

---

### B. As-accepted (no code change, sirf security memory update + ignore)

- **`contact_submissions` PII** — finding khud kehti hai "acceptable as currently structured". Rate-limiting deliberately add nahi kar rahe (backend mein proper rate-limit primitives abhi nahi hain — yeh known gap hai). Memory mein note kar denge.
- **SECURITY DEFINER warnings on `beta_spots_remaining` / `reserve_beta_spot`** — intentional, already memory mein hai.

In findings ko scanner mein "ignore" mark kar denge with proper explanation.

---

### Technical details

**Migration SQL (single file):**

```sql
-- 1) Drop referrer-facing SELECT policies that leak referred_user_id
DROP POLICY IF EXISTS "referrer reads own referrals" ON public.referrals;
DROP POLICY IF EXISTS "referrer reads own commissions" ON public.referral_commissions;
DROP POLICY IF EXISTS "referrer reads own payouts" ON public.referral_payouts;
DROP POLICY IF EXISTS "referrer reads own clicks" ON public.referral_clicks;

-- 2) Lock down SECURITY DEFINER functions (anon + authenticated)
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_inbox_send_count(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_roadmap_vote_count() FROM anon, authenticated;
-- has_role stays grantable because RLS policies call it as the invoker via SECURITY DEFINER chaining;
-- explicit grant ensures no drift:
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;

-- 3) Explicit deny-all on webhook_events (service-role only by intent)
CREATE POLICY "deny all client access" ON public.webhook_events
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
```

**Code impact:** zero — `referrals.functions.ts` already uses `supabaseAdmin` for all reads. UI never queries these tables directly with the user session.

**Scanner cleanup:** after migration, call `manage_security_finding` to:
- mark_as_fixed: `referrals_referred_user_exposure`, `referral_commissions_referred_user_exposure`, `SUPA_rls_enabled_no_policy`, `SUPA_anon_security_definer_function_executable`, `SUPA_authenticated_security_definer_function_executable`
- ignore: `contact_submissions_no_select_for_submitter` (acceptable + rate-limit deferred)

**Security memory** mein add karenge: contact_submissions intentional, rate-limit pending infra, internal pgmq/trigger functions client se executable nahi.
