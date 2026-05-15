# Gmail OAuth — User Inbox Connection

Users apne Gmail accounts connect kar sakenge taake unke behalf se cold emails bhejne aur replies read karne ka access mil jaye.

## Kya banega

### 1. OAuth flow (3 endpoints)
- **`/api/oauth/google/start`** — User ko Google consent screen pe bhejta hai (state token + scopes ke saath)
- **`/api/oauth/google/callback`** — Google se code receive karta hai, access + refresh token exchange karta hai, DB mein save karta hai
- **Disconnect** server function — token revoke + DB row delete

### 2. Database changes
`inboxes` table mein columns add honge (agar already nahi hain):
- `provider` (`gmail` | `outlook` | `smtp`)
- `oauth_access_token` (encrypted)
- `oauth_refresh_token` (encrypted)
- `oauth_expires_at` (timestamp)
- `oauth_scope` (text)
- `email_address` (Gmail se fetch hoke)

RLS: sirf owner read/write kar sake.

### 3. Token refresh helper
Server-side helper jo expired access token automatically refresh kare using refresh token — har Gmail API call se pehle check.

### 4. UI updates (`/inboxes` page)
- "Connect Gmail" button → `/api/oauth/google/start` pe redirect
- Connected inbox card → email address, status (active/expired), disconnect button
- Success/error toast callback ke baad

### 5. Test endpoint
Ek simple server function jo connected inbox se profile fetch kare (`gmail.users.getProfile`) — verify karne ke liye ki connection working hai.

## Technical notes (developer-facing)

- **Scopes requested**: `userinfo.email`, `userinfo.profile`, `gmail.send`, `gmail.readonly`
- **State parameter**: Random nonce + user ID, stored in HTTP-only cookie, validated on callback (CSRF protection)
- **Token encryption**: Use `crypto` module with a key derived from a new `OAUTH_TOKEN_ENCRYPTION_KEY` secret (will be added if needed)
- **Server routes**: `src/routes/api/oauth/google/start.ts` and `callback.ts` (TanStack server routes, not edge functions)
- **Refresh logic**: Helper in `src/lib/gmail.server.ts`, called by any server fn before Gmail API request
- **Send email**: New server fn `sendCampaignEmail` will use `messages.send` with base64url RFC2822 message

## Out of scope (later phase)

- Actually sending campaign emails (just connection setup for now)
- Reply detection / IMAP polling
- Microsoft/Outlook OAuth (separate phase)
- Production Google verification submission

## Confirm before I build

Kya aap ready ho ki main ye sab implement karun? Ek baar "haan" bolo to main step-by-step build start karunga.
