# Module videos

Owner 2026-12-22: a video per module, for the marketing plan (`docs/45-MARKETING-PLAN.md`) and
for training shops. Each folder holds one module's video.

**What a video is:** a screen recording of the real app on a fresh demo shop ("Al-Madina Mobile
Zone", made-up people and numbers — never a real shop), phone size 9:16 (1080×1920, MP4, H.264),
the app in Roman Urdu, a caption on the screen for each step, an opening card (module name) and a
closing card (free demo, WhatsApp 0316 4001668, mobileshop.oopsolutions.com). **No voice and no
music** — post it as it is with the caption from the posting sheet, or add your voice / music in
CapCut. About 25–40 seconds each: right for Reels, TikTok, YouTube Shorts and WhatsApp status.

| # | Folder | Module | Shows |
|---|---|---|---|
| 1 | `01-home` | Home and menu | home figures, the day's buttons, More, languages |
| 2 | `02-purchase` | Buying stock | dealer or customer, the device form, old stock, orders to suppliers |
| 3 | `03-id-check` | Used phone check | CNIC, PTA / IMEI, signature on the screen, declaration |
| 4 | `04-sale` | Sale and bill | pick a phone, price and payment, udhaar limit, the bill (80 mm / A4 / WhatsApp) |
| 5 | `05-exchange` | Exchange | old phone in, new phone out, the difference |
| 6 | `06-returns` | Returns | one Return screen, the return lists |
| 7 | `07-stock` | Stock | the summary by kind, the list, a phone's page and history, stock by dealer |
| 8 | `08-stickers` | Stickers and barcodes | stock sheets, a printed sticker, count with the scanner |
| 9 | `09-accessories` | Accessories | the items list, low stock, an item's page, warranties ending |
| 10 | `10-repairs` | Repairs | the five tabs, labs, repair money, a job |
| 11 | `11-amanat` | Amanat | phones given to other shops |
| 12 | `12-khata` | Udhaar khata | the khata, a person's page, ledger, phones, reminders |
| 13 | `13-lenden` | Len-den and installments | money given / taken, installments |
| 14 | `14-cash` | Cash and bank | today, day by day, each account's book |
| 15 | `15-expenses` | Expenses | categories, the figures, the salary sheet, partners |
| 16 | `16-reports` | Reports | profit, the reports list, PDF / Excel, sale & purchase |
| 17 | `17-audit` | Shop audit | overview, finance, old stock |
| 18 | `18-invoices` | Bills | the bills centre |
| 19 | `19-staff` | Staff and privacy | roles, each person's switches, attendance, security PIN |
| 20 | `20-settings` | Settings and look | shop details on the bill, bill designs, colours and dark mode |
| 21 | `21-bulk` | Excel import | stock, items and khata from Excel, preview first |

The file in each folder is `<module>-roman.mp4` (the app in Roman Urdu). An Urdu-screen copy is
`<module>-ur.mp4` when made with `LANG_APP=ur`.

**The videos are not in git** (`.gitignore` here): they are large and are remade from the script in a
few minutes. They stay in this folder on the computer that made them; copy them to Google Drive or
the phone to post.

## Making them again (after a release, or in Urdu)

From `frontend/`, with a backend and the app running (normally backend :8000, app :5173) and
`ffmpeg` installed:

```
node scripts/module-videos.mjs                     every module
ONLY=sale,khata node scripts/module-videos.mjs     only these
LANG_APP=ur node scripts/module-videos.mjs         the app's screens in Urdu
```

It opens a new demo shop each run (`scripts/demo-shop.mjs`) — run it on a local or test backend,
never on the live server. The steps and captions of each video are the `MODULES` list in
`frontend/scripts/module-videos.mjs`: a new module or a new screen gets its lines there.

## Rules

- Only the demo shop. No real customer, CNIC, number or price on a video.
- A caption says what the screen shows. Never promise what the software does not do (see the
  "Never promise" list in `docs/45-MARKETING-PLAN.md`). The offline Android app is a trial and is
  not in any video.
- Longer YouTube tutorials with your voice follow `docs/48-YOUTUBE-SEASON-1.md`. These short
  videos can be cut into them.

## The YouTube episodes (`episodes/`)

Owner 2026-12-24: the long tutorials are recorded the same way, at 1920×1080 on the computer
screen, Roman Urdu, voice only. `episodes/ep<nn>/` holds:

- `ep<nn>-roman.mp4` — the screen, no sound (a caption, a pointer and a card per chapter);
- `ep<nn>-cues.md` — every line to say with its time in this recording (and, at the end, any step
  that could not be shown — check it before using the video);
- `ep<nn>-chapters.txt` — the chapters with the real times, for the description.

```
node scripts/episode-videos.mjs                    every episode
ONLY=1,2 node scripts/episode-videos.mjs           only these
SHOTS=1 node scripts/episode-videos.mjs            also a picture after every step (for checking)
```

The episodes — titles, tags, chapters, and step by step what the screen does, its caption and the
line to say — live in one file, `frontend/scripts/episodes.mjs`. `node scripts/episode-script.mjs`
writes `docs/48-YOUTUBE-SEASON-1.md` from it, so the script and the video never disagree: change a
line there, then run both. The recorder refuses the live server (it makes demo shops).
