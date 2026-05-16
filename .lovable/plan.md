## Problem

CSV upload sb rows reject kar raha hai kyunki validation bohat strict hai:

1. **`first_name` mandatory hai** (`min(1)`) — agar CSV main first_name column nahi hai ya empty hai, har row fail ho jati hai → "No valid rows".
2. **`website` / `linkedin` ko valid URL hona chahiye** — agar koi `example.com` (https:// ke baghair) likhe to fail.
3. **Email me extra space, capital letters, ya BOM character** (Excel se export hua CSV main pehla header `\ufeffemail` ban jata hai → `r.email` undefined → reject).
4. **Sirf CSV support hai**, XLSX/XLS upload pe parser empty rows return karega.
5. Error message generic hai — user ko pata nahi q reject hua.

## Fix (sirf `src/routes/_authenticated/leads.tsx`)

### 1. Validation relax karo
- `first_name` ko optional banao (jaisa first_name DB main bhi nullable hai).
- `website` / `linkedin` ke liye agar user `domain.com` likhe to auto `https://` prepend kar do parse se pehle, warna empty treat karo (reject mat karo poori row).

### 2. BOM strip + case-insensitive headers
- `parseCsv` main pehli line se `\ufeff` strip karo.
- Headers already lowercase ho rahe, lekin email lookup `r.email?.trim()` karo.

### 3. Behtar error reporting
- Jab `valid.length === 0`, count karo kitne rows main email missing tha vs invalid email format vs dusra reason, aur toast main dikhao:  
  e.g. *"0 valid rows. 12 rows main email column khali tha. CSV header check karo."*
- Jab kuch valid + kuch invalid, dono dikhao: *"45 imported, 3 skipped (invalid email)"*.

### 4. XLSX support (optional, recommend)
- `xlsx` package ya `papaparse` add karke `.xlsx`/`.xls` bhi parse karo. Agar user chahe to ye add karunga, warna sirf CSV ke instructions clear karne ke liye dialog main note add karunga: *"Sirf .csv files. Excel se 'Save As → CSV UTF-8' karein."*

## Question

XLSX support add karun ya sirf CSV validation/error fix karun? (XLSX add karna behtar UX hai, ek small dep lagega.)
