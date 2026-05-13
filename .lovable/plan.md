## Problem

New campaign create karne ke baad URL `/campaigns/{id}` ban jata hai, but screen pe campaigns list hi dikhti rehti hai. Card pe click karne se bhi yehi behaviour. Detail page (schedule, sequence steps, AI draft) bilkul accessible nahi.

## Root cause

TanStack Router ki file routing convention:
- `campaigns.tsx` + `campaigns.$id.tsx` dono hone se `campaigns.tsx` automatically `/campaigns/$id` ka **parent layout** ban jata hai.
- Parent layout ko `<Outlet />` render karna mandatory hai warna child route match to hota hai but kuch render nahi hota.
- Currently `campaigns.tsx` mein `<Outlet />` nahi hai → detail route invisible.

## Fix

1. **Rename** `src/routes/_authenticated/campaigns.tsx` → `src/routes/_authenticated/campaigns.index.tsx`
   - Iss se `/campaigns` (list) aur `/campaigns/$id` (detail) dono independent leaf routes ban jayenge.
   - Koi parent-child layout relationship nahi rahegi.

2. **SPA navigation**: list page mein campaign create hone ke baad `window.location.href = ...` (full page reload) ki jagah `useNavigate({ to: "/campaigns/$id", params: { id } })` use karna.

## Files

- Rename: `src/routes/_authenticated/campaigns.tsx` → `src/routes/_authenticated/campaigns.index.tsx`
- Edit (renamed file): `useNavigate` import + replace `window.location.href` line

## Verification

- `/campaigns` pe list show ho
- New campaign banane pe `/campaigns/{id}` pe pohonche aur detail UI (Schedule & limits, Sequence steps, Add step, AI draft) dikhe
- List ke kisi card pe click → detail khule
- Detail ke "Back to campaigns" link → wapas list

## Out of scope (abhi nahi)

- Campaign launch ke baad actual email sending — wo Phase 2 ka kaam hai
- Lead assignment UI campaign detail mein — alag task