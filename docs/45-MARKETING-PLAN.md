# Marketing plan — Mobile Shop by OOP Solutions

Written 2026-11-30. **Posting starts 2026-12-22** (owner 2026-12-22: the plan was not started yet,
work on it starts today) — day 1 of §4 is Tuesday 2026-12-22, day 30 is Wednesday 2027-01-20.
Goal: the software shopkeepers name first when someone asks "mobile shop ka software kaun sa?".

Written from what the product does today (landing page, `llms.txt`). Every number about reach,
cost or results is left for you to fill from your own accounts — none is guessed here.
`[…]` marks a blank only you can fill (price, city, a client's name).

---

## 1. What we say (positioning)

**One line:** *Pakistan ki mobile, laptop aur accessories dukaan ka software — Urdu mein, mobile par, internet ke baghair bhi.*

**Three reasons a shopkeeper switches (use these, in this order, everywhere):**
1. **Used mobile ka darr khatam** — CNIC scan, PTA / IMEI check, bechne wale ka dastakhat, har phone ki history IMEI se.
2. **Udhaar aur hisaab saaf** — har dealer / customer ka khata, kis se lene hain, kis ko dene hain, munafa roz ka.
3. **Apni zaban, apna tareeqa** — Urdu, Roman Urdu, English; Android app, web, aur Windows PC par offline.

**About "No. 1":** do not write "Pakistan's #1" in an ad or on the site until there is something to
point at (number of shops, a named ranking). Meta and Google can reject a superlative that has no
proof, and one competitor's screenshot undoes it. Until then say what is checkable:
"Urdu + Roman Urdu + English", "Android, web aur offline", "used mobile ki CNIC / IMEI verification".
The day you pass a round number of shops, that number becomes the headline ("[N]+ dukaanen").

**Never promise** (the product does not do it, or it was not run): live FBR posting as tested,
printing straight from the app without the phone's print window, a printer model as "tested"
unless it was, WooCommerce / courier sync.

**Audiences:**

| Who | What hurts | Lead with |
|---|---|---|
| Used-mobile dealer | chori ka phone, police, seller mukar jaye | verification + signed declaration |
| New-mobile shop | PTA / Non-PTA stock, dealer khata | IMEI stock, khata, bills |
| Accessories shop | hazaron items, dozen / carton, rate yaad nahi | built-in items list, variants, barcode stickers |
| Laptop shop | specs, serial, gaming / used | laptop models built in, serial-wise stock |
| Dealer / wholesaler | 50 pieces ek bill, shops ka udhaar | several pieces in one entry, khata |
| Repair counter | job kahan hai, lab ka hisaab | job sheet, repair sticker, status link |

---

## 2. Channels and what each is for

| Channel | Job | Rhythm |
|---|---|---|
| **Facebook Page** (OOP Solutions / Mobile Shop) | main home, ads run from here, reviews | 5 posts / week |
| **Facebook groups** (mobile dealers, city markets) | where dealers already talk | 2 useful posts / week, answer questions daily |
| **WhatsApp Business** (+ Channel, catalogue, status) | every lead ends here; demos, keys, support | status daily, channel 3 / week |
| **TikTok** | reach to shopkeepers and their staff | 4 short videos / week |
| **YouTube** (Shorts + full tutorials) | search ("mobile shop software"), trust, training | 2 Shorts + 1 tutorial / week |
| **Instagram** | same reels and carousels, younger owners | cross-post |
| **Google Business Profile** | "software near me", reviews, map | 1 update / week |
| **LinkedIn** (company page) | distributors, chains, credibility | 1 post / week |

**Set-up, once (same on every profile):**
- Name: `Mobile Shop Software — OOP Solutions`. Same logo, same cover, same phone (+92 334 1500888, as on the Google Business Profile), same link.
- Link: `https://mobileshop.oopsolutions.com/welcome?utm_source=<channel>&utm_medium=social` (one per channel, so you see where shops come from).
- Bio: `Mobile, laptop aur accessories dukaan ka software. Urdu / Roman / English. Android + Web + Offline. Demo ke liye WhatsApp.`
- WhatsApp Business: greeting message, away message, quick replies (`/demo`, `/price`, `/app`, `/offline`), catalogue with three items (Web, Android app, Windows offline) and their links — the same three links the control room's card sends.
- Pin on every profile: a 60-second "yeh software kya karta hai" video.

---

## 3. Content pillars (what we post)

1. **Dard → hal (40%)** — one shop problem, one screen that solves it. "Chori ka phone khareed liya?" → verification.
2. **Feature in 30 seconds (25%)** — screen recording with voice: bill design, sticker, khata, stock by brand.
3. **Proof (15%)** — a real shop using it (with permission), a WhatsApp review, before / after of a register.
4. **Sikhana (15%)** — things a shopkeeper wants anyway: PTA check kaise, IMEI kaise dekhein, FBR ki list mein dukaan ko kya chahiye (the FBR guide), kaun sa printer (the printer guide).
5. **Offer (5%)** — free demo, trial, [price / launch offer].

Rule of thumb: four useful posts for every one that sells.

---

## 4. First 30 days (2026-12-22 → 2027-01-20)

**The dated calendar is the sheet:** `docs/marketing/social-calendar-30-days.csv` (and its PDF
`Mobile-Shop-Social-Posting-Plan.pdf`) has a `post_date` on every row from 2026-12-22 — import it
into Google Sheets as `docs/marketing/n8n/README.md` says and the n8n drafts start on that date. To
move the start, rebuild it: `START=2027-01-04 python build_social_plan.py` in `docs/marketing/`.
The table below is the same month in short; the sheet's captions are the ones to post.

**Today (22 Dec) and this week, before the posts pile up:**
1. Profiles of §2 set up the same everywhere (name, logo, bio, link with `utm_source`, the phone).
2. WhatsApp Business: greeting, away message, quick replies `/demo` `/price` `/app`.
3. The module videos are ready in `docs/videos/` (one per module, phone size, Roman Urdu captions):
   post day 1's video today, pin it, and use the rest as the "Feature in 30 seconds" posts.
4. Three shopkeepers asked for a one-line review (for days 13 and 26).
5. Google Search Console + Google Business Profile (§9, "Do this week").

**Dates to use:** 25 Dec (Quaid Day — a respectful post, no selling), 1 Jan 2027 ("Naya saal, naya
hisaab — register se software par"), the first week of January (shops close the year's accounts:
reports, khata PDF, stock sheet).

**Shipped since this plan was written — material for month 2** (each has a video in `docs/videos/`
or is one tap from one): repairs in one place (job → lab → delivery, five tabs); cash & bank day by
day ("subah kitne thay, kitne aaye, kitne gaye, ab kitne"); "Minus kyun?" — a figure below zero
explained; a WhatsApp button with a ready message on every bill, khata and report; every list as
cards or a table; colours by action; the udhaar limit per customer; orders to suppliers; the salary
and commission sheet; warranties ending soon; the price guide when buying; a faulty phone sold or
given on amanat with its faults said; a receipt for every payment; partners' expenses; old stock
with its cost corrected. Never post the offline Android app — it is a trial (ADR-196).

| Day | Post | Format | Pillar |
|---|---|---|---|
| 1 | "Aaj se": what the software is, the three links | 60 s video, pinned | intro |
| 2 | Chori ka phone khareedne se kaise bachein | carousel (5) | 1 |
| 3 | 30 s: sale bill in 12 designs | reel / short | 2 |
| 4 | Udhaar register vs khata on the phone | before / after image | 1 |
| 5 | PTA / IMEI check kaise karte hain | short + caption | 4 |
| 6 | Accessories shop: dozen / carton mein khareed, piece mein bech | reel | 2 |
| 7 | Week's question box: "aap ka sab se bara masla?" | poll / question | engagement |
| 8 | Salesman ko munafa nahi dikhna chahiye — staff switches | carousel | 1 |
| 9 | Android app install in 40 s | reel | 2 |
| 10 | Internet nahi? Windows PC par offline | image + link | 2 |
| 11 | Laptop shop: specs aur serial ke saath stock | reel | 2 |
| 12 | Kaun sa printer lein? (printer guide) | carousel + link | 4 |
| 13 | First review / shop visit | photo or video | 3 |
| 14 | Free demo — WhatsApp par message karein | offer image | 5 |
| 15 | Price sticker with barcode in 6 designs | reel | 2 |
| 16 | Dealer ka khata: full ledger PDF WhatsApp par | reel | 2 |
| 17 | Repair job: customer ko status link | reel | 2 |
| 18 | FBR: dukaan ko kya lana hota hai (FBR guide) | carousel + link | 4 |
| 19 | Security PIN: munafa aur khata par taala | reel | 1 |
| 20 | "Ek din, ek dukaan": morning to closing on the software | 2–3 min video | 3 |
| 21 | Q&A: this week's WhatsApp questions answered | video | engagement |
| 22 | Stock by brand → model, kitne piece, kitni value | reel | 2 |
| 23 | Used phone: seller ka dastakhat screen par | reel | 1 |
| 24 | Returns: wapsi ka hisaab khud theek | carousel | 1 |
| 25 | Reports: PDF / Excel, columns apni marzi ke | reel | 2 |
| 26 | Second review | photo / video | 3 |
| 27 | Urdu / Roman / English — ek button | reel | 2 |
| 28 | 10 cheezein jo register nahi kar sakta | carousel | 1 |
| 29 | Full tutorial: pehla din (purchase → sale → khata) | YouTube 8–10 min | 4 |
| 30 | Month's offer + what is coming | image | 5 |

From month 2: keep the weekly shape (Mon problem, Tue feature, Wed teach, Thu feature, Fri proof,
Sat offer / Q&A) and repeat the best five posts as ads.

---

## 5. Captions ready to use

Write captions in **Roman Urdu** (it is how shopkeepers type), with an Urdu line on the image.

**Verification (day 2)**
> Chori ka phone khareed liya to nuqsan bhi aap ka, pareshani bhi aap ki.
> Mobile Shop software mein phone khareedne se pehle: CNIC scan, PTA aur IMEI check, aur bechne wale ka dastakhat screen par.
> Har phone ki poori history IMEI se — kis se liya, kab becha.
> Free demo ke liye WhatsApp: 0334 1500888

**Khata (day 4)**
> Register mein udhaar dhoondte dhoondte customer chala jata hai.
> Yahan naam likhein — kitna lena hai, kitna dena hai, kab ka hai, sab samne.
> Poora khata PDF bana kar WhatsApp par bhej dein.

**Offline (day 10)**
> Internet nahi chalta? Koi masla nahi.
> Windows computer par install karein, software internet ke baghair chalta hai. Data aap ke apne computer mein.
> Link: mobileshop.oopsolutions.com

**Staff (day 8)**
> Salesman ko bill banana aata ho, munafa dekhna zaroori nahi.
> Har staff ke liye alag switch: cost, munafa, khata, reports — jo aap chahein wohi dikhe.

**Offer (day 14)**
> Free demo. Aap ki dukaan, aap ka data, 15 minute.
> WhatsApp par "DEMO" likh kar bhejein: 0334 1500888

**Urdu image lines (short, for the picture itself):**
- چوری کا فون؟ پہلے تصدیق، پھر خریداری
- ادھار کا حساب، ایک نظر میں
- انٹرنیٹ کے بغیر بھی چلتا ہے
- اردو میں، آپ کے موبائل پر
- منافع صرف مالک دیکھے

---

## 6. Image prompts

**2026-12-24:** posters for every module and problem, poster types, festivals and engagement posts: `docs/marketing/poster-prompts.md`.

**Rules first**
- **Screens are real screenshots**, never AI-drawn: an AI picture of the app shows buttons that do not exist. Take them on the demo shop (`frontend/scripts/landing-assets.mjs` already makes the landing ones in English and Urdu).
- AI image tools spell Urdu wrongly. Generate the picture **without text**, then add the Urdu / Roman line in Canva (font: Noto Nastaliq Urdu for Urdu, Inter for English).
- No real person's face, CNIC or phone number in any picture. No Apple / Samsung logos.
- One look everywhere — **brand style line** to end every prompt with:
  `clean modern flat style, deep emerald green (#1E6B45) and charcoal (#1B1F24) on a warm off-white background (#F6F4EF) with a small gold accent (#C8A14F), soft shadows, generous empty space at the top for a headline, no text, no logos, no watermark`
  (these are the app's own default colours, so a post and a screenshot sit together)

**Prompts** (add the brand style line to each; sizes: 1080×1350 feed, 1080×1920 reel cover / status, 1200×630 link)

1. *Hero* — `A Pakistani mobile phone shop counter seen from the customer's side, glass display with rows of smartphones, a shopkeeper in shalwar kameez holding a phone that shows a simple dashboard with green cards, warm evening light, realistic photo style, shallow depth of field`
2. *Chori ka phone* — `Close-up of two hands exchanging a used smartphone over a shop counter, a second phone on the counter showing a large green check mark, a national ID card shape lying beside it with all details blurred, tense but hopeful mood, realistic photo`
3. *Register vs app* — `Split image: left side a worn paper ledger register with messy handwriting and a calculator, dim light; right side a clean smartphone on a tidy desk showing a simple list of names with amounts as blurred bars, bright light`
4. *Udhaar* — `Flat illustration of a shopkeeper looking at a phone, floating cards around him showing a person icon with an up arrow and a person icon with a down arrow, calm confident mood`
5. *Accessories* — `Wall of mobile accessories in a Pakistani shop: chargers, cables, covers, handsfree in hanging packets, a hand holding a barcode scanner pointed at a packet, a small label printer on the counter printing a sticker, realistic photo`
6. *Laptop shop* — `Row of open laptops on a shop shelf with small white price stickers on each, a shopkeeper checking a tablet, clean bright shop, realistic photo`
7. *Offline* — `Flat illustration of a desktop computer in a small shop with a crossed-out wifi icon above it and a large green check mark on the screen, a relaxed shopkeeper beside it`
8. *Three ways* — `Flat illustration of three devices in a row: a laptop with a browser window, an Android phone, and a desktop PC, connected by a thin line to one small shop icon in the centre`
9. *Privacy* — `Flat illustration of a phone screen where some cards are covered by a padlock, the shop owner holding a key, a salesman in the background serving a customer`
10. *Repair* — `Technician's desk with an opened smartphone, precision screwdrivers, a small sticker with a barcode on a zip bag, a phone beside it showing a simple progress line, realistic photo`
11. *Printer / sticker* — `A thermal label printer printing small price stickers with barcodes, a few stickers already stuck on phone boxes, top-down view, realistic photo`
12. *Review card background* — `Soft abstract background of rounded shapes with large quotation marks, empty centre`
13. *Reel cover* — `Bold minimal background with one large simple icon of a smartphone in the centre and empty space above and below`
14. *Demo offer* — `Friendly support agent at a desk with a headset and a laptop, flat illustration, a chat bubble icon, welcoming mood`

**For screen posts:** real screenshot inside a phone frame on the brand background, one Urdu line above, one Roman line below, logo bottom-left, WhatsApp number bottom-right.

---

## 7. Video scripts (30–45 s, phone held upright)

**Recorded videos:** `docs/videos/` holds a screen recording per module, made from the demo shop by
`frontend/scripts/module-videos.mjs` (phone size 9:16 for Reels / TikTok / Shorts / WhatsApp status,
Roman Urdu captions on the screen, no voice). Add your voice or music in CapCut before posting, or
post them as they are with the caption from the sheet. The list and how to remake them:
`docs/videos/README.md`.

**Shape of every short:** 0–3 s the problem as a question → 3–25 s the screen doing it (screen recording, a finger tapping) → last 5 s "Free demo — WhatsApp" with the number on screen.

1. **"Yeh phone chori ka to nahi?"** — open purchase → scan CNIC → PTA / IMEI check → seller signs → "ab yeh phone aap ke record mein hai".
2. **"Aaj kitna kamaya?"** — open today's hisaab → sales, profit, cash in hand.
3. **"Bill 10 second mein"** — pick phone by IMEI → price → paid → bill → WhatsApp.
4. **"Sticker khud banayein"** — stock → select → print stickers → design choice.
5. **"Salesman sab kuch na dekhe"** — staff → switches off → login as salesman → no profit shown.
6. **"Internet band, dukaan chalu"** — the Windows program opening with the cable unplugged.

**The YouTube series (2026-12-23):** episodes, dates, production and the channel are in `docs/47-YOUTUBE-SERIES-PLAN.md`; the scripts in `docs/46-YOUTUBE-TUTORIALS.md`. The first list of long tutorials (8–12 min, Urdu voice, chapters in the description): first day set-up;
buying a used phone; selling and exchange; khata and payments; accessories with variants;
repairs and labs; reports and downloads; staff and the security PIN; offline install and the key.

---

## 8. Hashtags

Use 8–12 per post: 3 brand, 4–5 topic, 2–3 place. Rotate; do not paste the same block every day.

- **Brand:** `#MobileShopSoftware #OOPSolutions #MobileShopApp #موبائل_شاپ`
- **What it is:** `#MobileShopSoftwarePakistan #ShopSoftware #POSPakistan #InventorySoftware #BillingSoftware #KhataApp #UdhaarKhata #StockManagement #UrduSoftware`
- **Used phones:** `#UsedMobile #UsedMobilePakistan #PTAApproved #NonPTA #IMEICheck #CNICVerification #MobileDealers`
- **Lines of trade:** `#MobileAccessories #AccessoriesShop #LaptopShop #UsedLaptop #MobileRepair #RepairShop #Wholesale`
- **Places:** `#HallRoad #HafeezCentre #Lahore #Karachi #SaddarKarachi #Rawalpindi #Islamabad #Faisalabad #Multan #Peshawar #Gujranwala #Sialkot #Pakistan`
- **Business:** `#SmallBusinessPakistan #Dukaan #Karobar #DigitalPakistan #FBR`
- **TikTok / Reels extras:** `#foryou #fyp #pakistan #mobilemarket #business`

---

## 9. SEO

**Already on the site:** a landing page with its own addresses for used-mobile, accessories and
laptop shops, a public printer guide and FBR guide, `sitemap.xml` (6 addresses), `robots.txt`,
structured data (`SoftwareApplication` with a feature list, `FAQPage` with 18 questions) and
`llms.txt`. Each kind-of-shop address has its own HTML head written by the build.

**Do this week (owner, no code):**
1. **Google Search Console** — add `mobileshop.oopsolutions.com`, submit `sitemap.xml`, look at "Pages" after a week.
2. **Bing Webmaster Tools** — import from Search Console (Bing feeds several AI assistants).
3. **Google Business Profile** — "OOP Solutions", category *Software company*, the phone, the site, 10 photos, the three links as products; ask every happy shop for a review there.
4. Same name, address and phone on Facebook, Google, LinkedIn and the site.

**Keywords to own** (one page each; the first four already have a page):

| Search | Page |
|---|---|
| mobile shop software Pakistan / mobile shop software in urdu | `/welcome` |
| used mobile shop software / IMEI stock software | `/used-mobile-shop-software` |
| mobile accessories shop software | `/accessories-shop-software` |
| laptop shop software Pakistan | `/laptop-shop-software` |
| mobile repair shop software / job sheet | *to build* |
| mobile wholesale / dealer software | *to build* |
| udhaar khata app for shop | *to build* |
| mobile shop software Lahore / Karachi / Rawalpindi … | *city pages — only with something real to say about each (clients there, visits)* |
| mobile shop software free download / offline | *to build — the three links* |
| mobile shop software price in Pakistan | *to build once prices are public* |
| PTA check / IMEI check kaise karein | *guide to build* |

**Guides bring the searches** (a shopkeeper searches a question, not a product): PTA status kaise
check karein; chori ka mobile khareedne se kaise bachein; mobile shop ka hisaab kaise rakhein;
used mobile khareedte waqt kya dekhein; FBR mein mobile shop ko kya chahiye; kaun sa thermal
printer. Two are live (printer, FBR). Each new guide: a plain answer in the first two lines, steps,
a short FAQ, Urdu and Roman Urdu.

**Links to the site:** your own `oopsolutions.com` (a product page linking here), the YouTube
channel and every video description, the Facebook page, software directories that list Pakistani
products, guest answers on mobile-trade forums and groups, the websites of shops that use it
("software by OOP Solutions"). No bought links.

**Each month:** Search Console → which searches show the site but get no click → fix that page's
title and first lines; which questions people type → next guide.

---

## 10. AEO / GEO — being the answer in ChatGPT, Gemini, Google's AI answers

An assistant repeats what it finds stated plainly, in several places, saying the same thing.

1. **State facts as answers.** Each page opens with a sentence that could be quoted whole: "Mobile Shop by OOP Solutions is software for mobile, laptop and accessories shops in Pakistan, in Urdu, Roman Urdu and English, on Android, the web and offline on Windows." (`llms.txt` and the landing already do this — keep them current with every release, as the project rule says.)
2. **Questions as headings**, the answer in the first line under it: "Kya yeh software internet ke baghair chalta hai?" — "Haan. …". The site's FAQ has 18; add the ones people ask on WhatsApp.
3. **The same facts elsewhere:** Google Business Profile, Facebook "About", LinkedIn, YouTube channel description, directory listings — word for word the same name and one-line description. Assistants trust what several sources agree on.
4. **Reviews with words in them.** "Used mobile ki verification ke liye best" in a Google review is what an assistant quotes. Ask clients to say *what* it solved.
5. **YouTube with real titles and descriptions** ("Mobile shop software in Urdu — used mobile purchase with CNIC verification"): transcripts are read by assistants and by Google.
6. **Comparison and "best" lists:** write an honest "Mobile shop software in Pakistan: what to look for" guide (criteria, not attacks on named rivals), and ask to be listed on existing lists.
7. **Check monthly:** ask ChatGPT, Gemini, Copilot and Perplexity "best mobile shop software in Pakistan", "mobile shop software in Urdu", "used mobile shop software with IMEI" — note whether you are named and which sources they cite, then get onto those sources.
8. **Keep it true.** One page that promises what the product does not do is repeated by assistants for months.

---

## 11. Beyond social: where the first 100 shops come from

- **Market visits** — one market a week (Hall Road, Hafeez Centre, Saddar, Raja Bazaar …): a demo on the shopkeeper's own phone, the app installed before you leave, a printed card with a QR to the site.
- **Referral** — a shop that brings a shop gets [one free month]. The provider's console already records fees and keys per shop.
- **Dealers and distributors** — one wholesaler onboard brings his retailers; give him a short video to forward.
- **Printer and accessory sellers** — they meet every new shop; a commission of [..] per sale.
- **Facebook / WhatsApp groups of the trade** — answer questions with your name on them; post the guide, not the advert.
- **Free trial** — web: a shopkeeper opens his own shop from the site, 7 days free (ADR-157; switched on with `SELF_SIGNUP`); offline: 7 days, built in.

---

## 12. Paid ads (only after two weeks of posts, so the page is not empty)

- **Start small:** [daily budget] on Facebook / Instagram, objective *Messages → WhatsApp*, Pakistan, the cities you can serve, interests around mobile phone retail / small business owners; creative = the best-performing organic reel.
- Three ad sets at once (used mobile / accessories / khata), one week, keep the cheapest per conversation, stop the others.
- **Google Search** later, on the exact searches of §9, to the matching landing address.
- **Retarget** people who watched 50% of a video or opened the site with the demo offer.
- Judge an ad by **demos booked and shops activated**, not likes.

---

## 13. What to measure (one sheet, every Monday)

| Number | From |
|---|---|
| WhatsApp conversations started | WhatsApp Business |
| Demos given | your sheet |
| New shops opened / offline keys issued | the control room (Business) |
| Shops still active after 30 days | the control room |
| Site visits and requests by channel (`utm_source`) | the control room (Business → Visitors) |
| Searches and clicks | Search Console |
| Best post of the week (reach, saves, messages) | each platform |
| Cost per conversation, per activated shop | ads manager ÷ your sheet |

---

## 14. Daily and weekly routine

**Daily (30 min):** one post; WhatsApp status; answer every comment and message within the hour in
shop hours; one answer in a trade group.
**Weekly:** record four shorts in one sitting; one tutorial; one market visit; ask two clients for a
review; Monday numbers.
**Monthly:** Search Console review; the assistants check of §10; update `llms.txt` / landing for
what shipped; pick next month's five ads from the best posts.

---

## 15. What the software or site still needs for this plan

**Built (ADR-156, 2026-11-30):** visits to the public pages are counted by source — control room →
Business → "Visitors to the public pages" — and every shop request says which channel it came
from. End every link you post with `?utm_source=<channel>`.

**Already there** (an earlier version of this plan said it was missing): the request form on the
landing page — name, shop, city, mobile, plan — which reaches the control room and your WhatsApp.

Not built; each is a separate job when you order it:
1. **Reviews / "shops using it"** section on the landing page (real ones, with permission).
2. **New landing addresses:** repair shop, wholesale / dealer, khata, download (the three links), price.
3. **Guides:** PTA / IMEI check, avoiding a stolen phone, keeping a shop's accounts.
4. **A referral code** on a new shop, so the free month is tracked.
5. **A share picture of its own** for each kind-of-shop address — the home page has one (`og-home.jpg`); whether the others carry their own was not checked.
