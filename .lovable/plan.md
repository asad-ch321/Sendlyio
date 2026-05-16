## Roadmap simplify karna

**Public roadmap page (`/roadmap`)** me changes:

1. **Shipped tab hata do** — sirf 2 tabs rahenge:
   - **Planned** (users vote kar sakte hain)
   - **In Progress** (users vote kar sakte hain)

2. **Voting enable on In Progress** — abhi sirf Planned items pe vote hota hai (shipped pe disabled tha). Ab dono tabs pe vote enabled hoga.

3. **Shipped items list se filter out** — agar koi item shipped status me hai, woh public roadmap pe show hi nahi hoga.

4. **Default tab** "Planned" hi rahega.

### Admin page pe kya hoga?

`/admin/roadmap` page pe **Shipped status option rakhna hai ya nahi?**

- **Option A:** Admin pe "Shipped" option rehne do (taake admin item ko shipped mark karke public se hide kar de — soft archive ki tarah).
- **Option B:** Admin se bhi Shipped hata do, sirf Planned/In Progress — shipped items ke liye admin direct delete kare.

Mera suggestion: **Option A** — kyunki shipped items ka record rehna chahiye database me (kab build hua, kitne votes the), bas public se hidden.

### Files affected
- `src/routes/_authenticated/roadmap.tsx` — Shipped tab remove, items filter, vote button shipped check hatao
- `src/routes/_authenticated/admin.roadmap.tsx` — Option A me koi change nahi; Option B me Shipped option hatao

Confirm karo Option A ya B, phir implement kar deta hoon.