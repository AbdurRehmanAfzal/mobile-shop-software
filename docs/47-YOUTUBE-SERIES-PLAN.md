# 47 · YouTube tutorial series — the plan

Owner 2026-12-23: "YouTube ke liye tutorial series banani hai, bohat jaldi — shopkeepers ki demand
aa rahi hai." This is the whole plan: what is already ready, the episodes, the dates, how each one
is made, the channel, and who does what. The Season 1 scripts are `docs/48-YOUTUBE-SEASON-1.md` (written
from `frontend/scripts/episodes.mjs`, the same file the screen recorder plays); the older drafts are in
`docs/46-YOUTUBE-TUTORIALS.md`; the social posting plan is `docs/45-MARKETING-PLAN.md`.

**Decided 2026-12-24 (owner):** Roman Urdu on screen, **voice only** (no face). Episodes 1–4 are
written and their screens record themselves (§6).

---

## 1. Goal

1. A shopkeeper who has never seen the software can set up the shop and work a full day from the
   videos alone, in Urdu.
2. Fewer "yeh kaise karna hai?" calls and WhatsApps: every common question has a video to send.
3. Searchers ("mobile shop software in urdu", "IMEI software", "dukaan ka hisaab app") find the
   channel and ask for the free trial.

**Measured by:** views and watch time (§10), trial sign-ups from `utm_source=youtube`, and how
often the support WhatsApp can answer with a video link.

## 2. What is already ready

| What | Where | Use |
|---|---|---|
| 9 full scripts (title, length, thumbnail words, tags, chapters, what to show, what to say) | `docs/46-YOUTUBE-TUTORIALS.md` | Season 1 episodes 1, 3, 4, 5, 6, 9, 10, 11, 12 (some need the updates in §4) |
| One command that fills an empty shop with a week of made-up trade | `backend/app/demo_shop.py` (46, "The demo shop") | every recording shows a lived-in shop, never a real one |
| 21 short phone-size module videos, Roman Urdu captions, no voice | `docs/videos/` (local; `frontend/scripts/module-videos.mjs` remakes them) | the first month of Shorts (§7) |
| User manual in three languages with fresh screenshots (2026-12-23) | `docs/manual/` | wording for each step; the "?" help texts say the same |
| Visits counted per source (`?utm_source=youtube`) | control room → Business → Visitors | §10 |

## 3. The series

**Season 1 — "Poori Training" (12 episodes; the recorded ones run 4–6 min with the voice — short suits a new channel).** Everything a shop does in its
first week, in the order they meet it. One playlist.

**Season 2 — "Business aur Advanced" (10 episodes, 5–8 min each).** Things a shop uses once it
runs: stock tools, bills centre, transfers, installments, partners, laptops, Excel import,
settings and printers, the Windows program, the Android app. A second playlist.

**Shorts — every day.** 30–45 s, phone held upright: the 21 module videos first, then one cut
from each episode. A third playlist ("1 minute mein").

**FAQ — once a month.** 5–8 min answering the month's most asked WhatsApp / comment questions.

### Season 1

| # | Title (search words first) | Length | Script | Status |
|---|---|---|---|---|
| 1 | Mobile Shop Software in Urdu — Pehla Din: Dukaan Banayein, Stock Dalein, Pehli Sale | 8–10 min | 46 · Video 1 | update (§4) |
| 2 | Mobile Shop Mein Stock Kaise Dalein — Naya Phone, Dealer Se Udhaar, Barcode Sticker | 7–9 min | new | write |
| 3 | Used Mobile Khareedna — CNIC, PTA / IMEI Check, Bechne Wale Ka Dastakhat | 8–10 min | 46 · Video 2 | update |
| 4 | Mobile Bechna Aur Bill — Cash, Udhaar, Easypaisa, WhatsApp Bill, 80mm Printer | 7–9 min | 46 · Video 4 (sale part) | update |
| 5 | Exchange Aur Wapsi — Purana Phone Le Kar Naya Dena, Customer Ka Return | 6–8 min | 46 · Video 4 (exchange part) + new | write |
| 6 | Udhaar Khata App — Kis Se Lena Hai, Kis Ko Dena Hai, Har Banday Ka Page | 8–10 min | 46 · Video 3 | update |
| 7 | Purana Hisaab Software Mein — Register Ka Udhaar, Purana Stock, Len-Den | 6–8 min | new | write |
| 8 | Dukaan Ka Cash Aur Bank — Roz Ka Hisaab, Kharche, "Minus Kyun?" | 7–9 min | new | write |
| 9 | Accessories Dukaan Software — Items, Colour/Size, Dozen, Stickers | 7–9 min | 46 · Video 5 | update |
| 10 | Mobile Repair Software — Job Sheet, Bahar Ki Lab, Customer Ko Status | 8–10 min | 46 · Video 6 | update (5 tabs) |
| 11 | Dukaan Ka Munafa Kaise Dekhein — Reports, Audit, PDF Aur Excel | 7–9 min | 46 · Video 7 | update |
| 12 | Salesman Ko Munafa Na Dikhe — Staff, Security PIN, Hazri, Tankhwah | 7–9 min | 46 · Video 8 | update |

### Season 2

| # | Title | Length | Script |
|---|---|---|---|
| 1 | Stock Ki Poori Tafseel — Khulasa, Dealer War Stock, Stock Ledger, Ginti Scanner Se | 6–8 min | new |
| 2 | Har Bill Ek Jagah — Bills Centre, Sale Aur Purchase, Ghalti Theek Karna Aur Delete | 6–8 min | new |
| 3 | Doosri Dukaan Ko Phone Dena (Amanat) Aur Branch Mein Bhejna | 5–7 min | new |
| 4 | Qiston Par Mobile Bechna — Installments Ka Hisaab | 5–7 min | new |
| 5 | Partners Ki Dukaan — Kis Ne Kharch Kiya, Kis Ne Liya | 5–6 min | new |
| 6 | Laptop Dukaan Software — Serial Number, Specs, Stock | 5–7 min | new (only for shops with laptops) |
| 7 | Excel Se Poora Stock Aur Khata Ek Dafa Mein | 5–6 min | new |
| 8 | Bill Ka Design, Printer, Rang Aur List Ka Andaaz | 6–8 min | new |
| 9 | Internet Ke Baghair — Windows PC Par Install Aur Key | 6–8 min | 46 · Video 9 |
| 10 | Mobile Par App — Android App Install, Phone Par Poora Kaam | 5–6 min | new |

**Not in the series until it is real:** FBR digital invoicing (no live FBR run yet — the FBR guide
must not promise what was not run, ADR-120) and the offline Android app (a trial, ADR-196 — never
posted). The online Android app (S2-10) is fine.

## 4. What changed since the scripts in 46 were written (2026-11-30)

Every update below is a screen that looks or works differently now; the script says what to show.

- **All episodes:** the phone view has its own menu and bigger buttons (ADR-184); lists show as
  **cards or a table**, with the **order box** (ADR-183 / ADR-203); every button's colour follows
  its action (ADR-187). Show these once in Ep 1 and do not explain them again.
- **Ep 1:** the "?" help on every figure; "Minus kyun?" on a minus figure (ADR-178).
- **Ep 3:** the pending ID check and the skip with a reason (ADR-128); "PTA tax paid" at purchase (ADR-179).
- **Ep 4:** the customer's udhaar limit warning (ADR-193); bill designs (ADR-150); the WhatsApp
  button writes the message itself (ADR-180); a faulty phone sold with its faults on the bill (ADR-189).
- **Ep 5:** one Return screen for both kinds (ADR-158) and the return slip (ADR-161).
- **Ep 6:** the person's page — balance, profile, actions, five tabs (ADR-138); the named buttons
  "Ali se stock lein / Ali se len-den …" and the own type (ADR-202); the full ledger report and
  stock tally sheet (ADR-166 / 186); a payment's receipt on both papers (ADR-190).
- **Ep 7 (new):** old balance as an old dealing (ADR-110); old stock, its own list and a corrected
  cost (ADR-168 / 175); old stock from a person (ADR-202); len-den with a return date (ADR-041).
- **Ep 8 (new):** cash & bank day by day — opening, came in, went out, now (ADR-188); every line
  corrected where it is seen (ADR-191); expenses with own categories and the figures (ADR-173);
  staff's own-pocket expenses (ADR-179).
- **Ep 9:** selling an item from the sale's own search (ADR-176); sub-category, price guide,
  warranty list (ADR-195).
- **Ep 10:** repairs in one place with five tabs (ADR-181) — the old script's screens are gone.
- **Ep 11:** the reports list (ADR-111); report pages, columns and totals (ADR-144 / 145); WhatsApp
  messages of a report (ADR-180).
- **Ep 12:** each person's switches (ADR-146), the security PIN and Forgot PIN (ADR-147 / 148), the
  eye on the screen (ADR-167), the salary sheet (ADR-194).

## 5. Dates (starting now)

Recording happens in batches; publishing is three a week for Season 1, two a week for Season 2.
Upload time: **8 pm Pakistan time** (shops closed, phones in hand).

| Date | Day | What |
|---|---|---|
| 2026-12-23 | Wed | This plan. Claude: Season 1 scripts updated / written (Ep 1–4 first) |
| 2026-12-24 | Thu | Channel set up (§8). Demo shop made and filled. **Record batch 1:** trailer + Ep 1–4 |
| 2026-12-25 | Fri | Edit batch 1, thumbnails. Shorts start (one a day from `docs/videos/`) |
| 2026-12-26 | Sat | **Publish** trailer + Ep 1 |
| 2026-12-27 | Sun | Ep 2 |
| 2026-12-28 | Mon | Ep 3 |
| 2026-12-29 | Tue | Ep 4 · **Record batch 2:** Ep 5–8 |
| 2026-12-31 | Thu | Ep 5 |
| 2027-01-02 | Sat | Ep 6 |
| 2027-01-05 | Tue | Ep 7 · **Record batch 3:** Ep 9–12 |
| 2027-01-07 | Thu | Ep 8 |
| 2027-01-09 | Sat | Ep 9 |
| 2027-01-12 | Tue | Ep 10 · **Record batch 4:** Season 2 Ep 1–5 |
| 2027-01-14 | Thu | Ep 11 |
| 2027-01-16 | Sat | Ep 12 — Season 1 complete |
| 2027-01-19 | Tue | S2 Ep 1 |
| 2027-01-22 | Fri | S2 Ep 2 |
| 2027-01-26 | Tue | S2 Ep 3 · **Record batch 5:** S2 Ep 6–10 |
| 2027-01-29 | Fri | S2 Ep 4 |
| 2027-02-02 | Tue | S2 Ep 5 · first FAQ episode recorded |
| 2027-02-05 | Fri | S2 Ep 6 |
| 2027-02-09 | Tue | S2 Ep 7 |
| 2027-02-12 | Fri | S2 Ep 8 |
| 2027-02-16 | Tue | S2 Ep 9 |
| 2027-02-19 | Fri | S2 Ep 10 — Season 2 complete |

The launch burst (four episodes in four days) is deliberate: a new channel with one video does not
get shown; four connected videos make the playlist worth watching. If a batch slips, slip the
dates, never publish an episode without its thumbnail and chapters.

## 6. How one episode is made (about 3 hours each, less in a batch)

1. **Script (Claude, before the batch).** The 46 format: chapters, then a table of time · screen ·
   what to say. Checked against the live app the day before recording — a button's name on screen
   wins over the script.
2. **Shop.** One demo shop for all recordings, filled by `demo_shop.py` (46). Never a real shop,
   real CNIC or real number; the demo numbers are 0399…, so never tap WhatsApp on them on camera.
   Ep 1 needs an empty shop: record it first or in a second fresh shop.
3. **Screen.** Computer, 1920×1080, browser zoom 125 %, the app in **Roman Urdu or Urdu**
   (decide once, §9), dark mode off, notifications off, bookmarks bar hidden. Recorder: OBS Studio
   (free). For phone parts (Ep 1's menu, S2 Ep 10): the phone's own screen recorder.
4. **Voice.** Recorded with the screen, a clip-on mic, a quiet room with curtains/cloth (no echo).
   Slower than normal. A mistake: pause, say the sentence again, cut later.
5. **Edit.** CapCut desktop or DaVinci Resolve (both free): cut the mistakes and waiting, zoom in
   on small buttons, a caption for every button name, the same 3-second opening and 10-second end card
   every time. No music under the voice.
6. **Thumbnail.** Canva, one template for the whole series (§8): the episode number, 2–4 big words,
   one screenshot, the same colours.
7. **Upload** with the checklist (§8), then **one Short** cut from it, then send it (§11).

**Built 2026-12-24 — the screen records itself:** `frontend/scripts/episode-videos.mjs` plays each
episode of `episodes.mjs` on a demo shop at 1920×1080 (Roman Urdu, a caption per step, a pointer, a
card per chapter) and writes the silent video, a cue sheet (each line with its real time) and the
chapters into `docs/videos/episodes/ep<nn>/`. Steps 2–3 above become: run it, then record the voice
over the video in CapCut reading the cue sheet. Every app update re-records an episode in minutes.
How to run it: `docs/videos/README.md` and the top of `docs/48`.

## 7. Shorts (every day)

- **Days 1–21:** the 21 module videos in `docs/videos/` — add a voice line or music in CapCut,
  caption from the posting sheet (45). Same post on YouTube Shorts, TikTok, Reels, WhatsApp status.
- **After that:** one Short per published episode — its single most useful moment (30–45 s), with
  "Poori video channel par" at the end.
- Shape (45 §7): 0–3 s the problem as a question → the screen doing it → last 5 s free trial +
  WhatsApp.

## 8. Channel set-up (one evening)

- **Name / handle:** "Mobile Shop Software" (handle `@mobileshopsoftware` or the nearest free one).
  Same name, logo and colours as the website and the app.
- **Banner:** "Mobile, Laptop aur Accessories Dukaan ka Software — Urdu · Roman Urdu · English" +
  WhatsApp number + website.
- **About:** what it does in three lines, the free-trial link with `?utm_source=youtube`, WhatsApp
  0334 1500888, email.
- **Trailer (60 s):** the 6 best moments from the module videos, your voice: "Register chhorein —
  stock, bill, udhaar aur munafa ek app mein. Free trial link neeche."
- **Playlists:** "Poori Training (Season 1)", "Business aur Advanced (Season 2)", "1 Minute Mein (Shorts)", "Sawal Jawab (FAQ)".
- **Upload defaults:** the description's three lines (46) pre-filled; language Urdu; category
  "Science & Technology"; comments on, held for review if they hold a link.
- **Thumbnail template:** dark background in the app's colour, the episode number in a circle,
  2–4 words in big letters (Urdu or Roman Urdu, one language), one phone screenshot, no clutter.
- **Title formula:** the words people search, then what they will learn:
  "Mobile Shop Software in Urdu — …", "Udhaar Khata App — …", "Mobile Repair Software — …".
- **Every upload:** chapters in the description; pinned comment with the trial link + WhatsApp;
  end screen to the next episode and the playlist; added to its playlist; tags from 46.

## 9. Two decisions for the owner — decided 2026-12-24: Roman Urdu screen, voice only

1. **Screen language for the long videos:** Roman Urdu (easier to read for most, the module
   videos use it) or Urdu (looks more "ours", needs bigger zoom). Recommendation: **Roman Urdu on
   screen, Urdu voice**, and show the language button once in Ep 1.
2. **Face on camera or voice only.** Recommendation: your face for the first 10 seconds of each
   episode and in the trailer (people trust a person), voice only for the screen part.

## 10. What to measure (every Monday, one row in the sheet of 45 §13)

- Views, watch time, average view duration (aim: above 40 % of the video), subscribers gained.
- Click-through rate of thumbnails (aim: above 4 %); change a thumbnail that stays under 2 % after a week.
- Control room → Visitors → the `youtube` row; trial requests that say "YouTube se".
- Comments and WhatsApps asking the same thing twice → next FAQ episode or a new Short.

## 11. Every video works three times

- **Support:** the WhatsApp quick replies (45 §2) get a reply per episode ("/stock", "/udhaar",
  "/repair" → the episode's link). A new shop gets the Season 1 playlist link on its first day.
- **Groups and status:** each episode posted in the mobile-dealer WhatsApp / Facebook groups with
  one line on the problem it solves.
- **The website:** once Season 1 is out, the landing page can carry "Video training" with the
  playlist (a later change in the app and site, with the owner's go — not built yet).

## 12. Who does what

| Owner | Claude |
|---|---|
| Channel set-up, mic, OBS / CapCut on the PC | Scripts for every episode in the 46 format, updated to the live app |
| Recording the voice over the recorded screen (cue sheet) | The automatic screen recorder (built, §6) — episodes added to `episodes.mjs` |
| Editing, thumbnails, uploading, pinning, replying to comments | Titles, descriptions, chapters, tags and Short captions per episode |
| The two decisions in §9 | Updating a script and its recording when a screen changes |

## 13. Risks

- **The app changes under a published video:** keep scripts to what a shop does, say "read what
  the screen shows", and re-record an episode when its screen changes a lot (the recorder makes this cheap).
- **Real data on screen:** only the demo shop; check every frame for a real phone number before upload.
- **Promising what is not built:** no FBR, no offline Android app, no feature "coming soon" in a tutorial.
- **Burn-out:** batches of four, not one-by-one; a missed date moves the schedule, it does not
  shorten an episode.
