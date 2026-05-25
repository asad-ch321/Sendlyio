## Notifications System

### Database (new migration)

**`notifications` table** — har user ka apna row
- `user_id`, `type` (admin_broadcast | campaign | reply | inbox_health | warmup | billing | product_update), `title`, `body`, `link` (optional, e.g. `/campaigns/{id}`), `severity` (info/success/warning/error), `read_at`, `created_at`
- RLS: user apne notifications SELECT/UPDATE (read mark) kar sake; INSERT sirf service-role
- Index on `(user_id, created_at desc)` aur `(user_id, read_at)` for unread count
- Realtime publication add ki jaye taake bell badge live update ho

**`admin_broadcasts` table** — admin ka audit log
- `created_by`, `title`, `body`, `link`, `severity`, `target_type` (all | user | plan), `target_value` (null | user_id | plan_id), `recipients_count`, `created_at`

**RPC `send_admin_broadcast(...)`** (SECURITY DEFINER, admin-only via `has_role`)
- target ke hisab se users resolve kare (all → profiles; plan → subscriptions join; user → single id)
- `admin_broadcasts` me row daale + sab matching users ke liye `notifications` bulk insert kare

### Server functions (`src/lib/notifications.functions.ts`)
- `listNotifications({ limit, before })` — paginated list
- `getUnreadCount()` — sirf count
- `markRead({ ids })` / `markAllRead()`
- `adminSendBroadcast({ title, body, link, severity, target })` — admin-only, calls RPC
- `listAdminBroadcasts()` — admin history

### System-generated notifications (existing flows me hook)
Service-role inserts (no UI work, sirf `supabaseAdmin.from('notifications').insert`):
- **Campaigns**: status change (active/paused/completed), send milestones, errors → `src/lib/send/scheduler.functions.ts` + campaign mutation points
- **Replies**: new reply classified → `src/lib/replies/classify-reply.server.ts`
- **Inbox health**: disconnect / auth fail / bounce spike → mailbox-health hook
- **Warmup**: daily summary / paused → warmup hooks
- **Billing**: paddle webhook events (success, failed, plan change, trial ending) → `src/routes/api/public/hooks/paddle.ts`

Helper: `src/lib/notifications.server.ts` → `notifyUser(userId, payload)` + `notifyUsers([...])` so call sites stay one-liner.

### UI

**Bell in top header** (`src/routes/_authenticated.tsx`)
- Bell icon + unread badge (red dot with count) before "Systems Optimal"
- Click → Popover with last 20 notifications, severity-colored dot, time ago, title, body, optional link → marks read on click
- Footer: "Mark all read" + "View all"
- Realtime: subscribe to `notifications` filtered by `user_id` → invalidate query + bump count
- New `NotificationsBell.tsx` + `NotificationItem.tsx` components

**Admin broadcast panel** (`src/routes/_authenticated/admin.notifications.tsx`)
- Form: Title, Body (textarea), Link (optional), Severity (select), Target (radio: All / Specific user / Plan)
  - Specific user → email autocomplete (search profiles)
  - Plan → select (beta/starter/growth/agency)
- Submit → `adminSendBroadcast` → toast with recipients_count
- Below: history table of past broadcasts
- Add nav entry in admin sidebar (`admin.tsx`)

### Out of scope (confirmed)
- No email delivery, no toast popups — bell-only as you chose
- No "full notifications page" route — popover only

### Order of work
1. Migration (tables, RLS, RPC, realtime publication)
2. Server functions + `notifyUser` helper
3. Bell UI in header + realtime
4. Admin broadcast page
5. Wire system notifications into existing campaign/reply/inbox/billing flows
