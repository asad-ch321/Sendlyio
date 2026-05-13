## Theme Switcher in Settings

Add a theme preference (Light / Dark / System) so users can control app appearance.

### 1. Theme provider (`src/components/theme-provider.tsx`)
- Lightweight React context (`useTheme`, `ThemeProvider`)
- State: `'light' | 'dark' | 'system'`, persisted to `localStorage` (`ui-theme`)
- On mount + change: toggle `.dark` class on `<html>` based on resolved theme
- For `system`, listen to `matchMedia('(prefers-color-scheme: dark)')` and react to OS changes
- Default: `system`

### 2. Mount provider in `src/routes/__root.tsx`
- Wrap app inside `<ThemeProvider>` so theme applies everywhere (auth + public)
- Add inline `<script>` in `<head>` to set initial `.dark` class **before** React hydrates — prevents flash of wrong theme on reload

### 3. Settings page (`src/routes/_authenticated/settings.tsx`)
- Add new `Appearance` tab (icon: `Palette` from lucide) next to Profile / Security / Notifications
- Inside tab: 3 selectable cards (Light / Dark / System) with icons (`Sun`, `Moon`, `Monitor`)
  - Click = `setTheme(value)` + toast "Theme updated"
  - Active card highlighted with `border-primary` + check mark
- Already-themed via design tokens, so no extra color work needed

### Out of scope
- Per-device or per-account sync to backend (localStorage only — works across reloads on same device)
- Custom accent colors / additional themes
- Auth pages theme toggle button (only via settings for now)

### Files touched
- **New**: `src/components/theme-provider.tsx`
- **Edit**: `src/routes/__root.tsx` (wrap + flash-prevention script)
- **Edit**: `src/routes/_authenticated/settings.tsx` (4th tab)
