# n8n workflow 1 — the daily draft

Every morning at 8:00 (Pakistan time) n8n reads today's row of the posting calendar, asks Claude for
the four captions (Facebook, Instagram, TikTok, LinkedIn), saves them to the row and sends the whole
brief to the person on Telegram. **It posts nothing.** The person makes the picture or video, checks
the words and posts by hand. Workflows 2–5 of the plan (approve, publish, TikTok hand-over, Monday
report) are not built yet.

**Status: not run on an n8n server.** The two code steps were tried outside n8n on the real
calendar (`node build_workflow.mjs`). The import, the Google Sheets step and the Telegram step have
to be checked on your n8n the first time — n8n's node settings differ a little between versions.

## Set it up (about 30 minutes, once)

1. **The sheet.** In Google Sheets: File → Import → `../social-calendar-30-days.csv`. Name the tab
   `calendar`. Fill `post_date` for the 30 rows as `2026-12-07` (year-month-day), day 1 on the
   Monday you start. Leave `status` as `draft`.
2. **Import.** n8n → Workflows → Import from file → `01-daily-draft.workflow.json`.
3. **Three logins (n8n → Credentials).** Keys go only into n8n, never into a chat, a file or the sheet.
   - *Google Sheets* — sign in with the Google account that owns the sheet. Pick it in both sheet
     steps ("Read the calendar", "Save to the calendar").
   - *Header Auth* for Claude — Name: `x-api-key`, Value: your Claude API key. Pick it in "Ask Claude".
   - *Telegram* — make a bot with @BotFather, paste its token. Pick it in "Send to the person".
4. **Two addresses.**
   - In both sheet steps, replace `PASTE-THE-GOOGLE-SHEET-ADDRESS-HERE` with the sheet's address
     (or choose the sheet from the list) and check the tab is `calendar`.
   - In "Send to the person", replace `PASTE-THE-TELEGRAM-CHAT-ID-HERE` with the person's chat id
     (the person sends the bot one message first; @userinfobot shows the id).
5. **Try it.** Put today's date in one row's `post_date`, press "Test workflow". You should get one
   Telegram message, and the row should now hold four captions and `status = drafted`.
6. **Switch it on** (the Active toggle). The workflow's time zone is already Asia/Karachi.

## What happens on a normal day

| Step | What it does |
|---|---|
| Every day 8 am | starts the run |
| Read the calendar | reads all rows of the sheet |
| Pick today's row | the row with today's `post_date` and `status = draft`; none → the run ends quietly |
| Ask Claude | one call to the Claude API (`claude-opus-5-5`) with the row's facts only |
| Read the captions | checks that all four captions came back; otherwise the run fails and nothing is saved |
| Save to the calendar | writes the captions and `status = drafted` on that row (matched by `day`) |
| Send to the person | one Telegram message: the line for the picture, what to show, the four captions |

A row is drafted once: after `drafted` it is not picked again. To draft a day again, set its
`status` back to `draft`.

## If something goes wrong

- **No message arrived.** Open n8n → Executions. A red step says which login or address is wrong.
- **"Claude did not answer with JSON".** Run it again; if it repeats, look at the row for odd characters.
- **The sheet step cannot find a column.** The first row of the sheet must be the CSV's headings, unchanged.
- **The Claude step says 401.** The Header Auth name must be exactly `x-api-key`.

## Changing it

The code of the two code steps lives in `pick_today.js` and `read_captions.js` (the caption rules
are in the first). After a change run `node build_workflow.mjs` — it rebuilds the workflow file and
tries the code on the calendar — then import the file again.
