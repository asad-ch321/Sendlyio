# Settings full-screen bottom drawer + Sign out move

## Changes

### 1. `src/components/settings/SettingsDrawer.tsx`
- `Sheet side="bottom"` use karein with `h-[100dvh] w-full max-w-none` → drawer neeche se slide ho ke pura screen cover kare (desktop + mobile dono).
- Header bar (sticky top): "Settings" title (left), right side mein **Sign out** button + close (X) button.
- Sign out handler: `supabase.auth.signOut()` → `router.navigate({ to: "/" })` → toast.
- Body scrollable, andar `<SettingsPanel />`.

### 2. `src/routes/_authenticated.tsx`
- Sidebar footer se **Sign out button hata dein**.
- Sirf Settings button rahega (already Sign out ke upper add ho chuka hai).
- `signOut` function bhi remove kar dein (ab use nahi hoga yahan).

### 3. `src/components/settings/SettingsPanel.tsx`
- Koi change nahi. Security tab waala Sign out section bhi rahega (redundancy ok — drawer header se quick access milega).

## Out of scope
- Settings tabs ki internal functionality.
