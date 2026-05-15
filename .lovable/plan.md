## Settings → Security: Require Old Password

Password change ke liye user ko pehle apna current password dalna zaroori karna hai (extra security layer).

### Changes — `src/routes/_authenticated/settings.tsx`

**Security tab → Change password section** mein update:

1. **Naya field add karein** (top): "Current password" — `currentPassword` state
2. **Existing fields**: New password, Confirm password (no change)
3. **`updatePassword` function update**:
   - Validate `currentPassword` non-empty
   - Re-authenticate using `supabase.auth.signInWithPassword({ email: user.email, password: currentPassword })`
   - Agar error → toast "Current password is incorrect" aur return
   - Verify ho jaye to existing `supabase.auth.updateUser({ password: newPassword })` chalao
   - Success par teeno fields clear karo
4. **Button disabled state**: jab tak teeno fields filled na ho aur match na karein

### Out of scope
- Password strength meter
- 2FA / OTP
- Email change flow

### Files touched
- **Edit**: `src/routes/_authenticated/settings.tsx` (Security tab only)
