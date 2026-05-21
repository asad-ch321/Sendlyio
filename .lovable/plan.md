# Fix Google OAuth "Homepage requirements" verification

## Masla

Google verification team keh raha hai:

> Your home page website is not registered to you.
> Verify ownership of your home page.

Matlab: OAuth consent screen mein jo homepage URL diya hua hai (`https://sendlyio.com`), woh **us Google account** se Search Console mein verified nahi hai jo aap ke Google Cloud project ka owner hai.

Currently `src/routes/__root.tsx` mein ek `google-site-verification` meta tag already mojood hai (token: `dNeeanXMiWQiKq3b1V16izRI-...`) — lekin ye **kisi aur Google account** se add hua tha (purana Search Console connector). Google verification team ko us Google account se verify chahiye jo GCP project ka owner hai (aap ka apna).

## Solution (2 raaste)

### Option A — Recommended: Manual verification via apke Google Cloud account

Aap khud Search Console se kar sakte hain (5 minute):

1. https://search.google.com/search-console pe jayein **usi Google account se jo GCP project ka owner hai**
2. "Add Property" → URL prefix → `https://sendlyio.com/`
3. Verification method choose karein:
   - **HTML tag** (recommended) — Google ek `<meta name="google-site-verification" content="XXX">` dega
   - Ya **DNS TXT record** — domain registrar mein add karna padega
4. Token mujhe bhej dein, main `__root.tsx` mein existing tag ki jagah update kar dunga
5. Site publish karein (Publish button)
6. Search Console pe "Verify" press karein
7. Google verification team ko email reply karein: "Homepage ownership verified in Search Console"

### Option B — Lovable connector se automatic (agar Search Console connector aap ke owner Google account se linked hai)

Main automatically kar sakta hun, lekin pehle confirm karna hoga ke jo Google Search Console connection Lovable mein linked hai **woh wahi Google account hai jo Google Cloud project ka bhi owner hai**. Agar haan, to:

1. Main connector API se naya verification meta token request karunga
2. `__root.tsx` mein existing token replace kar dunga
3. Aap Publish karenge
4. Main Google ko "verify" call kar dunga aur sendlyio.com Search Console mein add ho jayegi
5. Aap Google verification team ko reply karein

## Sawal

Mujhe batayein:

- **Option A ya B?**
- Agar B: confirm karein ke Lovable mein jo Google Search Console connection hai woh **same account hai jisne GCP project banaya tha** (yahi account verification email bhi receive kar raha hai)?
- Aap ka OAuth consent screen mein homepage URL kya diya hua hai — `https://sendlyio.com` ya `https://www.sendlyio.com`?

## Technical scope (Option B select hone par)

- Edit: `src/routes/__root.tsx` line 57 — `google-site-verification` content value update
- API calls: Search Console connector ke `siteVerification/v1/token` + `siteVerification/v1/webResource?verificationMethod=META` + `webmasters/v3/sites/{url}` PUT
- Koi DB ya backend change nahi
- Publish required (frontend change live hone ke liye)
