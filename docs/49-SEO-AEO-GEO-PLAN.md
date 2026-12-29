# 49 — SEO, AEO and GEO plan (owner 2026-12-29, ADR-207)

The owner: "SEO, AEO, GEO wise hm nay is ki marketing krni hai — abhi tak koe client website say nahi aya — keywords research karo r is ko top pr lay kr ana hai."

## 1. Where it stood

- 6 public pages (home + 3 kinds of shop + 2 guides); the words were drawn by JavaScript, in **Urdu by default**, so a crawler that ran the page read Urdu on an English-keyword page.
- Each page had a short noscript text and one question in its FAQ data; no Urdu-language page; nothing for POS, repair, khata, IMEI, wholesale or "which software to choose".
- AI crawlers (GPTBot, ClaudeBot, PerplexityBot) do not run JavaScript: they read only the HTML the server sends.

## 2. What was built (ADR-207)

- **8 new keyword pages**, 11 in all, each with its own title, description, H1, four points and **three questions with answers** (in the page's own HTML, the FAQ data and `llms.txt`):

| Address | Keywords it is written for | Title |
|---|---|---|
| `/accessories-shop-software` | accessories shop software, mobile accessories stock, barcode stock | Mobile Accessories Shop Software Pakistan — Stock, Sales, Khata |
| `/laptop-shop-software` | laptop shop software, used laptop stock, serial number stock | Laptop Shop Software Pakistan — New & Used Laptops by Serial |
| `/used-mobile-shop-software` | used mobile shop software, second hand mobile buy sell record, CNIC IMEI record | Used Mobile Shop Software Pakistan — CNIC, IMEI, PTA Check |
| `/mobile-shop-software` | mobile shop software, mobile shop software Pakistan, mobile shop management system | Mobile Shop Software Pakistan | IMEI Stock, Udhaar, Repairs |
| `/mobile-shop-pos-software` | mobile shop POS, POS software Pakistan, billing software for mobile shop, IMEI barcode billing | Mobile Shop POS Software Pakistan | IMEI Billing & Barcode |
| `/mobile-repair-shop-software` | mobile repair shop software, repair job card software, repairing software Pakistan | Mobile Repair Shop Software Pakistan | Job Sheet & Labs |
| `/udhaar-khata-app-for-shops` | udhaar khata app, khata app for shops, digital khata, customer credit ledger | Udhaar Khata App for Mobile Shops | Len-Den & Reminders |
| `/imei-stock-software` | IMEI stock software, IMEI tracking, mobile stock management, PTA / non-PTA stock | IMEI Stock Management Software | Track Every Phone, Pakistan |
| `/mobile-wholesale-software` | mobile wholesale software, dealer software, mobile distributor billing | Mobile Wholesale & Dealer Software Pakistan | Khata, Bulk IMEI |
| `/how-to-choose-mobile-shop-software` | how to choose mobile shop software, best mobile shop software Pakistan, best POS software Pakistan 2026 | Best Mobile Shop Software in Pakistan: 10-Point Checklist |
| `/mobile-shop-software-urdu` | موبائل شاپ سافٹ ویئر, اردو سافٹ ویئر, دکان کا حساب کتاب, mobile shop software in Urdu | موبائل شاپ سافٹ ویئر اردو میں | دکان کا حساب کتاب ایپ |

- The page shows **its own language** to a visitor who has not chosen one (`showLocale`, never saved): English pages in English, the Urdu page in Urdu; `<html lang dir>` and `og:locale` are the page's.
- Every page's head is `WebPage` + `FAQPage` with three questions — the form that Google, Bing / ChatGPT search, Perplexity and AI Overviews quote.
- `sitemap.xml` (dated 2026-12-29), `robots.txt` (Bingbot and Applebot-Extended welcome too), `llms.txt` (every page and every question with its answer), Caddy's fresh list and the visit counter know every page (`seo.test.ts` pins it).
- The footer of each page links to all the others (internal links).

## 3. Who ranks today (research 2026-12-29)

- Software: HysabOne (from PKR 3,499 a month, 14-day trial), Moneypex mobile shop POS, CloudPOS, Sabt (offline Windows), CPOS, Cellivo, CellStore, AsaanKhata, MobiSoft Pro, Udhaar Book (khata), RepairDesk (repairs).
- Lists that answer engines quote: sabt.pk "best POS software Pakistan", mintpos.pk, itvision.com.pk, hisabkarlay.com, netstech.net "top 5 mobile shop POS 2026", blog.clicks.com.pk; directories Capterra, G2, SoftwareSuggest, SourceForge.
- The Urdu search "موبائل شاپ سافٹ ویئر" has almost nothing good on it — the Urdu page's best chance.
- Our edge to say everywhere: used phones with CNIC + IMEI record (the police SOPs ask for it), one language at a time in Urdu, Android + web + Windows, repairs and khata in one.

## 4. The owner's side (nothing here is code — see docs/29 §D "SEO")

1. **Google Search Console**: verify `mobileshop.oopsolutions.com` (DNS TXT), submit `/sitemap.xml`, "Request indexing" for the 11 pages.
2. **Bing Webmaster Tools**: "Import from Google Search Console", submit the sitemap — ChatGPT search and Copilot read Bing's index.
3. **Google Business Profile** for OOP Solutions (category "Software company", the site's address, photos of the app).
4. **Listings**: Capterra / G2 / SoftwareSuggest / SourceForge / Product Hunt, each linking the home page; the same name, phone and words everywhere.
5. **Lists**: write to the authors of the "best POS software Pakistan 2026" articles above and ask to be added (free trial, a demo account — ADR-204).
6. **YouTube**: every tutorial's description links the page of its topic (repairs → `/mobile-repair-shop-software`, khata → `/udhaar-khata-app-for-shops`, …).
7. **Facebook groups** of mobile dealers (Hall Road, Hafeez Centre, Saddar, Mobile Market): short Urdu posts with the Urdu page's link.
8. **Reviews**: ask each happy shop for a Google review and a line on Capterra.

## 5. How we will know

- Search Console: impressions and clicks per page, the words people typed (monthly).
- The control room's Visitors card (ADR-156): visits per page and source — `google`, `bing`, `chatgpt`, `perplexity`.
- Ask ChatGPT / Perplexity / Gemini once a month "best mobile shop software Pakistan" and note whether we are named.

## 6. Rules

- A new keyword page is one entry in `topics.ts` + `landing.topic.<key>.*` (metaTitle ≤ 65, metaDesc ≤ 260, h1, sub, q/a, q2/a2, q3/a3, p1–p4, nav) in three languages + `sitemap.xml` + `robots.txt` + Caddy `@fresh` + `visits.PAGES` + `llms.txt`.
- The words are the app's strings; the build writes the head — never a hand-copied head.
- Never promise what is not built (no FBR claim before a real FBR run, no "No. 1" claim, no made-up reviews).
