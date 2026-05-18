## Heads-up: Phase 6.7 is already done

The SMTP connect dialog at `/inboxes` already has full IMAP fields — host, port, username, password, plus per-provider presets (Gmail/Outlook/Zoho/Custom) that autofill IMAP servers. `connectSmtpInbox` already encrypts and persists `imap_*` columns, and there's already a "no IMAP configured" warning on inboxes missing it. Nothing to ship for 6.7. Skipping straight to your next item.

---

## Phase 6.8 — Actually send approved reply drafts

### Current state

`approveDraft` in `src/lib/agent.functions.ts` just flips `reply_drafts.status = "sent"` and stamps `sent_at`. No email goes out. The user clicks **Approve & send** and nothing actually lands in the lead's inbox.

### What changes

Rewrite `approveDraft` so that "approve" really sends.

1. Load the `reply_drafts` row + join the underlying data we need:
   - `email_id` → original `emails` row (gives us `inbox_id`, `thread_id`, `message_id`, `subject` for threading)
   - `lead_id` → `leads.email` (the recipient)
   - `inbox_id` from the original email → full `inboxes` row (provider + creds)
2. Pick the sender:
   - `inbox.provider === "gmail"` → `sendViaGmail`
   - `inbox.provider === "smtp"` → `sendViaSmtp`
3. Build the message with proper threading so it shows up as a real reply in the lead's mail client:
   - `to`: lead email
   - `subject`: `draft_subject` (already prefixed `Re:` by the AI)
   - `text`/`html`: `draft_body`
   - `inReplyTo`: original `emails.message_id`
   - `references`: same
   - Reuse the existing `BuildArgs` shape from `message-builder.server.ts` — it already supports `inReplyTo` / `references`.
4. On success: update `reply_drafts` → `status = sent`, `sent_at = now()`. Also insert an `emails` row with `step_order = -1` (or a `manual_reply` marker) so the conversation is logged and counts toward the inbox's daily total — optional but matches how outbound is tracked.
5. On failure: surface the error to the UI via the existing `toast.error` flow (server fn throws → `useServerFn` rejects). Do NOT silently mark as sent.

### Guard rails

- Refuse to send if the draft's `status` is already `sent` or `dismissed` (idempotency).
- Refuse if `draft_body` is empty (already enforced client-side, double-check server-side).
- If the original `inbox` has been disconnected (`status !== "active"`), throw a clear error.
- Respect suppressions: if `lead.email` is in `suppressions` for this user, refuse.

### Out of scope

- Editing draft before send is already wired via `updateDraft` — no change.
- Auto-send (no human approval) — not in this phase, keep the approval gate.
- Re-classification of the reply if user edits subject/body — not needed.

### Test plan

1. From `/replies`, click an existing draft (or use the **Test with sample reply** dialog to seed one tied to a real campaign + lead with a real inbox).
2. Click **Approve & send**.
3. The lead's inbox should receive the email **in the same thread** as the original outreach.
4. `reply_drafts.status = sent`, `sent_at` populated.
5. Sending via a disconnected inbox or a suppressed lead returns a clear error toast.

### Files touched

- `src/lib/agent.functions.ts` — rewrite `approveDraft` handler.
- No UI changes (the `/replies` page already handles success + error toasts).

Approve to proceed.