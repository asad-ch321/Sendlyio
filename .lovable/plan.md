
# LinkedIn 30-Day Content Pack — Files Only

App me kuch change nahi hoga. Sirf downloadable content files banenge `/mnt/documents/sendlyio-linkedin-pack/` me.

## Output

```
sendlyio-linkedin-pack/
├── captions.docx              # All 30 captions + hashtags + post metadata
├── graphics/
│   ├── day-01.png             # Single 1080×1080
│   ├── day-02.png
│   ├── day-03-cover.png       # Carousel covers + slides
│   ├── day-03-slide-1.png
│   ├── day-03-slide-2.png
│   ├── ... (etc for all carousel days)
│   └── day-30.png
└── README.txt                 # How to use, posting schedule, hashtag notes
```
Aur ek `sendlyio-linkedin-pack.zip` bhi taa-ke ek hi click me sab download ho jaye.

## Graphics

- 1080×1080 PNG (LinkedIn square feed)
- Light theme: white/cream bg (#fafaf9) + violet gradient accents (#7c3aed → #a855f7 → #ec4899)
- Inter / Geist font (system fallback fine)
- Sendlyio logo mark top-left har graphic me
- 16 reusable Python templates (Pillow) banayenge — har Day apna template + content use karega:
  1. CenterStatement (Day 1)
  2. PollCard (Day 2)
  3. CarouselCover + ReasonSlide + CTASlide (Day 3, 6, 8, 14, 18, 22, 27)
  4. SplitStatement (Day 4)
  5. FeatureChecklist (Day 5, 12)
  6. NumberedList (Day 7, 25)
  7. QuoteCard (Day 9, 20)
  8. CTAButtonCard (Day 10)
  9. StepFlow (Day 11, 23)
  10. BigStatCard (Day 13, 24)
  11. MilestoneCard (Day 15, 30)
  12. NotThis (Day 16)
  13. CompareCard (Day 17, 26)
  14. TierBars (Day 19)
  15. QuadrantCard (Day 21)
  16. CalendarCard (Day 28)
  17. UrgencyCard (Day 29)

Carousel posts (Days 3, 6, 8, 14, 18, 22, 27) ke har slide alag PNG hoga.

## Captions Doc (DOCX)

Har post ek section:
- **Day N · Goal · Format** (heading)
- **Title:** ...
- **Caption:** full caption text
- **Hashtags:** `#ColdEmail #Sendlyio + 3 relevant`
- **Graphic file(s):** `day-XX.png` (referenced filenames)
- Divider

## Tech

- Python + Pillow for graphics (no AI image gen — clean typographic designs, fast, deterministic)
- python-docx for captions doc
- Inter/Geist fonts download karenge (Google Fonts) for consistent typography
- Final QA: convert sample 3-4 PNGs to inspect — alignment, contrast, no clipping

## Hashtag Set

Base: `#ColdEmail #Sendlyio`
+ 3 per post from: `#B2B #SaaS #Outreach #Deliverability #Founders #SalesTips #LeadGen #Email #StartupTools #Growth #Agency #Marketing #BookMeetings`

## Out of Scope

- App code me kuch change nahi
- Founder photo Day 20 — placeholder quote design (real photo baad me swap kar sakte ho)
- LinkedIn API se auto-post nahi — manual upload
