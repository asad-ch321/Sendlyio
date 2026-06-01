# Gmail Connect Fix — "Access blocked: This app's request is invalid"

## Root cause

Yeh error **Google ke taraf se** aata hai (app code se nahi). Iska matlab Google Cloud Console me jo OAuth client (`GOOGLE_OAUTH_CLIENT_ID`) configured hai, uske settings app ke actual request se match nahi karte. Code bilkul theek hai — koi code change nahi chahiye.

App ka redirect URI hardcoded hai:
```
https://sendly-ai-spark.lovable.app/api/oauth/google/callback
```
(file: `src/lib/oauth-origin.server.ts`)

Aur scopes request hote hain: `userinfo.email`, `userinfo.profile`, `gmail.send`, `gmail.readonly`.

"Access blocked / request is invalid" generally in 3 wajah se aata hai:
1. **Redirect URI** Google OAuth client me whitelisted nahi
2. **Gmail API** Google Cloud project me enabled nahi
3. App **Testing mode** me hai aur aapka Google account test users me add nahi, ya sensitive scopes (gmail.*) bina verification ke external users ko block ho rahe hain

## Fix steps (Google Cloud Console me — koi code edit nahi)

Aap apne Google Cloud project me jaayein jahan ye OAuth client banaya tha:

### 1. Authorized redirect URIs
APIs & Services → Credentials → apna OAuth 2.0 Client ID kholein → **Authorized redirect URIs** me ye exact URL add karein:
```
https://sendly-ai-spark.lovable.app/api/oauth/google/callback
```
(Trailing slash nahi, exact spelling.) Save karein.

### 2. Authorized JavaScript origins (optional but recommended)
```
https://sendly-ai-spark.lovable.app
https://sendlyio.com
https://www.sendlyio.com
```

### 3. Gmail API enable
APIs & Services → Library → "Gmail API" search → **Enable**.

### 4. OAuth consent screen
APIs & Services → OAuth consent screen:
- Scopes list me `gmail.send` aur `gmail.readonly` (restricted scopes) present hone chahiye
- Agar app **Testing** status me hai: apna Google account **Test users** me add karein, ya app ko **Publish** kar dein (production)
- Production publish karne ke liye Google ko verification ke liye submit karna padta hai for gmail.* scopes — beta/testing ke liye Test users add karna sabse fast hai

### 5. Retry
Save karne ke ~1 minute baad sendlyio.com pe Connect Gmail dobara try karein.

## Agar phir bhi fail ho

Mujhe screen ka exact error text bhejein (jo Google's red error page me "Error 400" ke neeche details ya "Show error details" me dikhta hai — usually `redirect_uri_mismatch`, `invalid_client`, `access_denied`, ya `admin_policy_enforced`). Us specific code se main exact fix bata dunga.

## What I will NOT change

- App code (`google-oauth.functions.ts`, `oauth-origin.server.ts`, callback route) — sab correct hai
- `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` secrets — abhi set hain
- Redirect URI ya domain logic
