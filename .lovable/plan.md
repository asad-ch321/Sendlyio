# Settings as Shopify-style overlay drawer

## Goal
Settings ko sidebar nav se hata ke footer mein (Sign out ke upper) le jana. Click karne pe `/settings` route khulne ke bajaye, **right side se drawer** slide ho — Shopify admin jaisa: desktop pe left vertical tab list + right content, mobile pe top horizontal tabs.

## Changes

### 1. `src/components/settings/SettingsPanel.tsx` (new)
- `src/routes/_authenticated/settings.tsx` ke `SettingsPage` ka **pura content** is reusable component mein move karna.
- Tabs: Profile, Password, Notifications, Appearance, Integrations, Danger zone (jaisa abhi hai — koi functionality nahi badlegi).
- Layout:
  - **Desktop (`md:`+)**: `flex` — left `w-56` vertical tab list (icon + label), right `flex-1` content area with scroll.
  - **Mobile**: `TabsList` horizontal scrollable top pe, content neeche.
- Optional `onClose?: () => void` prop — drawer close karne ke liye sign-out/delete actions ke baad.

### 2. `src/components/settings/SettingsDrawer.tsx` (new)
- shadcn `Sheet` use karega (`side="right"`).
- Width: mobile full, `sm:max-w-[720px]` desktop pe.
- Header: "Settings" title + built-in `SheetClose` (X button).
- Body: `<SettingsPanel onClose={...} />` with scroll.
- Esc + backdrop click se close (Sheet built-in).
- Controlled via `open` / `onOpenChange` props.

### 3. `src/routes/_authenticated.tsx`
- `nav` array se `Settings` entry hata dena.
- Local state: `const [settingsOpen, setSettingsOpen] = useState(false)`.
- `SidebarFooter` mein Sign out ke **upper** ek `Settings` button add karna (same `ghost` style, gear icon, collapsible-icon mein label hide).
- Layout ke end mein `<SettingsDrawer open={settingsOpen} onOpenChange={setSettingsOpen} />` mount karna.

### 4. `src/routes/_authenticated/settings.tsx`
- Existing `SettingsPage` body remove karke ek thin wrapper banadein jo `<SettingsPanel />` render kare (direct URL `/settings` bhi kaam karta rahe — bookmarks na tootain).

## Out of scope
- Settings tabs ki internal functionality — koi change nahi.
- Phase 5 (scheduler/send) is task ke baad.

## Files touched
- create: `src/components/settings/SettingsPanel.tsx`
- create: `src/components/settings/SettingsDrawer.tsx`
- edit: `src/routes/_authenticated.tsx`
- edit: `src/routes/_authenticated/settings.tsx`
