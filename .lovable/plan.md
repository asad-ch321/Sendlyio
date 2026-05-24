
# Google OAuth BYOC Setup — Lovable Consent Screen Hatanay Ke Liye

Aap ke project mein `GOOGLE_OAUTH_CLIENT_ID` aur `GOOGLE_OAUTH_CLIENT_SECRET` secrets toh already set hain — lekin ye Lovable Cloud ki **Authentication Settings** mein configure nahi hain. Sirf secrets save karne se kaam nahi banta; unhe Google Auth Provider section mein paste karna zaruri hai.

Ye plan koi code change nahi karta — sirf aap ko exact steps batata hai jo aap ko khud Google Cloud Console aur Lovable Cloud dashboard mein karne hain.

---

## Step 1: Callback URL copy karein

1. Lovable Cloud dashboard kholein → **Users → Authentication Settings → Sign In Methods → Google**
2. "Use your own credentials" / BYOC option select karein
3. Wahan ek **Callback URL** show hoga, ye kuch is tarah hoga:
   ```
   https://knxaoqkybrnufpfnwzwm.supabase.co/auth/v1/callback
   ```
4. Ise copy karke notepad mein rakhein. Tab abhi band mat karein.

## Step 2: Google Cloud Console — OAuth Consent Screen

1. https://console.cloud.google.com/ kholein
2. Upar se ek project banayein ya existing select karein (naam: "Sendlyio")
3. Left menu → **APIs & Services → OAuth consent screen**
4. **User Type**: External select karein → Create
5. Bharein:
   - **App name**: Sendlyio
   - **User support email**: aap ka email
   - **App logo**: optional (sendlyio.com ka logo upload kar sakte hain)
   - **App domain → Application home page**: `https://sendlyio.com`
   - **Authorized domains**: `sendlyio.com` aur `lovable.app` dono add karein
   - **Developer contact**: aap ka email
6. **Scopes** page → "Add or Remove Scopes" → ye 3 select karein:
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `openid`
7. **Test users** skip karein (ya apna email add karein testing ke liye)
8. **Publish App** click karein taa ke status "In production" ho jaye (warna sirf test users sign in kar paayenge)

## Step 3: OAuth Client ID create karein

1. Left menu → **APIs & Services → Credentials**
2. **+ Create Credentials → OAuth client ID**
3. **Application type**: Web application
4. **Name**: Sendlyio Web
5. **Authorized JavaScript origins** mein ye add karein:
   ```
   https://sendlyio.com
   https://www.sendlyio.com
   https://sendly-ai-spark.lovable.app
   ```
6. **Authorized redirect URIs** mein Step 1 wala callback URL paste karein:
   ```
   https://knxaoqkybrnufpfnwzwm.supabase.co/auth/v1/callback
   ```
7. **Create** click karein
8. Popup mein **Client ID** aur **Client Secret** dikhenge — dono copy karein

## Step 4: Lovable Cloud mein paste karein

1. Wapas Lovable Cloud → **Authentication Settings → Sign In Methods → Google**
2. **Client ID** field mein paste karein
3. **Client Secret** field mein paste karein
4. **Save** karein

## Step 5: Test

1. Incognito window kholein
2. `https://sendlyio.com/signup` pe jaayein
3. "Continue with Google" click karein
4. Ab seedha Google ki **"Sign in to Sendlyio"** screen aayegi — Lovable wali consent screen nahi aayegi ✅

---

## Agar kahin atak jaayein

Jis step pe atak jaayein, **screenshot bhej dein** — main exactly wahi se solve kar dunga. Sab se common issues:
- "Authorized domains" mein domain accept nahi ho raha → pehle Search Console mein verify karna pad sakta hai
- "Access blocked: app not verified" → consent screen "Publish App" karna bhool gaye
- Redirect URI mismatch → Step 1 ka URL exactly copy nahi hua

Agar aap chahein toh main pehle confirm karne ke liye **Step 1 ka callback URL aap se mangwa lun** taa ke wo bilkul match karta ho jo Lovable Cloud show kar raha hai. Bas batayein "Step 1 done" aur callback URL paste kar dein.
