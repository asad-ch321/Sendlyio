# Fix Google sign-in + Add Apple sign-in

## Masla
Abhi Google signup fail ho raha hai kyunki Supabase mein Google provider enable nahi hai (auth logs: `missing OAuth secret`). Code bhi purana tareeqa use kar raha hai (`supabase.auth.signInWithOAuth`) jabke Lovable Cloud ka managed broker (`lovable.auth.signInWithOAuth`) use hona chahiye — yeh credentials khud manage karta hai, koi secret dene ki zaroorat nahi.

Apple signup ka option bhi add karna hai.

## Plan

1. **Providers enable karna** — Lovable Cloud mein Google aur Apple dono managed providers turn on karna (`configure_social_auth` se).

2. **Login page update** (`src/routes/login.tsx`)
   - "Continue with Google" button ko `lovable.auth.signInWithOAuth("google", ...)` pe switch karna
   - "Continue with Apple" button add karna (same broker pattern)

3. **Signup page update** (`src/routes/signup.tsx`)
   - Wahi do buttons — Google (broker) + Apple (broker)
   - Redirect `/onboarding` pe

4. **Onboarding gate check** — confirm karna ke OAuth ke baad user `/onboarding` pe ja raha hai jab profile incomplete ho (already handled in `_authenticated.tsx`).

## Technical notes

- `lovable.auth.signInWithOAuth(provider, { redirect_uri })` — broker pattern, session khud set karta hai.
- Apple managed auth bhi out-of-the-box kaam karta hai, koi Apple Developer setup nahi chahiye.
- `supabase.auth.signInWithOAuth` Google ke liye use NAHI karna — broker mandatory hai.
- Email/password flow as-is rahega.

## Files changed
- `src/routes/login.tsx` — Google handler swap + Apple button
- `src/routes/signup.tsx` — Google handler swap + Apple button
- Backend: Google + Apple providers enable
