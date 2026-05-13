## Campaign Wizard with AI Agent Mode

Naya campaign create karne par 2 modes:
1. **Manual** — current flow (sirf naam, baqi user setup kare)
2. **AI Agent** — chat conversation, agent puri campaign banaye + replies draft kare

## Flow

```text
"+ New campaign" click
        ↓
  Mode picker dialog
   ┌──────────┬──────────┐
   │  Manual  │   Agent  │
   └────┬─────┴─────┬────┘
        │           │
   (current)   Chat wizard (full-screen route)
                    ↓
       Agent → user conversation:
        1. "Tumhare product ka URL?"  (website analyze)
        2. "Goal? (demo / signup / reply / sale)"
        3. "Ideal customer kaun? (industry / role / size)"
        4. "Pain point jo tumhara product solve karta hai?"
        5. "Tone: friendly / professional / direct?"
        6. "Kitne follow-ups? (default 3)"
        7. "Schedule: timezone + working hours?"
        (agent jitne sawal zaroori samjhe, dynamic — pichle answer ke
         hisaab se next sawal customize)
                    ↓
       Agent generates ICP summary + shows preview:
        ┌─ Campaign: "Q2 SaaS founders outreach"     ─┐
        │  ICP: Seed-Series B SaaS, 20-200 employees   │
        │  Schedule: 9am-5pm PT, Mon-Fri, 50/day       │
        │  Step 1 (Day 0): Subject: "...", Body: "..." │
        │  Step 2 (Day 3): "..."                       │
        │  Step 3 (Day 7): "..."                       │
        │  Step 4 (Day 14): "..."                      │
        │  [✓ Looks good, create]  [✏ Edit step]       │
        └──────────────────────────────────────────────┘
                    ↓
       Campaign created in `draft` with `agent_managed = true`
                    ↓
       User uploads leads → launch (existing flow)
                    ↓
       When reply arrives → agent classifies + drafts response
                    ↓
       "Inbox" tab shows pending drafts → user approves/edits/sends
```

## Database changes

New columns on `campaigns`:
- `agent_managed` boolean default false
- `agent_brief` jsonb — stores ICP, goal, tone, value_prop, audience for context

New table `agent_sessions`:
- `id`, `user_id`, `campaign_id` (nullable until campaign created)
- `messages` jsonb[] — full chat history
- `status` text (`gathering` | `proposed` | `committed`)
- `created_at`, `updated_at`

New table `reply_drafts`:
- `id`, `user_id`, `campaign_id`, `lead_id`, `email_id` (the inbound email it replies to)
- `category` text (`interested` | `not_interested` | `question` | `ooo` | `unsubscribe` | `other`)
- `inbound_subject`, `inbound_body`
- `draft_subject`, `draft_body`
- `status` text (`pending` | `approved` | `sent` | `dismissed` | `edited`)
- `confidence` numeric(3,2)
- `created_at`, `sent_at`

## Server functions (`src/lib/agent.functions.ts`)

- **`agentChat`** — input: `{ sessionId?, userMessage }` → returns next agent message + extracted brief fields. Uses Lovable AI Gateway, `google/gemini-2.5-pro` (deep reasoning). System prompt teaches agent the structured intake (goal → ICP → tone → schedule → follow-ups) and tells it when to stop and call `propose_campaign` tool.
- **`agentProposeCampaign`** — agent calls this internally via tool-calling. Input: full brief. Output: structured campaign + sequence steps JSON.
- **`agentCommitCampaign`** — input: `{ sessionId }` → creates `campaigns` + `sequences` rows from the proposed plan, marks session `committed`.
- **`fetchWebsiteContext`** — fetches user's product URL, extracts text (title, meta, h1-h3, body up to 5KB), returns to agent for ICP suggestion.
- **`classifyAndDraftReply`** — input: `{ emailId }` → calls AI to classify reply + generate draft. Inserts row in `reply_drafts`. Trigger: hooked to inbound reply detection (Phase 2 polling, for now triggered manually from UI).
- **`approveDraft`** / **`dismissDraft`** / **`updateDraft`** — manage queue.

## Frontend

- **`src/components/campaign-mode-dialog.tsx`** — replaces current "name only" dialog. Two big cards:
  - Manual (current behavior)
  - AI Agent (new) — opens wizard
- **`src/routes/_authenticated/campaigns.new.tsx`** — chat wizard:
  - Left: chat interface (user/agent bubbles, markdown)
  - Right: live "campaign preview" panel — fills in as agent extracts fields (ICP, schedule, steps appearing one by one)
  - Bottom: when agent says ready → big "Create campaign" CTA
- **`src/routes/_authenticated/inbox.tsx`** — new "Inbox" tab in sidebar:
  - List of pending reply drafts (badge with count)
  - Each row: lead name + company, inbound preview, AI category chip, draft preview
  - Click → split view: original on left, editable draft on right, [Approve & send] / [Edit] / [Dismiss]
- Sidebar gets new "Inbox" item between "Campaigns" and "Analytics"
- Campaign detail page: if `agent_managed`, show "Managed by AI" badge + link to view agent brief

## AI prompt strategy

System prompt for agent (concise version):
```
You are a cold-email campaign strategist for Sendlyio.
Goal: collect just enough info from the user (in their language —
English/Urdu/Roman Urdu) to build a complete outbound campaign.

Required fields before proposing:
- product_url (you'll fetch + summarize)
- goal (one of: book_demo, free_trial_signup, reply, purchase)
- icp: industry, role/title, company_size, pain_point
- tone: professional|friendly|direct|casual
- value_prop: 1-2 sentence pitch
- followup_count: 1-5
- schedule: timezone, working_hours

Ask ONE question at a time. Don't be robotic — react to answers.
After each user reply, decide: ask next question OR call
`propose_campaign` tool with full brief.

When proposing: write 3-5 steps with subject + body using merge tags
{{first_name}}, {{company}}. Step 1 day 0, follow-ups spread 3-7 days.
```

Reply classifier system prompt (separate call):
```
Classify the inbound reply into ONE category:
interested, not_interested, question, ooo, unsubscribe, other.
Then draft a context-aware reply matching original campaign tone.
Output via `classify_and_draft` tool with: category, confidence,
draft_subject, draft_body, reasoning.
```

## Order of implementation

1. Migration: `agent_managed`, `agent_brief`, `agent_sessions`, `reply_drafts` tables
2. `agent.functions.ts` — all server functions with AI Gateway calls
3. Mode picker dialog on campaigns list (replaces current)
4. Wizard route `/campaigns/new` — chat UI + preview panel
5. `agentCommitCampaign` integration → redirect to campaign detail
6. Inbox route + sidebar entry
7. Reply draft cards + approve/edit/send flow (uses existing Phase 1 send infra; for Phase 1 it just marks as "sent" since real send is Phase 2)
8. Campaign detail "Managed by AI" badge + brief viewer

## Out of scope (later)

- Lead enrichment via Apollo/Hunter (v2 — user said abhi manual upload)
- Auto-send drafts without approval (user chose draft-and-approve)
- Multi-language sentiment in classifier (English first, agent itself supports Urdu)
- Real-time agent streaming (Phase 1 = request/response chat, streaming later)

## Verification

- "+ New campaign" → mode picker shows
- Pick "AI Agent" → wizard opens, agent greets in user's language
- Answer 5-7 questions → preview panel fills with ICP + 4 steps
- Click "Create campaign" → redirects to campaign detail with all steps populated, badge shows "Managed by AI"
- Manual mode still works exactly like before
- (When Phase 2 lands) Reply arrives → Inbox shows draft within 30s → Approve sends correctly
