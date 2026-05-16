## Problem

"Connect Gmail" button calls `startGoogleOAuth` (in `src/lib/google-oauth.functions.ts`), which builds this URL and redirects you to Google:

```
https://accounts.google.com/o/oauth2/v2/auth
  ?client_id=$GOOGLE_OAUTH_CLIENT_ID
  &redirect_uri=https://<current-host>/api/oauth/google/callback
  &scope=...gmail.send gmail.readonly...
```

Google shows a 404 / "Error 400: redirect_uri_mismatch" / "The OAuth client was not found" page in two cases:

1. The `redirect_uri` is not in the **Authorized redirect URIs** list of the OAuth client.
2. `GOOGLE_OAUTH_CLIENT_ID` is wrong / belongs to a deleted client.

Because this flow needs Gmail scopes (`gmail.send`, `gmail.readonly`), it must keep using your own Google Cloud OAuth client — Lovable's managed Google sign-in only covers `email/profile` and can't replace this.

## Fix

### 1. Add redirect URIs in Google Cloud Console

Google Cloud Console → APIs & Services → Credentials → your OAuth 2.0 Client ID (Web application) → **Authorized redirect URIs**, add all of these (one per environment you use):

```
https://sendlyio.com/api/oauth/google/callback
https://www.sendlyio.com/api/oauth/google/callback
https://sendly-ai-spark.lovable.app/api/oauth/google/callback
https://id-preview--70ee80aa-bed9-4248-bdfd-7e3c86b23189.lovable.app/api/oauth/google/callback
http://localhost:3000/api/oauth/google/callback
```

Also under **Authorized JavaScript origins**, add the same hosts without the path.

Save and wait ~1 min for Google to propagate.

### 2. Verify OAuth consent screen

Same project → OAuth consent screen:
- App is **not deleted**, publishing status is **Testing** or **In production**.
- If **Testing**, add the email you're signing in with to **Test users** (otherwise Google blocks with "access_denied" / a 403-style page).
- Scopes include: `.../auth/userinfo.email`, `.../auth/userinfo.profile`, `https://www.googleapis.com/auth/gmail.send`, `https://www.googleapis.com/auth/gmail.readonly`.

### 3. Verify the secrets match

In Lovable Cloud → Secrets, confirm:
- `GOOGLE_OAUTH_CLIENT_ID` = the **Client ID** shown for that OAuth client (ends in `.apps.googleusercontent.com`).
- `GOOGLE_OAUTH_CLIENT_SECRET` = the matching secret from the same client.

If the client was recreated, the old ID/secret will give "The OAuth client was not found" — re-paste the current values.

### 4. Retry

Open `/inboxes`, click **Connect Gmail**. You should now land on Google's account chooser, grant scopes, and get redirected back to `/inboxes?connected=gmail`.

---

## What I will NOT do in code

The OAuth flow itself is correct — the failure is purely Google-side configuration (redirect URI allowlist / client ID). No code changes are needed unless, after the steps above, the callback hits `/api/oauth/google/callback` and fails there — in which case I'd inspect server logs and adjust.

## Tell me when ready

Reply once you've added the redirect URIs (and confirmed the client ID matches), and I'll verify the flow end-to-end and check server logs if anything still errors.