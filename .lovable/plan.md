# Admin: Invite Users, Roles & Post-Create Fix

Teen cheezein theek karenge: post create wala silent break, "Make admin" button ko proper invite + role assign flow se replace, aur moderator role support.

## 1. Post create bug fix

`src/routes/_authenticated/admin.blog.tsx` parent route hai jiske children `admin.blog.new` (`/admin/blog/new`) aur `admin.blog.$id` (`/admin/blog/$id`) hain. Lekin parent ka component `<Outlet />` render nahi karta — sirf list dikhata hai. Isliye "New Post" pe click karne par URL to `/admin/blog/new` ho jata hai par UI me kuch nahi hota (child route mount nahi hota).

Fix: list ko nayi file `admin.blog.index.tsx` me move karenge, aur `admin.blog.tsx` ko sirf layout banayenge jo `<Outlet />` render kare.

```text
admin.blog.tsx         → layout: () => <Outlet />
admin.blog.index.tsx   → /admin/blog list (moved from admin.blog.tsx)
admin.blog.new.tsx     → /admin/blog/new (existing)
admin.blog.$id.tsx     → /admin/blog/$id (existing)
```

## 2. User invitation + role assignment

Existing "Make admin / Remove admin" buttons hata denge. Inki jagah:

- **Invite User dialog** (top-right "Invite user" button)
  - Fields: email, role select (admin / moderator / user)
  - Server fn `inviteUser`: `supabaseAdmin.auth.admin.inviteUserByEmail(email, { redirectTo: <site>/onboarding })` bhejega. Phir target user_id (existing ya naya) par chosen role insert karega (`user_roles` me).
  - Lovable Cloud ka built-in auth email infra invite email send karega.
  - Agar user pehle se exist karta hai → invite skip kar ke seedha role assign.

- **Per-row role dropdown** (existing user list me)
  - Replace single button: dropdown `user | moderator | admin` (current role pre-selected).
  - Change karne par server fn `setUserRole({ userId, role })` chalega:
    1. Pehle target user ke purane non-`user` roles delete karega.
    2. Naya role insert (agar `user` nahi to).
  - Apna khud ka admin role nahi hata sakte (existing safeguard rakhenge).

## 3. Technical details

Files banane / badalne wale:

- `src/lib/admin.functions.ts`
  - `setUserAdmin` hatao → `setUserRole({ userId, role: 'admin' | 'moderator' | 'user' })`
  - Naya `inviteUser({ email, role })` — uses `supabaseAdmin.auth.admin.inviteUserByEmail`. Email lowercase normalize, zod validate. Agar user existing hai to invite skip karke seedha role assign.
  - `listUsers` me roles array already aati hai — koi change nahi.
- `src/routes/_authenticated/admin.users.tsx`
  - "Make admin / Remove admin" button hatao.
  - Har row me role dropdown (`Select` from shadcn).
  - Top-right "Invite user" button + `Dialog` form (email input + role select + submit).
  - Toast on success/error; query invalidate.
- `src/routes/_authenticated/admin.blog.tsx` → `() => <Outlet />` (layout only).
- `src/routes/_authenticated/admin.blog.index.tsx` (naya) — current list UI yahan move.

DB changes: zero. `app_role` enum me `admin | moderator | user` pehle se hai, `user_roles` table aur RLS bhi ready hain. `has_role` function moderator ko bhi support karta hai by design (parameterized).

Invite email Lovable Cloud ki default auth email templates use karega (already configured at `notify.sendlyio.com`). Koi naya secret nahi chahiye.

## Out of scope

- Bulk invite / CSV import
- Custom invite email template (default template chalega)
- Audit log of role changes
- Per-permission granularity (sirf role-level)
