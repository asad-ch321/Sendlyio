## Cleanup + Remaining Wiring

Finish the AI Agent Mode integration with these focused changes:

### 1. `campaigns.index.tsx` cleanup
- Remove the old inline "name only" create dialog and its `useState`/`useMutation` for direct campaign creation.
- Wire the "New Campaign" button to open `CampaignModeDialog` instead.
- Manual mode → navigate to existing manual create flow (or keep current quick-create behavior inside the dialog).
- AI Agent mode → navigate to `/campaigns/new` (wizard).

### 2. Campaign detail page
- Add a "Managed by AI" badge near the campaign title when `agent_managed = true`.
- Add a small "View agent brief" popover/sheet showing `agent_brief` (goal, ICP, tone, value prop, audience) read-only.

### 3. Sidebar polish
- Confirm "Replies" nav item shows a count badge of pending `reply_drafts` (simple `useQuery` count).

### 4. Smoke test
- Manually walk through: new campaign → AI mode → chat → propose → commit → see campaign in list with badge → open Replies → test sample reply → approve.

### Out of scope
- No schema changes, no new server functions — only UI wiring + cleanup.
- No changes to manual campaign flow internals.
