## Phase 6.2 — Unsubscribe + List-Unsubscribe (gap fix only)

After reading the code, most of 6.2 is **already implemented**:
- Footer unsubscribe link — in `message-builder.server.ts`
- `List-Unsubscribe` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers — in Gmail and SMTP senders
- `unsubscribe_tokens` table + GET unsubscribe page — done
- Suppressions upsert + lead status update — done

**The only gap:** Gmail's one-click button sends a **POST** request to the `List-Unsubscribe` URL, but `/api/public/unsubscribe` only handles GET. Without a POST handler, Gmail's one-click silently fails (and may downgrade the sender's trust).

### Change

**File:** `src/routes/api/public/unsubscribe.ts`

Add a `POST` handler alongside the existing `GET`:
- Reads token from query string `?t=...` (per RFC 8058 — Gmail appends it to the URL)
- Same lookup → suppressions upsert → lead status update as GET
- Returns `200 OK` with empty body (no HTML needed for one-click)
- Reuse a shared `processUnsubscribe(token)` helper so GET and POST share logic

### Out of scope

- Token generation (already wired in send pipeline)
- Footer rendering (already in message-builder)
- Custom footer text (deferred)

### Test plan

1. `curl -X POST "https://<preview-url>/api/public/unsubscribe?t=<real-token>"` → 200, suppression row created
2. Existing GET flow still works (visit the `/unsubscribe?token=...` confirm page)
3. Send a real email to a Gmail inbox → "Unsubscribe" button appears next to sender name → click → confirms within Gmail UI

Approve to proceed.
