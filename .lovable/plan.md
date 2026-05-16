I found the root cause: the app is generating the Google OAuth URL with `redirect_uri=http://localhost:8080/api/oauth/google/callback` even though you clicked it from the Lovable preview/custom domain. Google then redirects to the wrong callback URL, so the app receives an incomplete callback and shows `missing_params`.

Plan:

1. Update the Gmail OAuth start function
   - In `src/lib/google-oauth.functions.ts`, derive the redirect origin from forwarded/public request headers instead of the internal dev host.
   - Expected redirect URI after fix: `https://<current-preview-or-domain>/api/oauth/google/callback`.

2. Update the Gmail OAuth callback route
   - In `src/routes/api/oauth/google/callback.ts`, use the same public-origin logic when exchanging the Google code for tokens.
   - This is required because Google checks that the token-exchange `redirect_uri` exactly matches the one used at the start.

3. Improve the user-facing error
   - Keep the current `missing_params` handling, but make the toast more helpful for OAuth callback problems instead of showing only the raw code.

4. Verify
   - Confirm the generated Google OAuth URL no longer contains `localhost:8080`.
   - You may still need to add the final callback URLs in Google Cloud Console, but this code fix removes the current wrong localhost redirect.