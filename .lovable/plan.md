# Full Admin Dashboard

Ek dedicated admin section banayenge jisme blog CMS, contact submissions viewer, users list, aur existing roadmap manager sab ek jagah hon. Sirf `admin` role wale users hi access kar payenge.

## Scope

### 1. Admin layout + access control
- Naya pathless layout route `_authenticated/_admin.tsx` jo `has_role(auth.uid(), 'admin')` check karega. Non-admin ko `/dashboard` pe redirect.
- Admin sidebar (left nav) ke saath header — Overview, Blog, Contact, Users, Roadmap.
- Existing `/admin/roadmap` ko nayi layout ke andar move karenge (`/admin/roadmap` URL same rahega).

### 2. `/admin` — Overview
- Quick stats cards: total published posts, draft posts, contact submissions (last 7 days), total users, admin count.
- Recent contact submissions (last 5) ka preview.

### 3. `/admin/blog` — Blog CMS
- **List page**: saare posts (published + draft), search by title, filter by status, "New Post" button.
- **Editor page** (`/admin/blog/new` aur `/admin/blog/$id`):
  - Fields: title, slug (auto-generate from title, editable), excerpt, cover image URL, author name, body (markdown textarea with live preview using existing `react-markdown`).
  - Publish toggle + "Save draft" / "Publish" buttons.
  - Delete confirmation dialog.
- Server functions: `listAllPosts`, `getPostById`, `createPost`, `updatePost`, `deletePost` — sab `requireSupabaseAuth` + admin role check ke peeche.

### 4. `/admin/contact` — Contact submissions
- Table: date, name, email, company, message preview.
- Row click → side panel with full message + mailto link.
- Server function `listContactSubmissions` (admin-only).

### 5. `/admin/users` — Users list
- Table: email, signup date, role, plan, onboarded status.
- Promote/demote admin role action (insert/delete in `user_roles`).
- Server function `listUsers` (joins `profiles` + `user_roles` + `subscriptions` via `supabaseAdmin`).

### 6. Bootstrap first admin
- DB migration nahi chahiye (schema ready hai), lekin user ko ek baar manually admin banana hoga: ek SQL insert `user_roles` me. Plan approve hone ke baad puchhunga user ka email ya UUID.

## Technical Details

- Files banenge:
  - `src/routes/_authenticated/_admin.tsx` (guard + sidebar layout)
  - `src/routes/_authenticated/_admin/index.tsx` (overview)
  - `src/routes/_authenticated/_admin/blog.tsx` (list)
  - `src/routes/_authenticated/_admin/blog.new.tsx`, `blog.$id.tsx` (editor)
  - `src/routes/_authenticated/_admin/contact.tsx`
  - `src/routes/_authenticated/_admin/users.tsx`
  - `src/routes/_authenticated/_admin/roadmap.tsx` (move existing)
  - `src/components/admin/AdminSidebar.tsx`
  - `src/lib/admin.functions.ts` (saare admin server fns, har ek me admin role recheck)
- Saare server fns ke andar `has_role(userId, 'admin')` recheck — defense in depth.
- Existing top-level `src/routes/admin.roadmap.tsx` delete kar denge.
- Koi DB migration nahi (saari tables + RLS pehle se ready).

## Out of scope
- Audit log of admin actions.
- Bulk operations (bulk delete posts etc.).
- Image upload for blog cover (URL field for now).
- Email templates editor.
