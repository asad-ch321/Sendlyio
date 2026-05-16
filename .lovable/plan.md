## Forgot Password Flow

Add a complete forgot-password / reset-password experience to the existing auth system.

### What will be built

1. **"Forgot password?" link on login page**
   - Add a link below the password field on `/login` that navigates to `/forgot-password`.

2. **`/forgot-password` page**
   - Reuses the existing `AuthShell` layout.
   - Shows an email input field.
   - Calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/reset-password' })`.
   - Shows a success message after sending the link.

3. **`/reset-password` page**
   - Public route (not behind auth middleware).
   - On mount, checks the URL hash for `type=recovery` (Supabase password-recovery flow).
   - Shows a form with "New password" + "Confirm password" fields.
   - Calls `supabase.auth.updateUser({ password })` to set the new password.
   - On success, redirects the user to `/login` with a toast confirmation.

### Technical details
- Two new route files: `src/routes/forgot-password.tsx` and `src/routes/reset-password.tsx`.
- Both reuse the existing `AuthShell` component exported from `login.tsx` to keep styling consistent.
- No database changes required — Supabase Auth handles the email delivery and token verification.
- Uses existing UI components (`Input`, `Button`, `Label`) and `sonner` toast notifications.