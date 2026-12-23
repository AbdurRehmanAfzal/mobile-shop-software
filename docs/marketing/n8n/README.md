# The n8n workflows of the posting plan

Five files to import into n8n. Together they run the 30-day plan with one person in the loop:
AI writes, the person makes the picture or video and says OK, n8n posts and reports.

| File | What it does | When |
|---|---|---|
| `01-daily-draft` | Reads today's row of the sheet, asks Claude for the four captions, saves them, sends the brief to the person on Telegram | every day 8:00 am |
| `02-approve` | The person answers the bot `OK 3 https://…file` (or `NO 3 reason`); the sheet row becomes approved. One reminder at 9 pm if nobody answered | on a Telegram message; 9:00 pm |
| `03-publish` | Posts the approved picture or video to the Facebook Page and Instagram, to LinkedIn on Mon / Wed / Sat, saves the post ids, then sends the person the file and caption for **TikTok** (workflow 4 of the plan is this last message) | 10:30 am and 9:30 pm |
| `05-monday-report` | Last week's posts and the likes / comments the platforms give, summed up by Claude in a few lines for the owner | Monday 9:00 am |
| `00-errors` | Tells the person on Telegram when any of the others stops | when a workflow fails |

All times are Pakistan time (each workflow's time zone is Asia/Karachi).

## What was checked, and what was not

**Checked here:** every code step, outside n8n, on the real 30-row calendar with made-up answers
(`node build_workflow.mjs` — today's row, a day with no row, a stranger writing to the bot, OK / NO,
a Drive link, picture / video / carousel, a platform that fails, an empty week, numbers that were
not given). Each file is valid JSON.

**Not checked — no n8n server was available here.** The first time, on your n8n, check:
- that each file imports (n8n's node settings differ a little between versions; if a step shows a
  warning, open it and pick the same choice again);
- the Google Sheets steps (pick the sheet and the tab again if n8n asks);
- **`03-publish`**: the Facebook, Instagram and LinkedIn steps were written from the platforms'
  documented shape but never run. Try it first on a test Page / a private Instagram account. The
  LinkedIn step is the least certain — if it shows errors, delete it and connect "A LinkedIn day?"
  straight to "What was posted"; LinkedIn is then posted by hand;
- **`05-monday-report`**: which numbers Meta gives depends on the app's permissions. A number that
  does not come back is reported as "not available", never guessed.

Start with `00`, `01` and `02`. Add `03` only after a week of posting by hand has gone well.

## Set-up, once

### 1. The sheet
Google Sheets → File → Import → `../social-calendar-30-days.csv`. Name the tab `calendar`. The CSV
already carries `post_date` from 2026-12-22 (day 1) to 2027-01-20 (day 30); to start on another day,
rebuild it with `START=<year-month-day> python build_social_plan.py` in `docs/marketing/`. Leave
`status` as `draft`. The first row must stay the CSV's headings, unchanged.

`status` moves like this: `draft` → `drafted` (workflow 1) → `approved` (workflow 2) → `posted`,
`by hand` or `failed` (workflow 3).

### 2. Logins (n8n → Credentials)
Keys go only into n8n — never into a chat, a file or the sheet.

| Login | For | How |
|---|---|---|
| Google Sheets | every sheet step | sign in with the Google account that owns the sheet |
| Header Auth | "Ask Claude" (workflows 1, 5) | Name `x-api-key`, Value = your Claude API key |
| Telegram | every Telegram step and the trigger | make a bot with @BotFather, paste its token |
| Facebook Graph API | workflow 3 and 5 | a long-lived **Page** access token of your Meta app, with the permissions to post to the Page and to publish to the linked Instagram account |
| LinkedIn | "Post on LinkedIn" | n8n's LinkedIn login (posting as a person; a company page needs LinkedIn's approval) |

### 3. Things to paste
| Paste | Where |
|---|---|
| the sheet's address | every Google Sheets step (or choose the sheet from the list) |
| the person's Telegram chat id | the Telegram steps of workflows 0, 1, 2 (reminder), 3 — **and** `ALLOWED_CHAT` at the top of the code step "Read the reply" (workflow 2) |
| the owner's Telegram chat id | "Send to the owner" (workflow 5) |
| the Facebook Page id and the Instagram account id | `PAGE_ID` and `IG_ID` at the top of the code step "Pick the approved post" (workflow 3) |
| your LinkedIn person | "Post on LinkedIn" (workflow 3) |

A chat id: the person sends the bot one message; @userinfobot shows the id. Only the chat id in
`ALLOWED_CHAT` can approve — anyone else who writes to the bot is ignored.

### 4. Where the files live
Instagram and Facebook fetch the picture or video themselves, so it must be at a **public address
that is the file itself** (it ends in `.jpg`, `.png` or `.mp4`). The surest place is a folder on your
own server, e.g. `https://media.yourdomain.com/social/day03.mp4`. A Google Drive link to a picture
is turned into the file's address by workflow 2, but Drive often refuses to hand a **video** to
another server — do not rely on it for videos.

### 5. Errors
In each workflow's Settings → "Error workflow" choose `Mobile Shop — 0 Errors`.

### 6. Try, then switch on
Put today's date in one row, run `01` by hand ("Test workflow"): one Telegram message, four
captions in the row, `status = drafted`. Answer the bot `OK <day> <address>`: the row is `approved`.
Then switch the workflows on (the Active toggle).

## The person's day with it

1. 8:00 — the brief arrives on Telegram: the line for the picture, what to show, the four captions.
2. Make the picture or video, upload it to the media folder.
3. Answer the bot: `OK 3 https://media.yourdomain.com/social/day03.mp4`
   (several addresses = a carousel; `NO 3 the reason` sends it back to be written again tomorrow).
4. At 10:30 am or 9:30 pm it is posted, and a message says what went where — with the TikTok
   caption and the file to upload in the TikTok app.
5. A **carousel** is not posted by n8n: the message gives the captions to post by hand.
6. Answer every comment and message as before — n8n does not reply to people.

## If something goes wrong

- **No brief in the morning.** n8n → Executions. A red step names the login or address that is wrong.
- **"Claude did not answer with JSON".** Run it again; if it repeats, look at the row for odd characters.
- **The Claude step says 401.** The Header Auth name must be exactly `x-api-key`.
- **Posted on Facebook but not Instagram** (the message says "NAHI hua", `status = failed`). Post the
  missing one by hand; do not set the row back to `approved`, or Facebook is posted twice.
- **Instagram says the media is not ready.** A long video needs more than 90 seconds: raise the
  time in "Wait for Instagram".
- **The token stopped working.** Meta tokens expire or are reset; make a new one and replace it in
  the Facebook Graph API login.

## Changing it

The logic lives in the `.js` files here (caption rules in `pick_today.js`, the report's rules in
`week_report.js`). After a change run `node build_workflow.mjs` — it rebuilds all five files and
tries the code on the calendar — then import the changed file again.
