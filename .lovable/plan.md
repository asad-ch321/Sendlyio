## Public Product Roadmap with User Voting

Ek `/roadmap` page banayenge jahan users dekh sakte hain ke kya features aane wale hain, aur har feature pe **upvote** kar sakte hain. Admin (tum) decide karoge kya add karna hai aur kis status pe rakhna hai.

---

### 1. Database (2 new tables)

**`roadmap_items`** — features ki list (admin manage karta hai)
- `id`, `title`, `description`, `category` (e.g. "Email", "AI", "Integrations")
- `status` — `planned` | `in_progress` | `shipped`
- `priority_score` — auto-calculated (votes count, denormalized for sorting)
- `target_quarter` — optional ("Q1 2026")
- `created_at`, `updated_at`

**`roadmap_votes`** — kis user ne kis feature ko vote diya
- `id`, `roadmap_item_id`, `user_id`, `created_at`
- UNIQUE(`roadmap_item_id`, `user_id`) — ek user ek baar hi vote de sake

**RLS policies:**
- `roadmap_items`: sab logged-in users SELECT kar sakte hain; INSERT/UPDATE/DELETE sirf `admin` role wale (existing `has_role()` function use hoga)
- `roadmap_votes`: user apne votes SELECT/INSERT/DELETE kar sake

**Trigger:** vote insert/delete pe `roadmap_items.priority_score` auto-update ho.

---

### 2. Server functions (`src/lib/roadmap.functions.ts`)

- `listRoadmapItems()` — sab items + current user ka vote status + total vote count return kare, sorted by votes desc
- `toggleRoadmapVote({ itemId })` — agar vote hai to remove, nahi hai to add (toggle behavior)
- `createRoadmapItem(...)` — admin only
- `updateRoadmapItem(...)` — admin only (status change, edit)
- `deleteRoadmapItem(...)` — admin only

Sab `requireSupabaseAuth` middleware ke sath. Admin functions andar `has_role(userId, 'admin')` check karenge.

---

### 3. UI pages

**`/roadmap` (user-facing, authenticated)**
- 3 columns ya tabs: **Planned** | **In Progress** | **Shipped**
- Har card pe: title, description, category badge, **upvote button** (heart/arrow icon + count)
- Click karne pe vote toggle, optimistic UI update
- Sorted by vote count (most-voted upar)
- Filter by category dropdown

**`/admin/roadmap` (admin only)**
- Table view of all items with edit/delete
- "Add new item" dialog — title, description, category, status, target quarter
- Status change dropdown inline
- Quick stats: total votes, top 5 most-requested

Sidebar mein nav item add karenge: **Roadmap** (sab users), aur admin section mein **Manage Roadmap**.

---

### 4. Discoverability

- Onboarding ke baad ek subtle banner: "Apni feature requests vote karo →"
- Empty state pe CTA: "Koi feature chahiye? Vote karke priority badhao"
- Future: shipped items pe "What's New" notification (abhi nahi, baad mein)

---

### Tech notes
- Tailwind + shadcn `Card`, `Badge`, `Button`, `Tabs`, `Dialog` reuse
- `useQuery` + `useMutation` (TanStack Query already setup) — vote pe optimistic update
- Routes: `src/routes/_authenticated/roadmap.tsx`, `src/routes/_authenticated/admin.roadmap.tsx`
- Admin route mein `has_role` check + redirect agar non-admin

---

### Out of scope (intentionally)
- Comments on roadmap items (v2)
- Email notifications when shipped (v2 — Lovable Email lagega)
- Public roadmap (without login) — abhi sirf logged-in users ke liye
- Roadmap import from GitHub issues / Linear (v3)
