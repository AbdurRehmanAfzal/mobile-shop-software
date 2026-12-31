# 10 — Architecture Decision Records

Format: ID · date · status · context · decision · consequences. Append only; supersede rather than edit.

## ADR-001 · 2026-10-22 · Accepted · Rebuild as v2 instead of extending v1
Context: v1 (see docs/08) lacks tenancy, auth, migrations, tests and uses float money with mutable balances and a half-done model refactor. The product must be multi-tenant SaaS with an immutable device history.
Decision: New codebase under `backend/` and `frontend/`; v1 moved to `legacy/` as reference. Reuse seeds, Urdu strings, bilingual component designs, and domain rules.
Consequences: Short-term slower (foundation first); long-term every feature lands on tenancy/ledger/events correctly. Legacy is never deployed.

## ADR-002 · 2026-10-22 · Accepted · Append-only ledger + append-only device events
Context: Balances and device status must always be explainable (shop disputes, audits).
Decision: Money moves only through `ledger_entries` grouped in balanced `ledger_groups`; device status only through `device_events`. Projections (`party balance`, `device.status`) are derived. Corrections are reversing entries.
Consequences: Slightly more code per document type (PostingService), but statements, cash book, P&L and history come from one source; enables offline sync later.

## ADR-003 · 2026-10-22 · Accepted · PostgreSQL for cloud, SQLite for local, same ORM
Context: SaaS needs scale and isolation; a shop PC without internet needs zero-ops.
Decision: SQLAlchemy 2 + Alembic targeting both; UUID keys; no DB-specific SQL outside a small compatibility layer. Row Level Security added on Postgres as a second wall.
Consequences: Avoid Postgres-only features in core paths; CI runs both.

## ADR-004 · 2026-10-22 · Accepted · One frontend codebase: React PWA, then Capacitor for Android/iOS
Context: Owner wants web, Android and iOS with a small team.
Decision: React + TypeScript PWA first; wrap with Capacitor for store builds and native camera/print/share.
Consequences: No React Native; native-only UX is limited to plugins. Revisit only if store-grade performance demands it.

## ADR-005 · 2026-10-22 · Accepted · WhatsApp Cloud API (Meta) over Twilio
Context: Twilio was in v1; cost and local reliability matter in Pakistan.
Decision: Abstract `Messenger` interface; first provider = Meta WhatsApp Cloud API, SMS via a local gateway; until API approval, use "share via WhatsApp" deep links.
Consequences: Needs Meta Business verification before Phase 3 messaging goes live.

## ADR-006 · 2026-10-22 · Accepted · Git authorship
Decision: All commits authored by Abdur Rehman Afzal only; no AI co-author trailers. Enforced via repo-local git config and CLAUDE.md.

## ADR-007 · 2026-10-22 · Accepted · Design direction "Emerald & Gold", light default with dark/system option
Context: v1 UI judged "not modern, not luxury" by ~50 shopkeepers (FR-PLT-08). Mockup of 5 screens reviewed by the owner.
Decision: Adopt Direction A (warm off-white ground, charcoal-green hero surfaces, emerald primary, gold for money). Light is the default; dark and system themes are user-selectable. Tokens live as CSS variables consumed by Tailwind; all UI is built from the bilingual primitives. No emoji icons; Lucide stroke icons.
Consequences: Every new screen must use the tokens and primitives; both themes must be checked for contrast when adding colours.

## ADR-008 · 2026-10-22 · Accepted · Hosting on the owner's Hostinger VPS with Docker Compose
Context: Owner has a Hostinger VPS and Hostinger shared hosting.
Decision: Run PostgreSQL 16 + FastAPI + Caddy (static SPA, reverse proxy, automatic HTTPS) via `deploy/docker-compose.yml` on the VPS. Shared hosting is not used for the app (no long-running Python/Postgres); it may host a static marketing page later. Nightly `deploy/backup.sh` (pg_dump + uploads, 14-day retention). See docs/12-DEPLOYMENT.md.
Consequences: First real PostgreSQL run happens on the VPS; migrations were rendered to PostgreSQL SQL offline and all 35 tables generate cleanly, but runtime behaviour on Postgres must be smoke-tested after the first deploy.

## ADR-009 · 2026-10-26 · Accepted · Design v2 "Dukaan counter" replaces the Easypaisa-style home (supersedes the look of ADR-007)
Context: Owner and 10 testers: the UI is not easy and feels like an Easypaisa clone (a payment app). Named problems: too many steps, words not understood, hard to find things, crowded home. Used on phone and laptop equally. Owner's must-answer list: how much I owe / am owed and to/from whom, stock worth (by brand and model), add stock, sell (also on udhaar), any day's sale and udhaar.
Decision: Counter/POS direction from the approved mockup https://claude.ai/artifact/AyT6sqrTu2u1BTHqowjNqH . One colour-coded tile per job with one plain word; the home answers the owner's questions in place (day chips today / yesterday / date); dark-ink primary instead of the green band and hidden-amount card; sale in three steps with the customer asked only for udhaar; laptop gets the same tiles as a side menu with F-keys. New endpoints `/reports/stock-summary` and `/reports/day` feed it. Token names stay (emerald, receivable, payable, hero…) so older screens keep working while they are moved over.
Consequences: Remaining screens (purchase, repairs, parties detail, settings…) must be restyled on the v2 tiles/tokens and plain words; every new string is written in shopkeeper language, not accounting terms.

## ADR-010 · 2026-10-26 · Accepted · Roman Urdu as a third UI language
Context: Owner asked for Roman Urdu (Urdu in Latin letters, as shopkeepers type on WhatsApp) next to Urdu and English, with language and theme switches on the home header.
Decision: Locale `roman` (`frontend/src/i18n/locales/roman.json`, same keys as en/ur). It renders like English (LTR, Manrope); `useLang()` exposes `roman` and `pick` prefers `BiText.roman`, falling back to English. Header shows Language (sheet: اردو / Roman Urdu / English) and a one-tap Light/Dark switch. Server-side text (API error messages, printed receipts, PDF pages, shop default language) stays en/ur for now: in Roman mode errors show in English.
Consequences: every new string needs en, ur and roman; one-language-at-a-time rule still holds.

## ADR-011 · 2026-10-26 · Accepted · Default look "Modern" (Stripe × Google Material)
Context: Testers found the v2.0 pastel tiles childish; owner decided the UI should be Stripe- and Google-inspired.
Decision: New default look `modern`: Stripe navy text, #F6F9FC ground, white cards with hairline + soft shadow, single blurple accent (#635BFF), Inter, tighter radii, Material-style active-tab pill. Font and radius became tokens (`--font-sans`, `--r-btn`, `--r-card`) so looks can change them. Professional, Navy and Colorful remain selectable until the owner confirms; then the unused ones can be deleted. The look preference moved to storage key `mobileshop.look` so earlier test choices do not hide the new default.
Consequences: blurple is the primary-action colour in Modern (not a default browser blue); money meaning colours (amber to get, red to give) are unchanged.

## ADR-012 · 2026-10-26 · Accepted · Shops are opened only by the product owner (super admin)
Context: Owner: there must be no "create a shop" on the login page; only the product owner opens shops for customers.
Decision: `PUBLIC_SIGNUP` (default false) gates `POST /auth/signup` (`signup_closed` 403); it is on only in the local dev/test setup so automated tests can make throwaway shops. Super users are the mobile numbers in `SUPERUSER_PHONES`; `/me` exposes `is_superuser`. `GET/POST /api/v1/admin/shops` (super user only) lists every shop and opens a new one (organisation, shop, owner login, default cash account) without logging in as it. Frontend: More → Super admin (only for super users) with a shop list and "Open a new shop" that ends with the owner's login and a WhatsApp share. Login page has no create-shop button; it shows "Want this app for your shop? Contact us" and the maker's footer (OOP Solutions, oopsolutions.com, Abdur Rehman Afzal +92 316 4001668).
Consequences: production `.env` must set `SUPERUSER_PHONES` to the owner's login number(s) and keep `PUBLIC_SIGNUP=false` (compose passes both). The /signup page still exists for tests; in production it only shows the "closed" message.

## ADR-013 · 2026-10-27 · Accepted · Deploy like the other OOP Solutions apps: Traefik on the shared VPS, images from CI
Context: All of the owner's projects run on the Hostinger VPS in Docker behind the existing Traefik (`n8n-traefik-1`, network `n8n_default`) and deploy with GitHub Actions over SSH as a restricted `deploy` user (oop-solutions website). Our earlier compose used its own Caddy on 80/443, which would clash with Traefik.
Decision: The stack opens no ports; `web` (Caddy on :80, SPA + `/api` proxy) joins `n8n_default` with Traefik labels (`websecure`, certresolver `mytlschallenge`, http→https). db and backend sit on a private `internal` network; backend has the alias `mobileshop-backend` so it never collides with another app's "backend" on the shared network. CI (`ci.yml`) runs on develop/PRs: ruff + pytest, Alembic up/down/up on PostgreSQL 16, typecheck + vitest + build, and the real production images together with a smoke test. Releases (`deploy.yml`, push to main) build images to ghcr.io tagged with the commit, then `deploy@VPS` runs `sudo -n /opt/mobileshop/deploy.sh <sha>` (pull, up, health check, automatic rollback to the previous tag). `setup-vps.sh` prepares /opt/mobileshop, a root-only .env with generated secrets, the one-command sudoers rule and the nightly backup cron.
Consequences: the VPS never builds code (low RAM use, fast deploys); a deploy is one SSH command; rolling back across a migration still needs a DB restore. Live camera scanning works once the app is on its https domain.

## ADR-014 · 2026-10-28 · Accepted · PDFs are made on the device from the server's print page
Context: Owner: every report and invoice must be downloadable and shareable. "PDF" used to open the print dialog ("Save as PDF"), which gives no file to share and does not exist in the Android WebView. Server-side PDF libraries shape Urdu Nastaliq poorly or need heavy system packages (WeasyPrint); html2canvas was tried and mis-drew Urdu (brackets reversed, words run together, text shifted over borders).
Decision: `lib/share.ts printPagePdf` loads the same print HTML the server already makes into a hidden frame, inlines the Google font files as data URLs, and has the browser itself draw it (SVG foreignObject from a data: URL onto a canvas; a blob: URL would taint the canvas), then jsPDF (lazy-loaded) wraps it: one 80 mm page for thermal receipts, A4 pages cut at blank rows otherwise. Excel/CSV still come from the server. Saving: browser download, or the app's Documents/MobileShop (@capacitor/filesystem 6); sharing: `navigator.share({files})`, or Capacitor Share in the app; a browser that cannot share files downloads instead and says so. If the app cannot save, the older Chrome link path is used.
Consequences: PDFs are pictures of the page (text is not selectable), but Urdu looks exactly as printed and there is one layout to maintain. Very long reports are scaled down to stay under the ~16 megapixel canvas limit of phones. Needs a new APK for the filesystem plugin.

## ADR-015 · 2026-10-28 · Accepted · Held sales are carts kept on the server, not transactions
Context: Owner asked for the POS "hold sale".
Decision: `held_sales` (shop_id, label, total, items, cart JSON as the sale screen had it, created_by). Holding records nothing in the ledger, device_events or stock; the device is not reserved. Resuming loads the cart, deletes the held row and drops phones that are no longer in stock; completing it is an ordinary sale with all the usual checks.
Consequences: a held phone can still be sold to someone else (the held bill then loses it, with a message). Any phone of the shop can resume a held bill. The cart format belongs to the frontend; an old held cart after a format change may need to be re-entered.

## ADR-016 · 2026-10-29 · Accepted · Scheduled messages run inside the API process; WhatsApp through Meta's Cloud API
Context: Owner wants udhaar reminders and the night report to go out by themselves. The VPS runs only the compose stack; adding a cron/worker service means more to set up by hand on the server.
Decision: `modules/notifications/scheduler.py` starts an asyncio task in the FastAPI lifespan that ticks every minute: `jobs.tick()` queues each shop's night report and reminders at the shop's own time (`job_runs` has a unique (shop, job, day) row, so two API workers cannot both send), then `jobs.dispatch()` sends queued WhatsApp messages through Meta's Cloud API (`provider.py`), claiming each row (queued → sending) first. Without WHATSAPP_TOKEN / WHATSAPP_PHONE_ID nothing is sent automatically: rows keep the wa.me link and the Reminders screen opens WhatsApp for one tap per message. Business-initiated messages need Meta-approved templates, mapped per key in WHATSAPP_TEMPLATES (one `{{1}}` body parameter carrying the rendered text).
Consequences: no new service; the clock stops when the API is down (missed days are not sent later). Each API worker ticks, serialised by the DB. The SaaS sends from one business number for every shop; messages name the shop. SMTP email is still not sent.

## ADR-017 · 2026-10-29 · Accepted · Subscription gate: warn, grace, then read-only; branches share the organisation's plan
Context: The owner is about to sell the software per shop per month and needs to see who has paid and to stop non-payers without losing their data.
Decision: `organisations.plan_expires_at` (already there) plus `monthly_fee` / `fee_note`. `modules/admin/plans.py`: status unlimited | ok | due_soon (≤ 7 days) | expired (≤ 15 grace days) | locked. `get_current_context` calls `assert_writable` for every request with a shop: a locked organisation gets 403 `plan_expired` on anything but GET; super users are never gated; `/me` carries `plan` for the banner. No expiry = unlimited, so nothing changes for shops opened before. Branches are more shops in the same organisation; owners are linked to each through `user_shops`, the client picks one with `X-Shop-Id` (More → My shops).
Consequences: a non-payer can still read and export everything (their data stays theirs); nothing is deleted automatically. Payment itself is recorded by hand (the super admin extends after receiving the fee). One plan per organisation, not per branch.

## ADR-018 · 2026-10-29 · Accepted · Offline: cached reads + an outbox of documents, posted once with Idempotency-Key
Context: Owner: markets lose the internet often; a sale must still be recorded. A full offline database with two-way sync is far more than the shops need and would multiply conflicts.
Decision: Reads: react-query's cache is persisted to localStorage (`mobileshop.cache`, 24 h, cleared on logout; queries `networkMode: 'offlineFirst'`), so the screens show what was last loaded. Writes: only the four counter documents (sale, purchase, payment, expense) work offline: `useDocMutation` with an `offline` option sends every such POST with a fresh `Idempotency-Key`; on a network failure it puts the request in `lib/offline.ts` (zustand, persisted as `mobileshop.outbox`) and resolves `{queued: true}`; `OfflineBar` sends the queue in order on reconnect, every 30 s and at start, stopping at the first network failure; a 4xx keeps the item with the reason for the user (retry / delete). Server: `core/idempotency.py` claims (shop, key) before creating, stores the 201 body and replays it for the same key; a concurrent duplicate gets 409 `in_progress`; keys live 7 days. Restored queries are invalidated at once (they are shown, then refetched when online; otherwise a reload within staleTime showed old data). Mutation `onSuccess` awaits invalidation online and not offline (a paused refetch would hold the screen).
Consequences: documents made offline get their numbers when they reach the server; two phones can sell the same device offline and the second is refused on sync (shown in red). Everything else (verification, reports, downloads) needs the server. Cached data sits in the phone's localStorage like the login token already does.

## ADR-019 · 2026-10-29 · Accepted · Per-shop modules: basics always on, the rest by plan or by hand, gated at the API
Context: Owner: when opening a shop we decide which modules it gets; some are basic, others come with the plan, and some are given individually.
Decision: `modules/admin/modules.py` holds the catalogue of ten switchable modules, each plan's defaults and the API-prefix → module map. `organisations.modules` (JSON) is NULL to follow the plan or a hand-picked list. `get_current_context` calls `assert_module(org, path)` for every shop request (403 `module_off`); super users are exempt. `/me.plan.modules` tells the app what is on; `lib/modules.ts` hides tiles, menu entries and buttons, and `ModuleGate` shows a plain page on a switched-off route. The super admin sets the plan and modules when opening a shop (`AdminShopCreate`) and later (`PATCH /admin/shops/{id}/modules`).
Consequences: basics (stock, sale, purchase, return, khata, payments, invoices, ID check, hisaab, settings, staff) can never be switched off. Dashboard, day hisaab and stock summary stay basic even though they live under /reports. Existing shops have NULL → their plan's defaults (trial = everything), so nothing changes for them until the super admin decides.

## ADR-020 · 2026-10-29 · Accepted · Software fees by manual transfer, reported in the app and approved by the product owner
Context: Owner asked how shops will pay. Pakistani shopkeepers pay by Easypaisa / JazzCash / SadaPay / bank transfer; a payment gateway (Safepay, PayFast) needs a merchant account and takes ~2-3 %, worth it only with many shops.
Decision: `admin/fees.py`: the product owner's accounts live in `platform_settings` (key `payment_accounts`, entered in the Super admin UI, never in code or docs); a shop owner reports a payment (`fee_payments`: amount, method, reference, screenshot via the files API with purpose `fee`, months); the super admin approves (plan extended through `plans.set_plan(extend_months)`, owner told by the `fee_received` WhatsApp template) or rejects with a note. `/api/v1/fees` (owner, MANAGE_SETTINGS) and `/api/v1/admin/fee-payments|fee-stats|payment-accounts`.
Consequences: no money moves through the software; approval is a human step with a record and a monthly total. A gateway can be added later as another "method" that approves itself.

## ADR-021 · 2026-10-29 · Accepted · The landing page lives inside the app at /welcome
Context: Owner wants a public page that sells the software: modules, screenshots, a sample video, prices and payment, deployed with everything else and without a separate site or DNS change.
Decision: `features/landing/LandingPage.tsx` at `/welcome`; `RequireAuth` sends a logged-out visitor on `/` there (deep links still go to /login). Copy in en/ur/roman under `landing.*`. Data from `GET /api/v1/public/info` (plans with prices from `PLAN_PRICES`, modules, the payment accounts entered in Super admin, the contact number). The form posts `POST /api/v1/public/shop-requests` (rate-limited per number) → `shop_requests` + a WhatsApp message to the product owner; Super admin lists them and opens the shop from one (`AdminShopCreate.request_id` closes it). Screenshots and the demo video are produced from a seeded demo shop by `frontend/scripts/landing-assets.mjs` (Playwright; `public/landing/`), webm only when Playwright's ffmpeg has no H.264.
Consequences: one deploy, same look as the app; prices are a constant until a settings screen is needed. The video does not play on iPhone Safari (webm) until the owner replaces it with an mp4 or a YouTube embed.

## ADR-022 · 2026-10-29 · Accepted · Installments (qist) are a plan on top of the normal invoice and payments
Context: Shops sell phones on monthly installments with an advance and a guarantor. The owner wants the schedule, who is late, taking an installment, and WhatsApp reminders, without a second ledger.
Decision: `installment_plans` (one per invoice: total, advance, months, monthly, due_day, first_due, guarantor name/phone/CNIC) is created inside `create_sale` when `SaleCreate.installments` is sent. Nothing is posted to the ledger for the plan itself: the invoice already carries the balance. The schedule (`service.schedule`) is derived on read from `invoice.paid − advance` applied to the installments in order, so a collection is just `payments.create_payment` allocated to that invoice (cash/online/cheque), and khata, day hisaab and statements stay the single truth. The last installment takes the remainder (`monthly × (months−1) < rest` is the only shape rule). Status active/closed/void follows the invoice. Reminders reuse the notifications outbox (`installment_due` / `installment_late`); the night tick's `installment_reminders` claim queues them for plans due tomorrow or late, at most once per 3 days per plan. Gated by module `installments` (pro, chain, trial).
Consequences: no per-installment rows to keep in sync and no new balance to drift; editing a plan after the sale is not offered (void the sale instead). A late fee or rescheduling would need an explicit plan edit later.

## ADR-023 · 2026-10-30 · Accepted · Staff activity is read from the audit log; hazri is one row per person per day
Context: The owner wants to see what each staff member did and who was at the shop, without a second bookkeeping.
Decision: `GET /api/v1/staff-activity` aggregates `audit_log` rows per user for a period (invoice/purchase/payment/expense/repair creates give counts and sums from the audit payload; every row counts as an action) and `/{user_id}/log` lists them with a derived `ref` (no / name) and `amount`. No new recording in the modules. Attendance is `attendance` (shop_id, user_id, day unique; status present/half/leave/absent; in_at/out_at; marked_by = None when the person checked in themselves). Check-in/out are self-service for any logged-in user; listing, summary and marking need MANAGE_STAFF. "Missing" days are counted from the day the user was created. Hazri is a switchable module (`attendance`: pro, chain, trial); the activity view is basic.
Consequences: activity numbers are only as complete as the audit payloads (they carry no/total/amount today); salary stays in expenses; late marks, shifts and leave quotas are not modelled yet.

## ADR-024 · 2026-10-30 · Accepted · Stickers are a server-rendered print page sized to the label
Context: Shops stick a price label with a barcode on every phone and item; printers vary (38–70 mm roll label printers, A4 sheets).
Decision: `GET /api/v1/labels/devices|items?ids&size|w,h&fields&copies&lang` returns HTML whose `@page` is the sticker's size (one sticker per page) or A4 with a flex grid; the browser print dialog / the existing PDF download does the rest, like receipts. Barcodes are Code 128 SVGs from `python-barcode` (pure Python, no fonts), scaled to the label width; the IMEI (or SKU) is also printed as digits. Field choices and size are saved on the shop (`label_prefs`, owner) and on the device (localStorage) for everyone. The buying price can be spelt with a 10-distinct-letter code word (`label_code_word`, default BLACKHORSE); the server only emits it for VIEW_COST roles, whatever the request asks.
Consequences: no label-printer driver or ZPL; any printer the phone/PC can print to works. Barcode scanning already reads Code 128 (IMEI) into search / sale. QR codes and a per-sticker layout designer are not included.

## ADR-025 · 2026-10-30 · Accepted · OTP codes ride on the WhatsApp sender; no sender, no code
Context: Owners and staff forget passwords; waiting for the super admin or the shop owner is slow. Public signup, when it opens, needs a real number.
Decision: `otp_codes` (phone, purpose reset|signup, HMAC-SHA256 hash of the 6-digit code with the app secret, channel, attempts, 10-minute expiry, used_at). `POST /auth/otp/send` (3 per number per 10 min; reveals only "unknown"/"registered") sends through `notifications.provider` when WhatsApp is configured, or echoes the code when `OTP_DEV_ECHO` (dev/e2e only); with neither it answers `delivery: none` and the app offers the old request flow. `POST /auth/otp/verify` burns the code after five tries and returns a 15-minute HMAC token bound to phone + purpose; `POST /auth/reset-password` consumes it once (a `used_token` row) and logs the user in; `/auth/signup` requires it when `SIGNUP_OTP` is on. No SMS gateway yet: the sender is one function to swap.
Consequences: self-service resets only once the VPS has WHATSAPP_* set; until then the UI falls back automatically. Codes never leave the server unhashed except through the configured sender or the dev echo.

## ADR-026 · 2026-10-30 · Accepted · Email goes through plain SMTP, dispatched from the same outbox
Context: Email messages (owner on sale/purchase, customer receipts, the night report) were queued but had no sender; WhatsApp needs a Business API that the owner has not set up yet, while any Gmail app password gives working email in minutes.
Decision: `provider.send_email` (smtplib, STARTTLS, optional login) behind `SMTP_HOST/PORT/USER/PASSWORD/FROM/STARTTLS`; `jobs.dispatch` claims queued rows of every configured channel and records `provider = smtp | whatsapp_api` with the error on failure. The night report can go by WhatsApp, email or both (`owner_daily_report_email`); the tick runs when either is set. No HTML mail, no attachments: the text template is the mail.
Consequences: one env block on the VPS switches email on for every shop; without it the Messages list still shows the queued mails and the settings screen says why. A PDF receipt attachment and per-shop SMTP accounts are not included.

## ADR-027 · 2026-10-30 · Accepted · The rate suggestion is statistics over the shop's own sales, not a model
Context: FR-AI-03 asks for a resale price suggestion. Shopkeepers mostly want to remember what *they* sold a model for; an LLM would cost money and still not know their shop.
Decision: `price_hint` reads the shop's non-void, non-returned device sale lines of the last 180 days for the model, narrowing to storage + condition when at least two samples exist, else condition, else the model. It returns last price/date/days-to-sell, low/high/median, the median rounded to Rs. 100 as `suggested`, average days to sell, the cost median only for VIEW_COST, and the same model's current stock with its asking range. Shown by one component in sale, add-stock and change-price with a one-tap "Use". Strictly per shop: no cross-tenant aggregation, even anonymised.
Consequences: free and offline-friendly; a new shop sees nothing until it has sold the model. A market rate across shops would be a separate, opt-in product decision.

## ADR-028 · 2026-10-30 · Accepted · The assistant is Claude with read-only, shop-scoped tools; photos are read with structured outputs
Context: Shopkeepers want to ask questions in their own words and to have CNIC and box labels read for them. The owner accepted the API cost once the free parts were done.
Decision: `modules/ai` uses the official `anthropic` SDK. Chat: `client.beta.messages.tool_runner` on `AI_MODEL` (default `claude-opus-5-5`, effort low, max 6 iterations) with `@beta_tool` functions closed over the current shop and `can_cost` — `hisaab`, `khata`, `phone_by_imei`, `stock`, `best_sellers`, `today_overview`, `rate` — which only call existing report/device/party services; the system prompt fixes the language (ur/en/roman), the shop's words and a short format. Photos: `client.messages.parse` on `AI_VISION_MODEL` (default `claude-haiku-5-5`) with Pydantic schemas `CnicRead` / `ImeiRead`; the app tries it first and falls back to tesseract.js / the barcode reader. One platform key; `ai_usage` counts calls and tokens per shop per day and `AI_DAILY_LIMIT` (200) refuses beyond it; the `ai` module switches the feature per shop. No fallbacks beta, no streaming: answers are short; a `refusal` stop reason becomes a one-line "cannot help". Photos are not stored.
Consequences: cost is bounded per shop and visible in the status; the model never writes and never sees another shop. Prompt caching of the system/tool prefix is left to the SDK's defaults for now. FR-AI-04 (drafting reminder messages) can reuse the same client.

## ADR-029 · 2026-10-30 · Accepted · The one-PC install is the same backend serving the web app, wrapped by a tray launcher
Context: Some target shops have poor internet. FR-PLT-04 asks for the same software on a shop PC without a server.
Decision: No second code path. `WEB_DIR` makes the FastAPI app serve the built React app (static `/assets`, SPA fallback) so one process on `127.0.0.1:8787` is the whole product; `app/local.py` prepares `%LOCALAPPDATA%\MobileShop` (SQLite, uploads, backups, `settings.env` with a generated secret and `PUBLIC_SIGNUP=true`), runs the bundled Alembic migrations, starts uvicorn in a thread, opens the browser and sits in the tray (pystray) with Backup / Open data folder / Quit. `LOCAL_MODE=true` makes new organisations `chain` with no expiry so the plan gate never locks a shop that pays nothing to a server. PyInstaller (one folder) + Inno Setup produce `MobileShop-Setup-<version>.exe`; `windows.yml` builds and smoke-tests it on a Windows runner. Phones on the shop's Wi-Fi reach it when `MOBILESHOP_HOST=0.0.0.0`.
Consequences: feature parity with the cloud by construction; updates = run the new Setup, data untouched. Backups are the shop's job (Desktop copy); no cloud sync, no multi-shop; WhatsApp/SMTP/AI features need internet when used.

## ADR-030 · 2026-10-30 · Accepted · Unit-wise money is derived from documents, allocations and the ledger — nothing new is recorded
Context: The owner found the biggest gap: a phone did not show its own money (what is still owed to its seller, what its buyer still owes, every payment on it), a person did not show their phones, and payables/receivables were netted into one balance.
Decision: No schema change. `modules/units` reads what already exists: purchase/invoice lines (one device per line) give the unit's agreed price; the document's `paid` minus its payment allocations gives what was paid at the time; `Payment.allocations` (document + amount) gives every later payment, attributed to a phone in proportion to its line when a bill has several; returns from `ReturnDoc.lines`. The phone's timeline merges device events with these money rows and carries `payable_after` / `receivable_after`. A person's page gets `receivable` (sold_to rows), `payable` (bought_from rows) and `other` = ledger balance − (receivable − payable), so opening balances and misc items stay visible and nothing is netted silently. "Pay / receive for this phone" is the existing payment endpoint with an explicit allocation. Payment receipts are server-rendered HTML like the invoice. Buying-side figures are null for roles without VIEW_COST.
Backdated documents (a `date` before today on a sale, purchase, payment, return or expense) now post their ledger entries at noon UTC of that day (`ledger.at_for`), so statements and day reports file them under their own date; entries typed for today keep their real order.
Consequences: every screen reads the same records, so the Vivo scenario reconciles by construction; no backfill, no new balance caches; proportional sharing on multi-phone bills is a convention the UI explains. A per-line allocation (choosing which phone of a bill a payment belongs to) would need an allocation schema change later.

## ADR-031 · 2026-10-30 · Accepted · The asking price is revised by an event, not an edit; price rules gate it per shop; a confirmation screen precedes every phone sale
Context: The owner's fraud case: a salesman changes a phone's asking price or sells under it and the owner has no trace; worse, a revised asking price at the sale would overwrite the one set at intake. The owner also wants a last look at cost / asking / sold / profit before a bill exists.
Decision: `devices.asking_price` stays the *current* asking; every change is a `PRICE_CHANGED` device event with `from`, `to`, `reason`, `source` (`manual` | `checkout`), the invoice number and `approved_by`, under the acting user and time, and the intake event keeps the first asking (`PURCHASED.data.asking`). A sale line may carry `new_asking_price` + `asking_reason`; the service records the change before the `SOLD` event and freezes the asking in force on the line (`invoice_lines.asking_price`) and in the `SOLD` event with `below_asking` and `approved_by`. Two shop rules (`shops.sale_rules`: `below_asking`, `asking_change`; each `allow` | `manager` | `pin`, default `manager`) are enforced in `sales/approval.require` for the sale and for the manual change: owner and manager always pass; `manager` refuses others (403 `approval_required`); `pin` asks for an owner's quick PIN (409 `pin_required`, 403 `pin_wrong`, five failures per shop lock ten minutes) and records the owner who approved. The sold price is always the line's `unit_price`: receipt, lists, reports and the unit money view read the same column; the report `GET /reports/price-changes` (REPORTS_ALL) lists `asking_changed` and `below_asking` rows with per-user counts. The frontend opens `SaleConfirm` on "Complete sale" whenever a phone is on the bill (cost only for VIEW_COST roles, flags, the PIN box in place), and the unit money view shows `original_asking` beside the current one.
Consequences: an asking-price history exists for every phone without a new table; the original can never be lost; the owner picks how strict the shop is. Invoices remain immutable (no amount PATCH). A rule per staff member and an approval by a manager's PIN (rather than the owner's) are not included.

## ADR-032 · 2026-10-31 · Accepted · The Shop Audit is a read-only module over the ledger, the documents and the device events, with period semantics opening · closing · as-of · current
Context: The owner's brief (`docs/16-SHOP-AUDIT-SPEC.md`): inspect every rupee, phone, person and employee action for any period, with historical balances, drill-down, exports and a security feed — without a rebuild, without fake numbers, without destructive migrations.
Decision: `modules/shopaudit` computes everything from what already exists and writes nothing (the only write that came with the programme is the cash ↔ bank `transfer` posting in `ledger`, P2). `core/periods.py` resolves presets and custom ranges on shop days with a previous period and an `as_of` day; every balance figure is returned as opening / closing / as-of / current (ledger `until`, device-event walk for stock), every flow as the period sum; revenue is the `sales` account, cash is the cash accounts, and the two are never mixed. Thresholds (age bands, high value, thin margin, performance, bypass) are per shop in `shops.audit_prefs` with defaults, validated on save, and returned with every classification. Limitations are stated in the payloads and on the screens rather than papered over (no due dates → age of debt; no purchase tax; no remittance fees). The security feed is owner-only and built from immutable records (device events, audit log, finalised bills); a wrong owner PIN on a price approval is now an audit row. Charts are in-house SVG on the design tokens; the complete report (`/shop-audit/report`) is built from the very same service calls as the screens, as a printable page or a workbook with a sheet per section. Backdated sales and returns now stamp their device events with the document time so history and as-of stock agree with the ledger; stock age counts shop calendar days from the intake of the current cycle. Additive migrations only: indexes (`a2b4c6d8e0f1`) and `shops.audit_prefs` (`b3c5d7e9f1a2`).
Consequences: dashboards, exports and the overview cannot disagree because they share code; nothing historical is rewritten; the owner can change strictness and thresholds without a release. Costs: the as-of stock walk reads every device event of the shop (fine for shop sizes; a materialised daily snapshot would be the next step for very large shops); per-bill remaining amounts are current, not as-of (payment allocations carry no date of their own); due dates, purchase tax and remittance fees need product decisions before they can be shown.

## ADR-033 · 2026-10-31 · Accepted · Promise dates, remittance fee / status and daily stock snapshots are optional, additive and derived-friendly
Context: After the Shop Audit landed, the owner said yes to the three open product decisions: due dates on bills, remittance fees / status, and a daily stock snapshot for very large shops.
Decision: (1) `invoices.due_date` and `purchases.due_date` are optional promise dates typed on udhaar sales and supplier credit; the udhaar audit calls a debt **overdue** only after that date (overdue totals, bands not due / 0-7 / 8-30 / 31-60 / 61+ / no promise date, per-row days) and keeps the age-of-debt view for everything else — nothing without a date is ever labelled overdue. (2) `payment_details.fee` and `status` (pending / received / settled) are typed with the remittance; the international report shows fee, net = PKR booked − fee, status and totals; the ledger still books the gross PKR amount the shop recorded. (3) `stock_snapshots` holds one derived row per shop and day (count, value at cost, value at asking), taken by the nightly tick (`stock_snapshot` job claim, once per shop and day) and rebuildable by the owner (`POST /shop-audit/snapshots/backfill`); `stock_at` reads a snapshot only when one exists for the exact day end asked for and falls back to the device-event walk, so figures never change by having a snapshot — only the cost of producing them. All of it is one additive migration (`c4d6e8f0a1b3`).
Consequences: overdue becomes real for shops that type promise dates, with no change for the rest; remittance costs are visible without altering the books; big shops get constant-time as-of stock for snapshotted days. Open: per-bill remaining as of a past day still needs dated allocations; the snapshot does not store the device ids (the per-unit as-of list still walks events).

## ADR-034 · 2026-10-31 · Accepted · Bulk Excel goes through the same services as the screens, previews first, and imports all-or-nothing
**Context.** Shops migrating from a register or another app have hundreds of phones, people and
accessories. Typing them one by one is the main onboarding pain. The owner asked for Excel
import / export with sample rows a shopkeeper can copy.
**Decision.** (1) A sheet per kind (stock, people, items, sales, expenses) with three sheets: Data,
Help, Lists; three yellow sample rows in realistic Pakistani words, recognised and skipped on
upload. (2) The import never writes rows itself: it calls `add_opening_stock`, `create_purchase`,
`create_party` + `post_party_opening_balance`, `accessories.create`, `create_sale`, `create_expense`,
so ledger postings, device events, verification status, audit rows and price rules are exactly what
the screens produce. Because those services commit, the import runs them under `deferred_commits`
(commit → flush) and commits once; any refusal rolls everything back. (3) Preview first (nothing
written), every row marked ok / note / error / skipped with the reason in the shop's language;
import is all-or-nothing unless the user ticks "skip rows with errors". (4) Each upload is recorded
in `bulk_imports` with its SHA-256, so the same file is warned about; the audit log gets one row per
import. (5) Owner and manager only (the sheets carry cost prices). (6) Returns, repairs, loans,
exchanges and installments are deliberately not importable: they are state machines with documents
behind them.
**Consequences.** Migration of a shop takes minutes instead of days, and the data lands with full
history. New services must keep committing at their boundaries (the deferral relies on it). Payments
by sheet remain a later step (docs/18 §1).

## ADR-035 · 2026-10-31 · Accepted · Subscription reminders: staged bar + trilingual popup decided on the server, snooze server-side, soft-lock that still pays and backs up, signed offline renewal codes
**Context.** Owner addendum 3 (docs/19): shopkeepers must be reminded clearly before the plan ends, never annoyed, and never lose data; the provider needs a simple renewal flow, also for the one-PC install.
**Decision.** (1) The existing organisation plan / fee payments / soft-lock stay the model; new: `grace_days` (default 7, provider-wide and per shop), `plan_started_at`, `paid_on`, `receipt_no`, `plan_reminder_states` per user, `plan_renewal_codes`, `platform_settings.billing`. (2) `GET /plan/reminder` computes the stage with server time (and the clock guard) and decides `show_popup` from the stage rule, the server-side snooze and the last time shown; the client only decides *where* (never on sale / purchase / return / payment forms; on login, Home, or idle on a list). (3) Escalation voids an earlier snooze; a pending proof turns everything calm blue; a verified payment shows one thank-you with the receipt. (4) The popup shows English, Urdu and Roman together — the one deliberate exception to the one-language rule. (5) While locked the API still accepts fees, proof uploads, reminder calls and auth; exports and the backup zip are GETs and always work; nothing is deleted. (6) Renewal codes are Ed25519-signed by the SaaS server and verified locally with the public key, once per nonce, tied to the organisation. (7) Lock, unlock, snooze, report, verify, reject, renewal-code issue / redeem and backup are audit rows.
**Consequences.** Billing details live in the database, never in code; placeholders are hidden from shopkeepers until replaced. The grace default changed from 15 to 7 days. The popup's three-language layout is custom (`Tri`), not `BiLabel`.

## ADR-036 · 2026-10-31 · Accepted · A barcode is born with the unit in the purchase transaction, never changes, and hardware scanners are read by one keyboard-wedge listener
**Context.** Owner addendum 4 (docs/22): automatic barcodes on every purchase, labels that scan reliably, USB / Bluetooth scanners on every main screen, stock count, history under the barcode. Labels (ADR-024) and camera IMEI scanning already existed.
**Decision.** (1) `devices.barcode` / `accessories.barcode` with `barcode_type` and `manufacturer_code`; `new_device` and `accessories.create` assign the value inside the same transaction (`barcodes.service.assign_*`), so a failed purchase leaves nothing and a bought-back phone keeps its code. (2) The value is `shops.barcode_prefs.prefix` + zero-padded `shops.barcode_seq` (or the IMEI when the shop chooses), unless a custom / scanned code is given; uniqueness is checked against barcodes, IMEIs and SKUs of the shop; the sequence only moves forward. (3) Each barcode keeps the type it was made with; the shop's type setting applies to new ones. Code 128 default; EAN-13 (check digit computed), Code 39, QR; no Data Matrix. (4) Labels keep the ADR-024 engine; the barcode SVG is vector with 2.5 mm quiet zones; prints are audited and put on the phone's timeline. (5) Scanners: one capture-phase window listener (`lib/scanner.ts`) turns a fast key burst + Enter into a `scan`; screens claim scans with `useScan`, otherwise the shell looks the code up and opens the item; characters come from `e.code`, so the keyboard layout is irrelevant. (6) Lookup order: barcode → IMEI 1 → IMEI 2 → item barcode → SKU → maker's codes. (7) Backfill is idempotent (only rows without a barcode).
**Consequences.** Every phone and item has a stable scannable identity from day one; old stock gets one by backfill; a reprinted label of any age still works. Shops that scan into the Urdu layout work. The `scan` listener swallows the Enter of a scan so the focused form is not submitted by the scanner.

## ADR-037 · 2026-10-31 · Accepted · Accessories get a product card, purchase batches and price tiers on top of the existing rows — additive, pieces stay the base unit, the average stays the default
**Context.** Owner addendum 5 (docs/24): audit the accessory fields first, then upgrade to what mobile-shop POS systems track (brand, fit, grade, variants, supplier SKUs, warranty, units, price tiers, tax, location), record every purchase as a batch with its cost, keep a full timeline, obey the price rules at the counter, add filters and reports — without duplicating or renaming anything.
**Decision.** (1) The existing `accessories` row stays the item: `qty` is always pieces, `price` is the retail price, `avg_cost` the weighted average per piece; 28 nullable / defaulted columns are added for the card (docs/25 §2). A variant is its own item (own SKU / barcode / stock / prices); there is no parent-child table. (2) `accessory_batches` records every incoming lot (purchase, opening, return, adjustment) with `qty_left`; every outgoing movement empties the oldest first, so batches always show what is still here. Valuation is a shop setting (`item_prefs.valuation`): average (default) keeps `avg_cost` as the cost of a sale; FIFO puts the exact batch cost on the sale. (3) `accessory_price_changes` keeps cost / retail / wholesale / minimum / promo history (edit, purchase, bulk, markup). (4) Units: the shop table (dozen 12, box, carton) plus per-item `pack_units`; a purchase line typed in dozens is converted to pieces and a per-piece cost in the service; the typed unit and count are kept on the line. Freight / loading on a bill is spread over its lines like the discount and added to the item cost and to the supplier total. (5) Price at the counter: promo while running → dealer (`parties.wholesale`) → retail; under the minimum price the sale needs the same approval as a phone under its asking price (`sale_rules.below_asking`); under cost the owner / manager must confirm the loss; negative stock only when `item_prefs.allow_negative_stock`. (6) `invoice_lines.warranty_until` is set from the item's (or the line's) warranty days, so a claim can be checked by invoice or by scanning. (7) Migration `a8b0c2d4e6f8` is additive, backfills one "Opening stock" batch per item with stock, is idempotent and resumable (checks before each add), and drops nothing. (8) Transfers between locations are not stock events (single-shop stock; `location` is a shelf label).
**Consequences.** Old data is untouched and still displays; new screens read the extra columns when present. The item page can answer "where did this come from, what did it cost, what is left" for every piece bought from now on, and at the average for older stock. Per-line GST stays informational until the FBR invoice totals are decided (docs/25 §5).

## ADR-038 · 2026-10-31 · Accepted · Tablets and smart watches stay on the one device model: `category` is the device type, a spec sheet in JSON with a per-shop model library, lock checks as an event, reclassification that touches nothing else
**Context.** Owner addendum 6 (docs/26): audit first, then make tablets and smart watches first-class — spec-sheet fields, grade, lock status of used units, a model library that fills itself, a duplicate check that shows history, PTA only with a SIM, filters and reports by type, a safe reclassification tool, and no regression for phones.
**Decision.** (1) No `device_type` column: `devices.category` (phone / tablet / watch, default phone since 2026-10-28) *is* the type; the brief's MOBILE / TABLET / SMARTWATCH are its labels. (2) What is filtered or enforced becomes a column (`ram_gb`, `grade`, `warranty_by`, `lock_checks`, `lock_checked_at / by`); the rest of the spec sheet is `devices.specs` JSON with a fixed key list (`types.SPEC_KEYS`), because the keys differ per type and change with every new model. (3) The shop's model library `model_specs` (per shop + model, unique) learns from every saved unit (only non-empty values, never erasing), can be edited and imported from CSV, and overlays `models.specs` (global). The add-device form fills itself from it. (4) A used tablet / watch must carry its lock checks (or the tick "lock checked and removed") when bought; used phones only when `device_prefs.require_lock_check` is on (default off, so existing phone flows and tests are unchanged); opening stock is exempt. A lock recorded as `not_cleared` refuses the purchase and later the sale (`lock_not_cleared`). Every check is a `lock_checked` event with who / when / what. (5) `GET /devices/imei/{x}` also takes a serial number, so the duplicate warning and the in-stock block work for Wi-Fi units; the chip links to the unit's page. (6) Reclassification (`/devices/reclassify/preview|apply`) changes only `category` (+ the derived `cellular`, storage / size / PTA consistency) and optionally the model, writes a `reclassified` event, and refuses units whose model is of another type or that lack an IMEI for "phone"; IMEI / serial, barcode, events, invoices and balances are untouched. One counted item becomes one unit (`/devices/from-item/{id}`): the item loses one with a reason, the unit enters as opening stock at the item's cost, both sides note each other. (7) The bill names the type, storage / RAM, colour, condition / grade and PTA under the device line; labels add RAM. (8) `GET /reports/stock-by-type` (count, cost, asking value, used, lock unchecked / failed, non-PTA, older than 60 days); the other asked-for reports already existed by category. (9) Migration `b9c1d3e5f7a9` is additive, idempotent and reversible.
**Consequences.** Phones, tablets and watches share one timeline, ledger, barcode rule, anti-fraud rules, exports and e2e; a unit's type can be fixed later without losing anything. Per-unit specs stay free-form inside a known key list, so reports can still group by RAM / grade. "Factory unlocked" is a lock check (`carrier`), not a PTA status.

## ADR-039 · 2026-11-01 · Accepted · Provider console: the owner's business view is derived from fee payments and organisations; every license key is stored; usage is a throttled last-active stamp and a one-PC heartbeat
**Context.** The owner (docs/28) wants one place to see income, who paid through which channel, time left per shop, packages, pending / upcoming / overdue fees, who uses the cloud app and who the one-PC install, and to find, resend, renew and cancel license keys — with a magic link. Issued renewal codes were not stored, so a lost key could not be found.
**Decision.** (1) `GET /admin/business/{overview,shops,payments,keys}` derive everything from `fee_payments` (approved = received), `organisations` and `license_keys`; MRR = monthly fee of paid plans not expired / locked; "coming" = fee of plans ending in 7 / 30 days; "overdue" = past end. Channels are grouped case-insensitively. (2) `license_keys` keeps every issued key (code, months, note, issuer, status issued / redeemed / revoked, sends, magic-link token valid 7 days and its opens); renewing issues a new key and revokes the unused old one; a revoked key is refused on the cloud and listed in the heartbeat answer. Sending is free: the owner's WhatsApp / SMS app opens with the key, steps and link. (3) `organisations.last_active_at` is stamped once a minute per organisation from the auth dependency (before the request's own work, best-effort); "online now" = used in the last 10 minutes. (4) The one-PC install posts `POST /public/heartbeat` hourly when `SAAS_URL` is set (version, keys used); the provider sees it as offline with its last-seen time. (5) On a one-PC install the first valid key links `license_org_id` to the customer it was issued for (the local organisation has its own id, which made codes unusable before); later keys must match. (6) Migration `c1e3a5b7d9f1` additive and reversible.
**Consequences.** The owner can answer "who paid, how, how much is coming, who is about to lapse, who is actually using it" from one screen and recover any shopkeeper's key in two taps. A key redeemed offline before it was revoked cannot be taken back; the heartbeat needs internet on the shop PC.

## ADR-040 · 2026-11-01 · Accepted · Business profile on the shop row; one printed header / footer; the currency is a label over PKR
**Context.** The owner wants shops to set their logo, their own details, business details, NTN and the currency, with research on what else belongs (docs/30).
**Decision.** (1) Profile fields are columns on `shops` (legal name, tagline en / ur, business type, registration, year, province, email, website, social, opening hours, owner name / CNIC, FBR POS ID, bank details, terms en / ur, currency, print choices); NTN / STRN / CNIC / email are validated. (2) The logo is uploaded through `POST /shops/current/logo` and printed inlined as a data URI, so printed pages, PDFs and shared links show it without a login. (3) `auth/profile.py` builds one header and one footer for printed documents (sale bill, repair slip), driven by the shop's print choices. (4) Money is always PKR (hard rule); `shops.currency` only decides how it is written (sign, before / after, paisa). The app reads it from `/me` and formats every amount through `formatMoney` / `withCur`. (5) Migration `d2f4b6c8e0a2`, additive.
**Consequences.** A shop's change in Settings shows on every bill and screen at once. Notification templates and Excel sheets keep "Rs." until moved to the label. FBR POS transmission stays out of scope.

## ADR-041 · 2026-11-02 · Accepted · Len-den is a payment with purpose `lending` in the person's one khata, posted under its own document type, adjusted against bills only on demand
**Context.** Shops give and take money with people with no bill; the same person may later buy or sell (docs/32). Such money already reached the khata as a stand-alone payment, but every report called it udhaar received / paid to people, and it could never pay a later bill.
**Decision.**
- (1) `payments.purpose` (`bill` default, `lending`), migration `e3a5c7e9f1b3`, additive.
- (2) A lending entry posts to the same party account, so the khata nets with later bills. Its ledger group is `lending` (reversal `reversal:lending`), and every report names it: cash reasons `lent` / `borrowed`, day report `lending`, udhaar movement `lent` / `borrowed`, overview `lent_in_period` / `borrowed_in_period`.
- (3) A lending entry is never allocated when made; allocations on one are refused.
- (4) Open len-den per person = unallocated lending out − unallocated lending in. It is a part of the khata, never a second balance.
- (5) `POST /payments/settle/{party_id}` puts free money (advances first, then the net of len-den) on the person's open bills, oldest first. The ledger is untouched; it only marks the bills paid, and it is an audit row.
- (6) A report screen `/shop-audit/lending` and the complete-report section `lending`.

**Consequences.**
- Existing payments read as before (`bill`).
- Adjusting is a deliberate button, not automatic at the counter.
- No interest, due date or reminder for len-den.


## ADR-042 · 2026-11-02 · Accepted · Len-den return dates: one optional date per entry, the earliest open one counts per person; reminders to people who owe, alerts for what the shop owes
**Context.** The owner wants reminders for len-den (docs/32 §7).
**Decision.** `payments.due_date` and `reminded_at` (migration `f4b6d8f0a2c4`). The status is derived per person from their open entries on their side. A person who owes the shop gets a WhatsApp reminder, by hand or from the night job (a day before, on the day, then every 3 days; only when the shop's udhaar reminders are on). What the shop owes is never messaged to the person; it is shown to the owner (home, overview, audit). Changing a date is an audit row; nothing is deleted.
**Consequences.** The udhaar reminder (balance untouched N days) and the len-den reminder can both reach the same person; each has its own gap.

## ADR-043 · 2026-11-02 · Accepted · Help on everything: one `Help` component, texts per module namespace, a test that no term lacks a language or an example
**Context.** Shopkeepers asked for an info icon with an example on every field, tab and card (docs/33).
**Decision.**
- `Help` takes any `help.<term>` (nested) and a small size; `Section`, `KV` and the phone / CNIC / IMEI inputs take a help key; the phone / CNIC / IMEI inputs show a default one.
- Every term has `title`, `body` and `example` in en / ur / roman. `Help.test.ts` scans the code for literal terms and fails on any gap.
- Terms built from server keys go through literal maps (`helpKey: '...'`), never template strings.
- Shared wording lives once in `help.common.*`; module texts sit under the module's namespace.

**Consequences.**
- A new screen or field without its texts fails the test.
- Tabs that are buttons get one icon beside the group, which explains the selected tab.

## ADR-044 · 2026-11-03 · Accepted · Repair labs are `technician` parties; one `repair_dispatches` row per trip; the lab's charge is booked on return; a repair sticker with picked fields
**Context.** Shops send phones to many repair labs in the market and want each lab's complete record, the history in the repairs module and in the audit, and a sticker with the phone's details whose fields they choose (docs/34).
**Decision.**
- (1) A lab is a party of kind `technician`.
- (2) `repair_dispatches` keeps every trip: sent / back (fixed or not, charge, paid now) / cancelled. One open trip per job.
- (3) The charge is booked when the phone comes back, credited to the lab's khata less what was paid now:
  - customer's phone → `cogs`;
  - own phone → `inventory` and the phone's cost.
  Delivery books only an outside cost no trip already booked.
- (4) Back fixed → `repaired` + the "ready" message.
- (5) Status log, audit row and (own phone) `note` device event on every step.
- (6) `/labels/repairs` prints the sticker with the fields asked for; the barcode is the job number and `barcodes/lookup` resolves it; the screen lock is never printed.
- (7) `/shop-audit/repairs` and the report sections `repairs` / `repair_labs`.

**Consequences.**
- Repair profit now includes outside lab costs on customers' phones.
- A lab's unpaid charges show on its khata like any payable.

## ADR-045 · 2026-11-04 · Accepted · Trial balance and balance sheet are derived from the ledger, never stored
- **Context:** Competitors (HysabOne, BluePrimes) sell "accounts"; shops' accountants ask for a balance sheet (docs/35 §5 item 1).
- **Decision:** `reports/accounts.py` sums the ledger per account up to the end of the shop's day.
  - Cash accounts add their opening balance, which lives on `cash_accounts`, not in the ledger, with the other side on "opening balances" (equity).
  - Party accounts fold into two lines: people who owe the shop / people the shop owes.
  - `expense:owner_drawing` reduces the owner's share on the balance sheet and is not an expense, as in the profit and loss report.
  - Profit so far = −Σ(income + expense accounts), so it equals P&L over all time.
- **Consequences:** Nothing new is stored or posted. Both reports are always balanced by construction; a check line shows it, and a test asserts it. Checked on 1,238 local shops: all balanced, profit equal to P&L.

## ADR-046 · 2026-11-04 · Accepted · Branch transfers: each shop keeps its own row for a phone; the move is two events and two ledger groups
- **Context:** Owners with branches (chain plan) need to move phones and items between them (`docs/35` §5 item 2). IMEI and barcode are unique per shop, and every old bill, return and verification points at the shop's own device row.
- **Decision:**
  - Phones: a move never changes a row's `shop_id`.
    - The sender's row gets `transferred_out` and the new status `transferred`; its history stays in that shop.
    - The receiver gets a row for the same unit, either a new one or its old row if the unit was there before. Its next event is `transferred_in`, and it carries the cost, asking price, barcode (when free in that shop) and verification result.
    - Both events are money events, so the generic events endpoint refuses them.
  - Items: the oldest batches leave the sender at FIFO cost and open a batch at that cost in the receiver's item with the same SKU. If the branch has no item with that SKU, one is made from the sender's card.
  - Money: stock moves at cost through a new equity-like account `branch_transfer`, nothing is sold and profit is untouched. Sender: Dr branch_transfer / Cr inventory. Receiver: Dr inventory / Cr branch_transfer. Across the owner the two sides cancel; the balance sheet shows the line under the owner's share.
  - Who: owner and manager (`view_cost` + `transact`), only to a branch of the same organisation that the user works in. Instant, with no "in transit" step.
  - The table is `branch_transfers` / `branch_transfer_lines` (migration `b6d8f0a2c4e7`, additive); numbers are `TRF-000001` per sending shop.
- **Consequences:**
  - Existing flows are untouched. Buying back a unit whose row is `transferred` works like buying back a sold one.
  - The receiving shop sees no verification documents, only the result; those stay with the sender's row.

## ADR-047 · 2026-11-05 · Accepted · The customer's repair status link is the job id signed with the server secret
- **Context:** Customers ask on WhatsApp "is my phone ready?"; competitors send customer notifications (`docs/35` §5 item 5).
- **Decision:**
  - The link is `/r/<job id hex>.<HMAC-SHA256(secret_key, "repair-status:<id>")[:24]>`. Nothing is stored and it never expires; a changed link fails with "not valid".
  - `GET /api/v1/public/repair/{token}` (no login) returns only:
    - shop name, city and phone;
    - job number, device and the IMEI's last 4 digits;
    - faults, status steps with dates, ready-by day;
    - bill or estimate, paid, left, warranty days;
    - "at the workshop" when the job is at a lab.
  - It never returns the customer's name or phone, the full IMEI, the screen lock, the lab's name, the technician or any cost.
  - The job page sends the link with a WhatsApp button addressed to the customer's number, or copies it. The page builds the link from its own address, as the license magic link does.
- **Consequences:**
  - The automatic "repair ready" WhatsApp message carries the link: "See it here: …". It is added 2026-11-05 through the `PUBLIC_URL` setting, which compose fills as `https://${APP_DOMAIN}`; when it is empty, the https entry of `WEBAUTHN_ORIGINS` is used. On a localhost / one-PC install there is no public address, so the line is left out.
  - The whole message is still the single `{{1}}` of the approved Meta template, so no new template approval is needed.
  - Rotating `SECRET_KEY` invalidates old links (and logs everyone out anyway).

## ADR-048 · 2026-11-05 · Accepted · Accounting audit: stock on the ledger always equals stock in the shop; a loss never reads as a profit
- **Context:** The owner asked for a full recheck of the accounts after shopkeepers were confused by a minus they could not explain. An invariant script ran over all 1,268 local shops and every report of the demo shops. Phone stock matched to the paisa everywhere and every group was balanced; the problems found are listed below.
- **Decisions:**
  - A sale's typed "other item" (not from stock) with a buying price posts Dr cogs / Cr **equity** (the owner's goods, like opening stock), never Cr inventory. A customer return of it reverses into equity.
  - A supplier return of a stock item takes the pieces out at their stock value (FIFO / average) as Cr inventory. A difference from the bill's price is posted to cogs. It no longer credits `purchases`.
  - A repair part's cost is what left the stock (the movement's FIFO / average cost), as for a sale.
  - A dealer bill's other item (not kept in stock) is spending: `expense:other_purchases`, a seeded category "Items bought, not in stock". It reaches every profit report. The old `purchases` account was in no profit report.
  - `ledger/corrections.py` adds new, keyed, dated correction groups for postings made before the fix. It runs once in migration `c7e9a1b3d5f8`; nothing is changed or removed.
  - Shop audit, repairs: profit matches each customer job's lab charge with its bill (the jobs given back in the period). Lab charges on jobs not given back yet are shown apart as "lab_waiting".
  - Display: `MoneyText` shows "−" whenever its colour does not tell the sign (`ink` / `muted`, or `signed`). The day report, Reports (gross / operating profit, best sellers, price changes) and item profit show a loss as "− 2,100", never as a plain number.
  - A cash / bank / wallet account's opening balance can be set later by the owner (audited). Cash & bank explains an account below zero, except cheques given and not cleared.
- **Not changed:**
  - A customer job's lab charge is still booked to cogs when the phone comes back (ADR-044); only the audit card matches it to the bill.
  - Cash can still go below zero; the app explains it instead of blocking a sale.

## ADR-049 · 2026-11-06 · Accepted · Tax-invoice details on every bill; phones taxed at import (Ninth Schedule) by a shop setting
- **Context:** The owner's sample FBR POS receipt and `docs/36` research: mobile phones are in the Ninth Schedule (sales tax paid at import, none added on later supplies), accessories carry the standard rate, and a tax invoice shows the total excluding tax, tax by rate and the amount in words.
- **Decision:**
  - `shops.phones_tax_at_import` (off by default, so existing shops' bills do not change): on, a taxed bill puts rate 0 on phone lines (`category == "phone"`) and prints why. The screen's `billTax` mirrors the server exactly (a per-phone rate).
  - `invoice_lines.tax_rate` stores each line's rate. On a taxed bill the receipt prints "Total excl. tax", one "Tax r% on base" line per rate, the phones' Ninth-Schedule note and "Total tax". Older bills (no stored rates) print as before.
  - `invoices.cash_tendered` (optional, must be ≥ paid) prints "Cash given" and "Change".
  - Every bill prints the cashier, the time, and the amount in words (`core/words.py`: lakh / crore, English and Urdu).
  - Migration `d8f0b2c4e6a9` is additive.
- **Next:** live FBR reporting (POS / IMS or Digital Invoicing) as in `docs/36` §4, once the owner provides sandbox credentials and a tax adviser confirms rates and PCT codes.

## ADR-050 · 2026-11-06 · Accepted · FBR Digital Invoicing built ready-to-plug: queued per bill, sent through PRAL's DI API, never twice, off by default
- **Context:** The owner wants all of our side done, so that only the NTN / STRN, the IRIS token and a tax adviser's word remain (`docs/36` §5). DI is FBR's current direction and has a documented 2025 spec and sandbox; POS / IMS can reuse the same queue later.
- **Decision:**
  - `shops.fbr_settings` (JSON) holds `enabled`, `env` (sandbox / production), `province`, and per kind of goods (phone / other device / item) the sale type, HS code and sandbox scenario.
  - The token is encrypted (Fernet, key derived from `SECRET_KEY`) and is write-only: no API returns it.
  - Switching on needs a token and the shop's NTN.
  - `fbr_submissions`: one row per bill (`invoice_id`, `kind` unique), status pending / sent / rejected, attempts, last error, the request and FBR's answer, `next_try_at`.
  - The bill is queued inside the sale's transaction. It is sent in a background task right after the response, and the scheduler sends what is waiting every minute.
  - A **claim** (`next_try_at` pushed two minutes, conditional update) keeps two workers from posting the same bill. An accepted bill is never posted again.
  - Outcomes:
    - Unreachable: retried after 1, 2, 5, 10, 30, then 60 minutes.
    - FBR "invalid" or a 401 / 403: rejected, until the shop fixes the cause and presses "Send again".
    - Accepted: `invoices.fbr_invoice_no`.
  - The receipt prints "FBR Digital Invoicing System", the QR (1 × 1 inch) of the FBR number and the number; until then it prints "FBR: waiting to be sent".
  - Payload (`build_payload`) follows the PRAL DI spec field names:
    - seller NTN, province (mapped to FBR's names), walk-in buyers "Unregistered";
    - per line: excl. value, tax, total, discount, the sale type and HS code by kind;
    - `scenarioId` only in sandbox.
  - Settings → "FBR Digital Invoicing" card (owner): on / off, sandbox / production, token, sale types and HS codes, "Test with FBR" (sandbox validate method, nothing recorded at FBR), and the waiting / turned-down list with "Send again". Each bill's page shows its FBR status.
- **Consequences:**
  - Nothing changes for shops that do not switch it on, and FBR being down never stops a sale.
  - Still to do once credentials exist:
    - run the sandbox scenarios (SN015 / SN026 / SN027);
    - confirm the DI logo image (we print the text "FBR Digital Invoicing System");
    - add sale returns as debit / credit notes (`invoiceRefNo`);
    - confirm sale types and HS codes with the tax adviser.
  - Tests use a stand-in for FBR; the real FBR is never called from tests.

## ADR-215 · 2026-12-31 · Accepted · A returned phone keeps its earlier cost or the cost after the cut
Context: shopkeepers — bought for 500,000, sold for 515,000, back with a cut of 25,000 (490,000 to the khata). ADR-101 put the phone back at 500,000, so the cut was profit now and selling it again for 495,000 showed a loss. They want to be asked, on the return, which cost the phone keeps, with both ways worked out on the screen, and the phone's cost to change once the return is saved.
Decision:
- A sale return takes `restock`: `old` (default — exactly as before) or `after_cut`. `returns.service.restock_costs` gives each returned phone's cost after the cut: its bill price without tax less its share of the cut (shared by price, the last line takes the rounding), listed only when lower than its cost — a cost is never raised; items keep FIFO.
- `after_cut`: the phone still comes back at its bill line's cost (ADR-101), then the same posting group lowers it — Dr cost of goods sold, Cr stock, with the phone — and `devices.cost_price` becomes the lower cost; the return's line keeps `cost` / `cost_after` and the phone's `sale_returned` event says `cost_before` / `cost_after`. Undoing the return reverses the group and puts the old cost back; a correction is undo + re-entry as before.
- The preview (`_cost_ways`) gives both ways from the same helper — the phone's cost, how much less it is worth, the effect on profit and the profit now — plus `cost_lowered` and a `margin_back` without the drop; the report and the list count the drop (`cost_lowered`) in the effect on profit and `profit_left`, and each phone shows its cost after the cut. The exchange's take-back passes `restock` too.
- App: the return's confirm shows "Which cost should the phone keep?" — two cards (Earlier cost / Cost after the cut), each with the server's figures; a tap asks the preview again (`CostChoice`, only when the server sent `cost_ways`, i.e. VIEW_COST and a cut that lowers the cost). The exchange's take-back card offers the same two. The return's page shows "Cost after the cut" and "Phone worth less by".
Consequences: over the return and the next sale the shop makes the same either way — only when the profit shows moves; `tests/test_return_restock.py` and `e2e/return-restock.spec.ts` pin it.

## ADR-214 · 2026-12-31 · Accepted · A return says the shop's whole profit on the phone
Context: the owner, on RET-000004 (sold 515,000, cost 500,000, cut 25,000): the card said "Effect on profit 10,000" and nothing said what the shop has made on the phone now. Asked for the figure, a profit column, the detail, and the same wherever returns show.
Decision:
- The server gives `profit_left` = the returned pieces' sale profit − the profit the return takes back + the cut (VIEW_COST, a login that may see profit, customers' returns only): per return and in the totals of the returns report (`report.py`), per return, per person and in the totals of the returns list (`ledger.py`), and in the return's preview (`preview.py`, = the cut income). The list's file gets "Sale profit taken back", "Effect on profit" and "Profit now" columns on the same rule.
- App: "Shop's profit on this now (sale + return)" (`ret.t.left`, help `ret.left`) as a tile, a bold line of the return's card, a line of each card in the list (with its two parts) and of each person; a "Profit now" column (`lv.c.profitNow`, `auto`) with "taken back" and "effect" as columns not ticked at first; each phone of the detail shows "Profit on its sale"; the preview and the exchange's take-back card show the same line. "Effect on profit" stays as it was.
Consequences: every figure is the server's — a new place that shows a return's profit reads `profit_left`; `tests/test_returns_report.py`, `test_returns_ledger.py`, `test_returns_preview.py` and `e2e/exchange-take-back.spec.ts` pin it.

## ADR-213 · 2026-12-30 · Accepted · A phone the customer bought here comes back in the exchange as a return
Context: shopkeepers — in an exchange the old phone is sometimes one the shop sold that same customer. The software bought it again as a trade-in, so the old sale's profit stayed, the udhaar on its bill stayed open and the phone had two purchases. They want the exchange to tell the two apart, show what it was sold for, its cost, profit and udhaar, take a cutting, and the same the other way on a purchase from a dealer; a Return button wherever a sold phone shows; and the return form to ask "any cutting?" and work the rest out.
Decision:
- Exchange: `ExchangeCreate.take_back` (`invoice_id`, `line_id`, `cut`) next to `trade_in` (one of them is needed, `exchange_needs_old_phone`). A take-back is the ordinary `returns.sale_return` of that bill line (`reason_code = another_phone`, `commit=False`, in the exchange's transaction): stock at the bill line's cost, the margin reversed, the cut income (ADR-101). Udhaar still on that bill is cleared first; what was paid less the cut is moved onto the new bill with the ADR-209 `_move` (no money, only the bills' paid) and what is still over can be handed back (`refund`, never above it). A phone sold to someone else is refused (`take_back_other_customer`).
- `exchanges.purchase_id` is nullable (no trade-in, no purchase) and `exchanges.return_ids` keeps the returns; deleting the exchange undoes the move, the sale, the purchase if any and the returns (in that order), and `force.py` handles an exchange without a purchase. Migration `9e2a4c6d8f0b` (additive).
- Purchase: `PurchaseCreate.give_back` (`purchase_id`, `line_id`, `cut`) gives back a phone bought from the same person and still in the shop, as `purchase_return` in the purchase's transaction (`give_back_other_seller` otherwise); the cut is the shop's loss.
- `GET /returns/candidates` takes `party_id` and, with `VIEW_COST`, gives a sold line's `cost` and `profit`.
- App: the exchange lists the customer's phones bought here first ("Phones X bought from you"), and a typed IMEI that is one of them offers "Take it back as a return"; the card shows the bill, sold for, paid, udhaar, cost and profit (cost / profit only with `VIEW_COST`), "Any cutting?" and "taken back for / clears udhaar / goes into the new phone"; the old-phone ID check is not asked for a phone that comes back. The purchase form shows "Give back a phone you bought from X?" (`GiveBack.tsx`) with a cutting per phone. A Return / Give back button is on each line of a sale bill (`/return/new?invoice=&line=`), of a purchase bill (the live return sheet on that line) and on the person's Phones list (`returnPath`). The sale bill's own Return opens the return form (the old in-page sheet is gone). The return form asks "Any cutting?" first; credit = price − cutting, and typing the credit fills the cutting back.
Consequences: a phone of the shop's own never gets a second purchase in an exchange; every figure is still the posting's (the app only lays out the candidates' facts); `tests/test_exchange_take_back.py` and `e2e/exchange-take-back.spec.ts` pin it.

## ADR-212 · 2026-12-30 · Accepted · The printed khata reads like the app
Context: the owner sent Waqas Discovery's printed khata (A4 PDF) after ADR-210: the screen said each line in words, the paper still said "Sale" for the 300,000 paid and "Sale return" three times; the money by channel showed "Paid Rs. 0" though 250,000 was handed back on the return, and "Bank" and "Online" as two rows for the one bank; the phone that came back read "Returned 0" and its 550,000 was still in the "Sold for" total (1,200,000).
Decision:
- The statement's Details column prints the ADR-210 words (`khata.SAY`, the same text as the app's `pkh.say.*` in en / ur) from each row's `say`, the memo under it; a line without `say` keeps its kind and memo.
- Money by channel also counts a return's money (`ReturnDoc` groups, posted only: cash out = handed back, cash in = taken back from a seller); a payment made "online" is named by the account it went to (bank / wallet), like a bill's counter money; a payment's older method (cash, bank, easypaisa …) stays what it says.
- A phone they gave back counts as Returned in the by-model table; the phones table's total leaves a phone that came back out of "Sold for" and profit (`phonecols`, so the person's sheet agrees).
Consequences: a new `what` in `ledger/plain.py` gets its line in `khata.SAY` and in `pkh.say.*` in three languages; `tests/test_khata_report_plain.py` pins it.

## ADR-211 · 2026-12-29 · Accepted · One payment in several ways (some cash, some bank)
Context: shopkeepers — on a sale, a purchase or a khata / len-den payment the money often comes or goes in two ways at once: of 5,000, 2,000 in cash and 3,000 to the bank. The software took one way per payment, so a shop typed it as all cash (the drawer and the bank both wrong) or made two entries by hand.
Decision:
- A payment may come in `parts` (`paymode.PayPart`: amount + the same `PaymentInfo` + an optional account), at most `MAX_PARTS = 4`. `paymode.split` checks they add up to exactly what was paid (`parts_total`, en / ur) and picks each part's money account with the existing `account_for`; nothing about a single-way payment changes, and a body without `parts` runs exactly as before.
- Sale and purchase: one document, one posting group with a cash line per part (walk-in and party alike); the bill keeps its first account in `cash_account_id`; each non-cash part keeps its details (`save_parts`). The bill's answer has `pay_parts`, read back from its own ledger group (`parts_of`, derived, nothing stored); the bill page and the printed bill (every design, through `paid_by_html`) say "Cash 2,000 · Meezan Bank 3,000". The cash handed over (change) is set against the cash part only; the day-close check covers every part's account. A delete reverses the whole group, so both parts go back. A correction is the same create, so it takes `parts` too.
- Khata / len-den: `POST /payments/split` makes one payment per part in one transaction (all or none) — each with its own number, receipt, correction and delete; bills named in `allocations` are shared out over the parts in order, without them each part goes FIFO as one payment would.
- App: under "How was it paid?" a switch "Paid in two ways?" (`SplitPay.tsx`) on the sale, the purchase (a bill paid in full or the part paid now on udhaar) and the khata payment form: a row per way (Cash · Online · Cheque, with the same bank / TID / cheque details through `PayExtra`), the last row is always "the rest" and fills itself, a summary of every way and the total, save waits until it adds up. No remittance part (it has its own amount in a foreign currency).
- Udhaar (owner 2026-12-30): on a sale or purchase on udhaar the switch shows at once (it waited for "Paid now" before); in this `free` mode every part is typed, "Paid now" is their sum and the rest of the bill stays udhaar, shown under the parts; the parts may not come to more than the bill.
- A fee received by hand in the control room (owner 2026-12-30): `parts` of `{way, amount, reference}` on `POST /admin/shops/{id}/payments`; a fee payment never posts, so it stays one payment and `fees.parts_words` writes its "how" — "Cash 2,000 + Meezan Bank 3,000" (over 60 letters: the ways in `method`, the whole at the front of the note) — after checking the sum (`parts_total`).
Not built: a split on the paid-amount correction of a purchase (`PaidFix` stays on the bill's first account), on the exchange, installments and repair payments, and on the shop's own fee payment sent for approval.
Consequences: a new screen that takes money and can be paid two ways uses `SplitPay` and sends `parts`, never two requests; `tests/test_split_payment.py` and `e2e/split-payment.spec.ts` pin it.

## ADR-210 · 2026-12-29 · Accepted · A return's preview and a person's khata told in plain steps
Context: owner — after the flow picture of the Waqas case (two phones, one return with a cut), the return's preview, the customer's screen and the ledger should be as easy to read. The preview showed sentences and, for the owner, accounting rows; the khata showed ledger memos ("INV-1 Waqas", "RET-1 return of INV-1") twice for a bill paid at the counter and twice for a return with a cut.
Decision:
- The sale return's preview (`returns/preview.sale`) also sends the bill's money as facts: `bill_total`, `bill_paid`, `bill_due_before`, `due_cleared`, `paid_for_it`, `left_in_khata`, `can_adjust` (read inside the same rolled-back run through `settle_summary`, ADR-209) and, with VIEW_COST, `margin_back` (the sale's own profit taken back, beside `retained_income`). The app's `MoneyStory` lays them out as the picture does — bill − still owed = paid for it − cut − handed back = stays in the khata — and the khata as two boxes, now → after the return. The app adds up nothing.
- Each statement row carries `say = {what, item, ref}` (`ledger/plain.explain`): bill / paid on the bill / bought / paid on a purchase / came back / cut on the return / handed back / sent back / money back from the seller / paid / lent, with the phone's name and the bill number. The words are the app's (`pkh.say.*`, three languages); the memo stays under it; a line it does not know, or a reversed one, keeps its memo.
Consequences: a new kind of khata line gets its `what` in `plain.py` and its `pkh.say.<what>` in three languages; `tests/test_return_credit_scenario.py` (preview facts, the five lines of the case) and `e2e/return-settle.spec.ts` pin it.

## ADR-209 · 2026-12-29 · Accepted · What a return left on a bill pays the person's other open bills
Context: owner's worked case — a phone sold to a customer for 550,000 (300,000 paid), a second sold to him for 650,000 on udhaar, then the first returned for 500,000 (a 50,000 cut, nothing handed over, the rest left in the khata). The books were right (khata 400,000, profit 100,000, the phone back in stock at 526,000), but the second bill still said 650,000 due: the 250,000 left by the return stayed as "paid" on the returned bill. "Adjust against bills" (ADR-041) used only payments with money left free, and money paid at the counter is the bill's `paid`, not a payment row.
Decision:
- What a return left is worked out by the server per returned sale bill: `paid − what is left of the bill − (handed back + cut)` of its returns not undone (`payments.service._return_credits`). It is a source of "Adjust against bills" before advances and len-den, oldest bill first; the summary says how much of the amount came from returns (`settle.in.from_returns`).
- Adjusting moves the bills' `paid` only: down on the returned bill, up on the open one. No money, no posting, the khata balance unchanged (it was already credited by the return). Both bills keep a note (`invoices.moved_in` / `moved_out`, migration `8d1f3b5c7e9a`), and the bill's page says it in words with an Undo (`POST /payments/moved/{invoice_id}/undo`, both bills as they were, audited).
- While a move stands neither bill is deleted, corrected or given another customer (`sales._later_links`); the delete-check says so (`bill_moved`) and the owner's delete-with-everything takes the move back first (`delcheck/force.py`). Undoing the return later needs nothing: the bills and the khata still agree (the moved part stays paid on the other bill).
- A bill's state after adjusting counts its returned lines (`status_for(total − returned, paid)`), as the return does; open bills are measured the same way.
- Screens: the Len-den tab's "Adjust against bills" adds the line "… was left from a phone or item that came back"; the return's done step shows the same offer (`SettleReturns.tsx`); the bill page shows the move (`BillMoves.tsx`).
Not built: the same for a return to a seller (purchase side) — the shop's cut and refund rules differ there and no case asked for it.
Consequences: `tests/test_return_credit_scenario.py` (the owner's case end to end, undo, force delete) and `e2e/return-settle.spec.ts` pin it; `tests/test_lending.py` now expects `from_returns` in the summary.

## ADR-208 · 2026-12-29 · Accepted · CRUD where it was still missing, and every list as cards or a table
Context: owner — find where create / see / correct / delete is missing, module by module, and give every list the table layout. ADR-177 (2026-12-14) had found every kind of entry complete; ADR-178…207 added new kinds, and ADR-183 had converted the lists of that day only.
How it was looked at: every write route (~210) set against the app's source; every list screen in `features/**` checked for `ListView`.
Found missing, and built:
- **A fee given on credit or a late fee** (`fee_dues`) could not be corrected or taken back. Now the provider corrects its amount (not below what was paid against it; a late fee's amount stays the fine's), the day promised and the note (`PATCH /admin/shops/{id}/fee-dues/{due}`), or **waives** it with a reason (`POST …/void`): the row stays as "void" (`voided_at / voided_by / void_reason`, migration `7c0e2a4b6d8f`), leaves every sum (`dues_left`, `dues_left_by_org`, `dues`), the shop's fees page and its invoice, and a waived late fee is never charged or raised again (`latefee.ensure`). The months it gave are taken back only when asked and only while the package still ends where that credit left it (`fee_due_moved` otherwise); nothing paid against it is waived (`fee_due_paid` — undo that payment first). Screen: `FeeCreditCard.tsx` (Correct / Waive on each row). `tests/test_fee_due_crud.py`.
- **A model's details** (`model_specs`): the server could replace them, no screen did; now Brands & models → Models → "Specs" on every model (`ModelSpecs.tsx`), and "back to the built-in details" (`DELETE /devices/model-specs/{id}`, the shop's own sheet removed). No phone already bought changes.
- **What came in a phone's box** (`device_accessory_items`): only asked on the purchase line; now corrected on the phone's page (`BoxContents.tsx`, the purchase's `AccessoryPicker`, `PUT /devices/{id}/accessories`). A hand-typed item and "given at the sale" are kept.
- **A staff member's own expense request**: withdraw only; now corrected by himself while nobody answered (`PATCH /expenses/claims/{id}`, audited, posts nothing).
- **Lists**: about forty card lists now go through `ListView` (Cards | Table, fields, sort, pages) with the row's live buttons — shop: ID checks waiting, a person's len-den / phones / khata ledger, items, payments, returns, cash book and moves, a day's entries, own expense requests and the claims to answer, day closes, partners, items owed, an item's batches and history, an instalment's schedule, a lab's trips, the day's sales, reminders, fees and fee payments, bulk imports, messages, logins, credential changes; control room: shops, payments waiting, shop and password requests, demo calls, PIN resets, plan endings, a shop's fee payments and dues, business shops, payments and keys. Lists capped in code (8, 14, 5) give every row to the list (25 a page).
Left as it is: tables already drawn as tables (`FitTable` ledgers, the stock ledger, reports); the stock list's own four views (ADR-131/183); report and audit screens (read-only); short lists inside sheets; the login-security approvals. Money spent on a phone is still undone only while the shop holds it (`devices/expenses.OWNED`). Uploaded files and the message log have no delete.
Consequences: a new list is a `ListView` from the start; a new kind of entry ships with its correction and its undo (ADR-177).

## ADR-207 · 2026-12-29 · Accepted · Keyword pages for search and answer engines
Context: no shop had come from the website yet. The public pages were 6, drawn by JavaScript in Urdu by default (an English-keyword page rendered in Urdu), with one question each and nothing for POS, repair, khata, IMEI, wholesale or a buyer's guide; AI crawlers read only the HTML.
Decision: 8 new landing addresses on the ADR-115 machinery (`topics.ts`, texts `landing.topic.<key>.*` in three languages, the build writes each head), 11 in all; each page has three questions (`q/a`, `q2/a2`, `q3/a3`) shown on the page, in its noscript HTML, in `WebPage`+`FAQPage` data and in `llms.txt`; a page has a language (`TOPIC_LANG`, `langOf` — English except `/mobile-shop-software-urdu`), the build writes `<html lang dir>` and `og:locale` for it and the app shows that language to a visitor who has not chosen one (`showLocale`, never saved, a saved choice wins); sitemap, robots (Bingbot, Applebot-Extended), Caddy `@fresh` and `visits.PAGES` list every page. Plan, keywords and the owner's off-page steps: `docs/49-SEO-AEO-GEO-PLAN.md`.
Consequences: one more page is data, not code; `seo.test.ts` checks lengths, the three questions, the lang and every list. Ranking needs the owner's side (Search Console, Bing, listings, reviews) — the code alone does not bring visitors.

## ADR-206 · 2026-12-29 · Accepted · A tablet view between the phone and the computer

**Context.** The owner: on a Mac (and an iPad) the software showed the phone view. The app had two views only: below 1024 px the phone's 448 px column in the middle of the screen with the bottom tabs, from 1024 px the side panel. A Mac browser window a little narrower than 1024 px, an iPad in portrait (768–834 px) or an iPhone turned sideways got a thin phone strip on a big screen.

**Decision.**
- Three views, by the width of the window only (never by the device's name): a phone below 768 px (as before), a tablet from 768 to 1023 px, a computer from 1024 px (as before).
- The tablet view is the phone's way of moving about (the Menu button, the bottom tabs, touch-sized pills) on the whole width: the frame drops its `max-w-md` at `md:`, the page and the top bar get `md:px-8`, the bottom tabs and the money buttons run the full width (the tabs centred in `max-w-2xl`), and the language and theme buttons show in the top bar as on a computer.
- The phone and the computer look exactly as before; screens that lay out two columns from `lg:` keep one column on a tablet.

**Consequences.** `e2e/phone-view.spec.ts` pins it: at 820 and 1000 px the page is the whole width with no sideways slide, at 1280 px the side panel is back. A new frame or bar that is as wide as a phone (`max-w-md`) gets `md:max-w-none`.

## ADR-205 · 2026-12-28 · Accepted · Fee payments for any months, corrected and undone; the shop's page in the control room; the thank-you with its figures

**Context.** The owner: a customer cannot pick 2, 3, 4 or 5 months, only the fixed terms; a customer paid for 6 months and there is no proper modern invoice (logo, every detail, paid and unpaid); an amount and an "until" date were typed wrong and there is no way to correct them; the shop's popup in the control room holds everything in one narrow place; a customer who chose a term must be able to change it, and so must the provider; and when the provider approves, the customer should see what they paid, the actual price, the discount, from–to, the next payment, "upgrade any time", with a greeting.

**Decision.**
- **Any months.** `order.quote` takes 1 to `MAX_MONTHS` (60) months for the shop as well as the provider (the custom term no longer needs `any_months`); every whole year inside the months earns the discount for years. `catalog` says `custom_months: {min, max}`. The package picker has 1 / 6 / 12 and an "Other months" tile with a stepper and quick chips (2, 3, 4, 5, 6, 9).
- **What a payment covers, and its undo.** `fee_payments` gains `period_from`, `period_to`, `undo`, `voided_at`, `voided_by`, `void_reason`, `replaces_id` (migration `6b9d1f3a5c7e`, additive, safe to run twice). `approve` keeps the plan as it was before (`undo` = plan, monthly fee, modules, `fee_deal`, start and end) and the end it set; the period starts the day after the old end while the package was running, else today. An optional `until` sets the end to that day.
- **Correct and undo (provider).** A payment is never erased: undo (`void`, status `void`, with a reason) puts the plan back exactly as it was before that payment — refused when the end date moved since (a later payment) or when the payment predates the snapshot; then "keep the plan" takes back only the money. A correction is undo + a new payment in one transaction (`correct`, its own receipt number, `replaces_id`, "Corrects receipt …" on the page), with the amount, months, order and the "until" date. An edit changes only the words (method, reference, date paid, note) on any payment; amount, months and order only while it waits. Every step is audited.
- **The shop changes or withdraws its own payment** while it waits (`PUT` / `DELETE /fees/{id}`, re-quoted by the server); once decided it is the provider's.
- **The invoice.** `plan/receipt.py` is one server page for every status: "Renewal receipt" when paid, "Fee invoice" otherwise, with a PAID / UNPAID / CANCELLED stamp, the provider's logo and contact lines (`billing.brand`, ADR-199), the order's lines, list price, discount (and the part for paying for years), total, valid from–to, next payment and the upgrade line; English unless another of the three languages is asked; the 80 mm slip ends with `THERMAL_INK`.
- **The thank-you.** `fees.summary` gives the figures (actual = what the order would cost at list price, saved, total, to dues, from, to, next) and the `renewed` reminder carries them; the popup shows them with CSS confetti (none under reduced motion), a print button and "Upgrade".
- **The shop's page in the control room.** The shop's sheet became `/control/shops/:id` with five tabs (Summary, Fees & payments, Package & modules, Logins & demo, Branches & data); `?shop=` and password requests open it. The fees tab has one "record a payment" form (with the order: package, extra modules, months, the server's quote) and the history with Approve / Edit / Correct / Undo.

**Consequences.** Old payments have no period or snapshot: they can be edited and their money taken back, never their plan undone. Nothing changes for a shop until the provider acts. `tests/test_fee_crud.py` and `e2e/fee-crud.spec.ts` pin it.

## ADR-204 · 2026-12-28 · Accepted · A demo account with its call, the price list, and the renewal invoice on WhatsApp before a package ends

**Context.** The owner: shopkeepers ring and ask for a demo account and a call at a given day and time; some ask for a price list, which should be complete and shaped for the person; and a shop with a week left should get a WhatsApp by itself.

**Decision.**
- **Demo account.** The new-shop form has a "Demo account" tick: the day and time of the call, for how many days the demo runs (sets `plan_expires_at`), and a note for the provider. The call is `organisations.demo_call_at` / `demo_note` (migration `5a8c0e2f4b6d`, safe to run twice; NULL = no call) — a note, never a lock or a plan; set, changed and taken away from the shop's sheet (`PUT /admin/shops/{id}/demo-call`, audited `demo_call`). The WhatsApp words are the server's (`admin/demo.py`, `POST …/demo-message`, three languages, the call in Pakistan's time): the password is in them only when the provider has just typed it — sent once in the request's body, put into the words, never stored or logged; later the words say what the login card says. The note never goes to the shopkeeper. The control room lists the calls to make (`GET /admin/demo-calls`, from yesterday on), each with a call button.
- **Price list.** `admin/pricelist.py`: an A4 page, an 80 mm slip (ends with `THERMAL_INK`) and the WhatsApp words, made with `ProviderDoc`. Every figure is the provider's website prices (`pricing.get`) worked the way a payment works them (`order.sale_pct`, `order.durations`): a running sale off the list price, a year = 12 months less the discount for years. It may be shaped for one shopkeeper — which packages and parts, for whom, a note, an offered monthly price per package (printed beside the list price, crossed out). An offered price is only words on that paper: never stored, never charged; a shop's own price stays `fee_deal` (ADR-098). What every package holds is `CORE` plus the smallest package's modules; what a package adds is `PLAN_DEFAULTS` beyond that.
- **The renewal invoice on WhatsApp before an ending.** `plan/ending_wa.py`, run by `jobs.tick`: `billing.schedule.auto_wa_days` (7) before a paid package ends and `auto_wa_trial_days` (2) before a trial / demo ends (0 = off), once per ending (`job_runs`, job `plan_end_wa`, day = the end date), from 10 in the morning Pakistan time. The text is `renewal_invoice.message` — no second message, so the amount is `order.quote`'s. It waits in the provider's own outbox (`fees.provider_home`, like the shop-request messages): with the WhatsApp Cloud API it goes by itself (template key `plan_ending`), without it the control-room card holds it for one tap (`POST /admin/plan-ending/{id}/sent`). Never on a one-PC install, for a customer in the bin or frozen, the provider's own shop, or a shop with a payment waiting to be checked.
- A Cloud API template parameter cannot hold a line break, so a templated message is sent as one line (`provider.send_whatsapp`).

**Consequences.** Nothing changes for an existing shop until its package is within the days. With WhatsApp not set on the server nothing leaves by itself. `tests/test_demo_pricelist.py` and `e2e/demo-pricelist.spec.ts` pin it.

## ADR-203 · 2026-12-23 · Accepted · Every list sorts, as cards too, and keeps its order

**Context.** The owner: a sort in every module. Tables (ADR-183) already sorted by a heading, but cards — what every list shows first — kept the server's order.

**Decision.**
- The sort lives in `ListView`, once: one order per list, the same for its cards and its table, kept on the device (`lists.sort.<id>`, `loadSort` / `saveSort`); "Usual order" is the server's own. A new pick of an amount, a count or a date starts with the biggest / newest first, words A→Z; the arrow turns it round.
- A list's cards are given as a function of the rows (`{(list) => …}`): `ListView` hands them in the chosen order and shows the order box beside the Cards | Table switch (on a `bare` list, the box alone). Cards given as plain children are drawn as before, without the box.
- The sort only reorders what the server sent — nothing is fetched, added up or hidden; a sort on a column a login is not given (`auto`) is left aside.

**Consequences.** Every list made with `ListView` sorts on both looks. A list whose cards are not one per row (grouped by day, …) keeps its order and is named in the session log. The stock list keeps its own sorter (ADR-054). `listView.test.ts` pins the remembered order.

## ADR-202 · 2026-12-23 · Accepted · A person's own type; every job with a person starts on their page, named for them

**Context.** Shopkeepers: when a new person is added they want to give a type of their own besides the five (customer, dealer, other shop, repair lab, staff). And on a person's page, at the top of the actions, buttons that start the work with that person and say so: "Add stock from Ali", "Len-den with Ali", "Add old stock of Ali".

**Decision.**
- An own type is text on the person: `parties.tags` (JSON list, NULL = none, as before), at most 10 of 40 letters, trimmed, no repeat whatever the capitals (`schemas.clean_tags`). It is only a label. The books, the permissions (ADR-146 dealer totals) and every rule keep following `kinds`, so one of the five is still asked; the form says so when only an own type is ticked.
- The shop's list of own types is derived from its people (`GET /parties/tags`, with how many active people carry each) — no table. The form offers them as chips plus "+ Own type"; the people list shows them as a second row of filters (`?tag=`, matched in Python because the JSON text escapes Urdu).
- The person's page opens its actions block with `PartyStarts`: Add stock from / Sell to / Exchange with (exchange module, a shop with devices) / Repair for (repairs module) / Len-den with / Old balance of (both only when the khata is open to this login) / Add old stock from (VIEW_COST, a shop with devices). Each only opens the live form on that person (`/purchase/new?party=`, `/sale/new?party=`, `/exchange/new?party=`, `/repairs/new?party=`, the len-den tab, `/stock/opening?party=`); none posts or works out anything. The two old buttons "Money without a bill" / "Old balance" are these named ones now.
- Old stock from a person: `OpeningStockIn.party_id` is set on the unit's `purchased` event only. The books stay Dr stock / Cr owner's capital (ADR-168); nothing reaches the person's khata or balance; the unit shows "Bought from" that person and the stock list's filter by that person finds it. Stock → by dealer (`stockhub.parties`) counts it too (owner 2026-12-23): in the person's in-shop / sold and stock cost, never in "billed", once only (a unit also on a purchase bill counts by the bill; an entry taken back is not shown), with `old_units` and a line on the card that opens the stock list on that person (`/stock?supplier=`) — the person's Phones tab is built from bills and does not hold it. Money still owed for such phones is the person's Old balance (ADR-110), entered once — the form says this.

**Consequences.** Existing people and old stock are unchanged (NULL tags, no party on old events). An own type is not translated: it prints as the shop typed it. `tests/test_party_own_types.py` pins the tags, the filter, the shop scoping and that old stock from a person moves no balance.

## ADR-201 · 2026-12-21 · Accepted · A fine per day; the invoice's earlier periods, the coming one and the warning

**Context.** The owner: some shops did not pay the last month and their next one is about to start. The invoice must warn, and hold the pending fee and the current one; the provider decides a fine per day; an invoice can be made for one period alone, with its month and year by the package; and the shop must be warned about the late fee.

**Decision.**
- The fine per day is `billing.schedule.late_fee_per_day` (0 by default, so nothing changes until the provider types an amount). It is no second charge: `latefee.ensure` raises the one `LATE-…` row of that ending to `late_fee + per day × late days`, never lowers it, and writes `late_fee_day` to the audit log. It stops while a payment waits to be checked, once the package is renewed (the ending moves) and after `latefee.MAX_DAYS` (30). This is the one place a `fee_dues` row changes after it is made.
- The renewal invoice takes `part`: `all` (default, as before plus the detail), `pending` (only fee of earlier periods still unpaid and the late fee; refused with `no_pending` when there is none) or `current` (only the coming period; an earlier fee is named in a warning, not added). Months: 1, 3, 6 or 12 on the screen (the route takes 1–60 as before).
- Each earlier period still unpaid is a line of its own with its `FEE-…` number and its dates; the coming period shows its dates (from the package's end, or from today when it has ended, as a renewal counts). The figures stay `fees.dues` and `order.quote`.
- Warnings (`renewal_invoice.warnings`, on the page above the lines and in the WhatsApp words): an earlier fee is unpaid; the software is paused; the late fee grows by the day; the last day to pay without the late fee.
- The popup and the pause notice add "and … more for every day" under the late fee.

**Consequences.** An earlier period appears as pending only when it is in the books as fee unpaid — a package the provider extended with "Extend, pay later". A month given by simply moving the end date left no record, so no paper can name it; the invoice stores nothing and invents nothing. With a fine per day the late fee of a shop that never comes back ends at fixed + 30 days.

## ADR-200 · 2026-12-21 · Accepted · A late fee after the grace days; the pause notice holds how to pay

**Context.** The owner: a shop that does not pay when its month (or whatever its period is) ends must be paused; on login it gets a notice with the payment details; one week of grace, after that Rs. 500 extra; the notice explains that this is cloud software whose servers are paid for, and has call, WhatsApp and everything needed to renew. The renewal invoice must carry his accounts and the link of the software-fee page. Found already there (ADR-035): the stages, seven grace days, the soft-lock that lets a shop only view, pay and back up, the popup with bank and wallet lines, and the invoice's "Pay into" block (it prints nothing while the billing settings still hold placeholders, which they do on the live server).

**Decision.**
- The pause stays the existing soft-lock: no second lock. A paused shop still views, exports, backs up and pays.
- The late fee is one `fee_dues` row (`LATE-0001`, no months, `period_to` = the day the package ended), made by `plan/latefee.py` once the grace days are over — on the shop's next reminder request and by the scheduler's tick. Because it is a fee due, the fees page, the fee invoice, the renewal invoice and `fees.approve` need no second rule: the next payment clears it first. No migration.
- The amount is the provider's: `billing.schedule.late_fee`, 500 by default, 0 switches it off (Fees → Billing settings).
- Never charged: a trial, a one-PC install, a shop with a payment waiting to be checked, a customer in the bin or frozen, and a package that ended before 2026-12-21 (`latefee.FROM`) — those shops were never told of the rule.
- The shop is told first: from the first reminder stage the popup says the day the software pauses and the late fee starts; after it is charged it says so. The popup and the lock notice share one block (`PayDetails`): accounts with copy buttons, QR, Call and WhatsApp, and the cloud explanation (`WhyOnTime`).
- The renewal invoice and its WhatsApp words: the address of the fees page (`site_of` + `/more/fees`), the late fee on its own line (apart from fee unpaid from a package given on credit), the last day to pay without it, and the cloud line.

**Consequences.** A shop that pays only its ordinary fee after being late still owes the late fee as fee unpaid; the provider decides on approval how the money is split, as before. The grace per shop (`organisations.grace_days`) moves the day the late fee starts with it. Auto-renewal (a card or wallet charged by itself) is not built; it needs a payment gateway and is a separate decision.

## ADR-199 · 2026-12-20 · Accepted · The provider's own profile in the control room

**Context.** The email on the renewal invoice and the login card was typed wrong (`oopsolutons786`), and it could only be changed in code. The owner wants a profile page where he keeps his own and his company's details.

**Decision.**
- `admin/profile.py`, setting `provider_profile` in `platform_settings`: the company (name, tagline, email, phone, WhatsApp, address, up to six websites), the person (name, title, number, email) and the services (up to eight lines for each of the three languages). `GET` / `PUT /admin/profile`, super admin only, the change of the main lines audited.
- **The logo** is one picture (PNG, JPG, WEBP, under 600 KB; no SVG) at `<UPLOAD_DIR>/_provider/brand/logo.*`, sent with `POST /admin/profile/logo`, removed with `DELETE`. Papers inline it; without one the drawn mark stays.
- **Papers read only `billing.brand`**, which is now the profile with the built-in line wherever one was left empty: a paper never comes out without a name, an email, a number and the websites. `contact_lines` is the one list of contact lines for the invoice, the card and their WhatsApp words. Services typed for a language replace the built-in list for that language only.
- The built-in email is `oopsolutions786@gmail.com`. `billing.BRAND` and the `plan/brand/` logo folder of ADR-197 are gone.
- `ProfilePage.tsx` at `/control/profile`, a third tab of the control room.

**Not done.** The profile is not shown to shops anywhere else (the landing page, the app's footer and the reminder popup keep their own lines). The provider's login name, number and password are changed where they always were.

**Verified.** `tests/test_provider_profile.py` (4), `e2e/provider-profile.spec.ts`.

## ADR-198 · 2026-12-20 · Accepted · The login card the provider sends a shopkeeper

**Context.** A shopkeeper changes his phone or laptop, forgets how to get in and asks the provider for his login details. The owner wants to send them at any time, as a visiting-card kind of page that also names OOP Solutions' other services (websites, AI chatbot, AI voice agent, automation).

**Decision.**
- `admin/logincard.py`: one server page, A4 in colour (a front with the shop, owner, login number, web address and the Android app's link; a back with the services and the contact lines) and an 80 mm slip that ends with `THERMAL_INK`; the same as WhatsApp words (`…/login-card/message`). Three languages, the shop's own by default. Super admin only. Nothing is stored.
- **Never a password or a PIN.** They exist only as hashes; the card says so and says what to do when it is forgotten (the provider sets a new one with the existing form, which already offers its own WhatsApp message). `tests/test_login_card.py` checks that neither the password nor a hash is on the page or in the words.
- The address printed is the one the provider's screen is on (`site`, accepted only as a plain origin), else the server's `PUBLIC_URL`, else the brand's.
- `ProviderDoc.tsx` is the one block for a paper the provider sends a shop (language, A4, 80 mm, Share PDF, WhatsApp); the renewal invoice and the login card both use it.

**Not done.** The services are fixed lines in three languages in `logincard.py`, not editable in the control room. Staff logins are not on the card (the owner sees his staff's numbers himself).

## ADR-197 · 2026-12-20 · Accepted · The renewal invoice the provider sends, and the offline app's link in the control room

**Context.** The owner wants, for a shop with a week left, an invoice he can send on WhatsApp: modern, A4 and 80 mm, OOP Solutions' logo on top, and every detail (shop, address, owner, number, package, days left, price, the provider's email, number and three addresses). The reminder until now was one English line written by the app. He also wants the offline Android app (ADR-196) on the control room's links card.

**Decision.**
- **Derived, nothing stored.** `plan/renewal_invoice.py` reads the shop, its first owner, the package and `plans.days_left`, and asks `order.quote` for the fee, so an agreed fee, a special price, a running sale and the discount for years are the fees page's own. Fee still unpaid (`fees.dues_left`) is a line of its own and is in the total. A shop on a trial has chosen no package: it gets every package's monthly price and no total. No table, no number sequence: the number is `RN-<end date>-<shop>`. A package with no end date has no invoice (`no_renewal`).
- **One page, two sizes, three languages.** `GET /admin/shops/{id}/renewal-invoice?format=a4|thermal&lang=&months=` (super admin). Without `lang` it follows the shop's language. The 80 mm slip uses rules and boxes and ends with `THERMAL_INK` (ADR-135).
- **The provider's name and contact lines** are `billing.BRAND` (a `brand` value in the stored billing setting replaces a line). The logo is the file `plan/brand/logo.svg` or `logo.png` when one is there, else a drawn mark with the name.
- **WhatsApp.** `…/renewal-invoice/message` gives the words in the asked language and the owner's number. `RenewalInvoice.tsx` (the shop's sheet in the control room and in Business) opens the page, shares its PDF through the device's share sheet and opens WhatsApp with the words. Placeholder bank lines are never sent (`billing.for_shopkeeper`).
- **The offline app's link.** A release now calls `android-offline.yml` and the site serves the file at `/offline.apk`; a failure never stops the deploy (ADR-154's rule). The links card has a fourth row, marked as a trial, with its own buttons. "All three" stays three.

**Not done.** WhatsApp cannot carry a file from a link, so the PDF goes through the share sheet. The logo is a drawn mark until the owner's file is added. Nothing is sent by itself. The shop does not see this invoice on its own side (it has the fees page and the fee invoice of ADR-053).

**Verified.** `tests/test_renewal_invoice.py` (6), `e2e/renewal-invoice.spec.ts`.

## ADR-196 · 2026-12-20 · Trial · A second Android app that runs without the internet: the server inside the APK

**Context.** Shopkeepers asked whether the Android app works offline. It opens, shows what it loaded and queues four kinds of entry (`lib/offline.ts`); everything else needs the server. The owner wants both: the online app as it is, and a version that runs on the phone alone, the way the one-PC Windows program does.

**Decision.**
- **A second app, not a mode.** "Mobile Shop Offline" (`pk.mobileshop.offline`) installs beside the ordinary app and shares nothing with it. The ordinary app, the website and a release are untouched: the offline parts of the Gradle build are read only when `MOBILESHOP_OFFLINE=1`, and only `android-offline.yml` sets it.
- **The same server, as on Windows.** No second accounting engine: Chaquopy puts Python 3.12 in the APK and `backend/app/android.py` starts the ordinary backend with SQLite in the app's private storage (`LOCAL_MODE`, so the trial and the key are ADR-155's). It listens on `127.0.0.1` only. The app's pages stay in the APK and call it as their API (`VITE_API_URL=http://127.0.0.1:18787`); for that app Capacitor serves its pages over http and cleartext is allowed for `127.0.0.1` / `localhost` only.
- **Start.** `OfflineApp` starts the server once per process (`LocalServer`); the web app waits on `OfflineStart` until `/health` answers. A failed start leaves its reason in `start-error.txt` (written by Python, or by Java when Python itself did not start) and the wait screen shows it.
- **A new install does not run every migration on the phone.** The build makes an empty, fully migrated database (`python -m app.android seed`); a first start copies it and then runs the migrations, which is only a look. An updated app migrates the shop's own database the ordinary way.
- **Staying alive.** `KeepAlive`, a foreground service with a quiet notice, keeps Android from freezing the process while the app is behind another one (a print page opens in Chrome, ADR-153, and must still be answered).
- **Packages.** `backend/requirements-android.txt`: the versions the tests run on, except where an Android build exists only for another (bcrypt 3.2.2, cryptography 42.0.8, pillow 11.0.0 from Chaquopy's index; webauthn 2.2.0). pydantic-core has no Android build on PyPI or Chaquopy's index: one wheel per ABI is fetched from Flet's index, checked by sha256 and repacked (`offline/fetch_wheels.py`). `anthropic` is left out (the assistant needs the internet and is imported only when called).
- **Proof before a phone.** The workflow's `try` job builds the app for an emulator, opens it and asks the server over adb: health, a new shop, a login, and the login again after the app was closed.

**What it is not.** One phone is one shop: no second phone, no PC, no sync with the website. Only 64-bit phones with Android 7 or later (Python 3.12 has no 32-bit Android build). WhatsApp reminders sent by the server, FBR and the assistant need the internet and do not run.

**Not built yet (after the trial).** A backup file made and restored from inside the app; the way a new version reaches the phone (`UpdateNotice` asks the site, which this app does not have); the notice's text in the shop's language; a place for the APK on the links card (ADR-154).

**Not known.** Nothing here ran on a phone or an emulator on this machine (no Android tools here). Whether Chaquopy loads the repacked pydantic-core, how long a start takes on a cheap phone, whether printing through Chrome works with the server on the phone, and the APK's size are what the workflow's first run and the owner's phone will show.

**Consequences.** `tests/test_android_entry.py` (the build's empty database, a start from it, the app's page may call the server and another site may not, a failed start leaves its reason). The same server tests pass on the Android versions of the packages (see the session log).

## ADR-195 · 2026-12-19 · Accepted · An item's sub-category, a guide for what to pay, warranties about to end

**Context.** Three smaller gaps from the owner's feature list. Items had a kind but no group of the shop's own under it. A used phone coming in was priced from memory. A warranty's end was shown on a bill and a phone, but nothing said which ones end soon.

**Decision.**
- `accessories.subcategory` (free text, 40 letters, NULL = none). The form offers the sub-categories the shop already used under that kind (`/accessories/options.subcategories`); the list filters by it on the server. No table of sub-categories: the list is what the items hold.
- `GET /devices/valuation` (`devices/valuation.py`): from the shop's own units of the same model (ADR-125) in the last year, what was paid (count, lowest, highest, average, last) and what they sold for. Only with `VIEW_COST`. `BuyGuide.tsx` shows it under the cost box of the device form, so it serves a purchase and an exchange alike; it fills the cost only on a tap and only while the box is empty.
- `GET /reports/warranty-ending` (`reports/warranty.py`): sold lines whose warranty ends within the asked days, and the shop's stock whose supplier warranty ends within 30 days. The overview's alerts gain `warranty_ending` (7 days). `/warranty-ending` lists them; a row opens the bill or the phone.

**Not built.** No market price from outside (the guide is the shop's own history). No message sent by itself when a warranty ends.

**Consequences.** Items' "quality" needed nothing: it is the existing `grade`. Low stock needed nothing: it is on the overview and in the daily WhatsApp report. A week's figures needed nothing: the period pickers have "Week".

## ADR-194 · 2026-12-19 · Accepted · The month's salary and commission sheet

**Context.** Salary and advances were expenses marked with the staff member (ADR-179) and attendance existed, but nothing said what a person earns in a month, and there was no commission.

**Decision.** `staff_terms` holds, per staff reference, a monthly salary, a commission percent and whether it is on sales or on profit. `GET /staff-pay?month=` derives for each person: the salary, the bills they made in the month (bill totals less returns, deleted bills left out), the commission, what was given (salary + advance expenses of the month), what is left, and the attendance counts. Nothing is stored but the terms and nothing posts. "Pay" opens the live expense form on that person (`/expenses?pay=<ref>&amount=`). Reading needs `EXPENSES` (owner / manager), the terms `MANAGE_STAFF`; profit is left out for a login without it. A shop clear keeps `staff_terms` (`KEPT`).

**Not built.** No payslip page, no deductions for absence, no commission by item or by target. A past month is worked out with today's terms.

**Consequences.** A new way to pay staff stays an expense; a new figure on the sheet is derived in `staffpay/service.py`.

## ADR-193 · 2026-12-19 · Accepted · A customer's udhaar limit

**Context.** A shop gave udhaar without any ceiling per customer.

**Decision.** `parties.credit_limit` (NULL = no limit, as before). On the sale screen's routes (`POST /sales`, the correction of a sale) a bill that would take the person's khata above the limit is refused with `credit_limit`, unless the request says `over_limit_ok` and the login may delete bills (owner / manager). The sale screen works the same sum from the person's balance and says it before the tap, with the tick for the owner / manager. An exchange, an amanat turned into a sale and an import are not checked: they have no such warning yet, and the server's refusal must never be the first word.

**Consequences.** A new screen that sells on udhaar shows the limit first and only then passes `limit_check=True`.

## ADR-192 · 2026-12-19 · Accepted · Orders to suppliers

**Context.** The owner's feature list has purchase orders; the software began at the purchase bill.

**Decision.** `purchase_orders` (module `porders`): a supplier, a date, an optional "needed by" date, lines of name / pieces / rate, notes and a status (open, received, cancelled). An order is a note: it posts nothing and makes no stock. While open it is edited in place (no money moved, ADR-177). Receiving closes it and may name the supplier's purchase bill the goods came on; the bill itself is written on the live purchase form. Cancel asks a reason; a closed order can be opened again. The list, its counts and the worth still to come are the server's. Owner / manager only (`VIEW_COST`). It goes to the supplier through the WhatsApp button (kind `order`, ADR-180). The overview's alerts gain `orders_late`.

**Not built.** An order does not fill the purchase form's lines, and pieces received in parts are not tracked.

**Consequences.** A shop clear removes orders with the other entries.

## ADR-191 · 2026-12-18 · Accepted · Cash & bank: every entry corrected and deleted where it is seen

**Context.** A shopkeeper types an entry wrong and wants to put it right from the screen he is on. An audit of Cash & bank:

| Entry | Make | See | Correct | Delete / undo |
|---|---|---|---|---|
| Account | yes | yes | yes | yes |
| Opening money | yes | history | saved again | saved as 0 |
| Day close | yes | yes | count again | open again |
| Notebook day | yes | yes | yes | yes |
| Move between accounts | yes | yes | **missing** | in the list of moves only |
| Owner's own money | yes | yes | **missing** | in the book only |
| Payment / len-den line | elsewhere | yes | **not from here** | in the book only |
| Expense line | yes | yes | **not from here** | in the book only |
| Sale / purchase line | elsewhere | yes | opens the bill | in the book only (owner) |
| A day's entries | — | yes | **missing** | **missing** |

**Decision.**
- One component, `EntryActions` (`features/cash/EntryFix.tsx`), on every line of the account's book, of a day's page and of the list of moves. It only hands over: a payment or len-den to `PaymentEditSheet` and its delete, an expense to its own form (`/expenses?edit=<id>`) and its delete, a bill to its page and the owner's delete with what hangs on it.
- Two corrections did not exist and are new on the server, both as undo + re-entry in one transaction (ADR-177): `PUT /ledger/transfers/{id}` and `PUT /cash-days/owner-money/{id}`. The old entry is reversed with the reason and stays in the book; the right one is posted on the old entry's own day unless another is given. `GET` of each gives the form its values.
- Who: owner and manager for payments, expenses and moves (the server's `VOID` decides); the owner alone for his own money and for a bill's delete, as before.
- Left as they are: money moved to the old balance (`/cash-days/old-dues`) is taken back on the person's page — undo the old balance there and enter the payment again; opening money is corrected by saving it again. A repair, a return or an exchange line opens its own page, where its correction lives.

**Consequences.** No migration, no new kind of posting. `tests/test_cash_crud.py` and `e2e/cash-crud.spec.ts` pin it.

## ADR-190 · 2026-12-18 · Accepted · A payment's receipt at any time, on both papers, in the shop's bill design

**Context.** Shopkeepers give and take money with people (payments, len-den, udhaar) and often hand over the paper later. The receipt existed (`GET /payments/{id}/receipt`, 80 mm and a plain page), but most rows opened only the 80 mm one, and it ignored the design the shop chose for its bills.

**Decision.**
- No new document and no new route: the same receipt, for any payment or len-den entry, at any time after it was made.
- It follows the shop's bill design (`print_prefs.design_a4` / `design_80`, ADR-150). `payment_receipt_html` hands the payment's facts to `sales/designs.py` as the pieces a design lays out (`_receipt_pieces`): the kind of entry as the heading, the person, the bills it paid with what is left on each, the amount, how it was paid, the khata's balance after, the note, VOID when deleted. `?design=` asks for one by name.
- "classic" stays the page it always was, byte for byte, and is the default — a shop that chose nothing sees no change.
- A design prints nothing of a sale on a receipt: the designs take their words from `P["W"]` when the document names its own, the bill's terms are left out, the bank line only on money received, and the inspection page drops its checklist and declaration (`P["plain"]`).
- The app: one component, `PayReceipt`. A row keeps its one small button, which asks "80 mm slip / A4 page" (with WhatsApp); a "done" screen shows both buttons. It stands after a payment, on the khata's ledger and payments tabs, on each len-den entry and on a phone's money lines.

**Consequences.** No migration, no posting, no figure of the app's own. A shop that had already chosen a bill design now gets its payment receipts in that design too. `tests/test_payment_receipt_designs.py` and `e2e/pay-receipt.spec.ts` pin it.

## ADR-189 · 2026-12-18 · Accepted · A faulty phone does what a good phone does

**Context.** A faulty phone could be sold and sent to repair (ADR-066), but amanat answered "not in stock". Shopkeepers lend, hold, exchange and move faulty phones like any other.

**Decision.**
- A faulty phone is on the shelf like a good one: it goes out on amanat, to a customer to look at, to a branch, on an exchange; it can be held for a customer and offered on WhatsApp. The three new moves are lines of `state.TRANSITIONS`.
- **It comes back as what it was.** When a phone returns to the shop (amanat returned or its entry deleted, back from a customer, a sale returned or deleted, back from a branch) and it still has its faults and was faulty when it last stood on the shelf, it is Faulty again (`state.back_as`, asked only in `devices.service.apply_event`). A phone that left as good stock comes back as good stock.
- A faulty phone that reaches a branch is faulty there, with the same faults.
- The app: every picker that offered only good stock for these jobs now asks `with_faulty`; the phone's row already says "Faulty: …". The WhatsApp offer of a faulty phone names its faults.

**Consequences.** No migration, no new status, no new posting. Before this, a faulty phone whose sale was deleted came back as good stock while still listing its faults; it now comes back Faulty. A damaged return still goes to Faulty by its own rule (ADR-101). `tests/test_faulty_like_any.py` and `e2e/faulty-like-any.spec.ts` pin it.

## ADR-188 · 2026-12-17 · Accepted · Cash & bank, day by day, in the shopkeeper's own words

**Context.** A new shop typed its customers' old udhaar as "Money paid" from the cash. The cash showed −2,653,500; the 86,000 of opening money and the 41,000 received could not be seen in it. The shopkeeper keeps a notebook — each day what was there, what came, what went, what was left, per bank and wallet — and wants the same here, old days included.

**Decision.**
- `/more/cash` has three tabs. **Today**: opening + came in − went out = now, each figure on its own, for today, this month or since the start; each account's own sum; the reasons. **Day by day**: every day as a card or a table row, with chart, filters and file. **Accounts & entries**: the earlier page (ADR-142), with the opening money as a line of the book.
- One server module, `cashdays`, derives every figure from the ledger. A deleted entry is neither in nor out. A move between own accounts shows per account, not in the whole.
- **Closing a day** takes a count for every account at once, in one transaction. It is still a note (ADR-177): it posts nothing, can be counted again and opened again. A day whose entries changed after the count says so.
- **Opening money** is written for all accounts in one form, with its history (who, when, from, to) read from the audit log.
- **Notebook days** (`cash_notebook`) are a record of days before the software. They post nothing, are not in the sums, are shown apart, and are refused for a day the books already know.
- **Old udhaar written as paid** is moved by undoing the payment and posting the same amount as an old balance on the same khata, dated as the payment, all in one transaction, after a preview that is the same run rolled back. The person's balance does not change; the cash comes back.
- **The owner's own money put in** is Dr cash, Cr owner's capital (`owner_money`), undone by reversal. It is the one entry by hand into cash beside the opening balance; everything else still comes with its bill or person (docs/38 §4).
- Reading needs the cost permission; closing and the notebook the expenses permission; reopen, delete and moving old udhaar the void permission; opening money and own money only the owner.
- The "Money paid" form now says that old udhaar belongs in "Old balance".

**Consequences.** The day report's "came in" and "went out" are now the sums of their reasons, net of deleted entries. Closing on the expenses page stays as it was (the counter's cash only) and links here.

## ADR-187 · 2026-12-17 · Accepted · One colour per action, one icon style, colours the user may change

**Context.** Shopkeepers want the buttons coloured by what they do, and the words, reports, stock and warranty by what they mean; the colours to be changeable; and the icons, some filled and some outlined, in one standard.

**Decision.**
- `frontend/src/lib/actions.ts` is the one place where a colour is tied to an action. Received and sell are green, paid out and expense red, still to get and add blue, edit violet, delete red, print / download / share / stickers teal, return orange, WhatsApp green. The page's main button (save, next) keeps the accent.
- Amounts follow the same words: green came in or profit, red goes out or is owed or a loss, blue is still to get. A plain total, price, count or IMEI keeps the ink, so a coloured figure always says something. "To get" was amber; it is blue now, and amber only means take care.
- A state is the same in every shop: green available / paid / warranty running, amber partly paid / in repair / warranty ending within 7 days, red faulty / unpaid / overdue / warranty over.
- A button takes its colour from its icon (`ICON_ACT`): `BiButton` by itself, plain white buttons through one CSS block. A screen picks no colour of its own.
- Icons are Lucide outlines, one line width, never filled; a well is a soft tint with the icon in its colour. One icon per action; stickers are `Barcode`, the price tag is Sell.
- Appearance → "Colours of the buttons": eight actions, ten colours each, all readable in light and dark (contrast 4.5 tested), with a reset. Kept on the device like the rest of the look, so each login's phone may differ and nothing is stored on the server.
- Printed reports use the same meanings (`exports/tones.py`), by the column's heading and the status word. The colours are dark enough for a black and white printer, and the words still say it. 80 mm slips stay black (ADR-135).

**Consequences.** Colour is never the only sign: the arrow, the icon and the words stay. Customised colours do not reach printed reports. A report column with a new heading is coloured only if `tones.column` knows its words.

## ADR-186 · 2026-12-17 · Accepted · A person's report for some phones only, every fact of a phone, their own tally sheet

**Context.** Shopkeepers want a dealer's or customer's ledger report for the phones in the shop only (or sold only, or returned only), with the phone's details as the stock tally sheet has them (PTA, RAM, GB, colour), and that tally sheet for one person.

**Decision.**
- `khata-report?state=in_shop,sold,returned,sold_to,other`: the phone tables hold only those phones, and the page says which. The balance, the money by channel and the entries are the whole account's; a running balance cannot be cut by phone, so the app unticks those two sections when a state is picked and a tick brings them back.
- `units/phonecols.py` is the one list of a phone's facts for a person's papers: several facts to a cell, each left out by its own eye (`units.<fact>` in `hide`); a fact no phone on the page has takes no room. New money facts: what was paid for that phone, what is left, the asking price (in-shop phones only). The table ends with the server's totals.
- `GET /exports/parties/{id}/stock-tally` (page, Excel, CSV, WhatsApp message): the tally sheet of one person's phones, opened by the button beside the full ledger report. Cost is the price on their bill, as in the khata, so the two agree. Same gates as the khata report; cost only with VIEW_COST.
- With a state picked, the report window's Excel button gives those phones instead of the statement.
- Printed times use the shop's clock (`core.clock.now`): reports said five hours less, the server's clock being UTC.

**Consequences.** The shop's own tally sheet is as it was, apart from the time and its brand bars now printing dark. The dates of the report still narrow only the entries, not the phones.

## ADR-185 · 2026-12-17 · Accepted · Tables that never slide sideways, the money buttons at the foot

**Context.** Shopkeepers: the table layout (ADR-183) had to be slid sideways, on the computer as on the phone, with columns cut under the buttons; and the two money buttons of Udhaar lay over the rows.

**Decision.**
- `ListView`'s `Table` measures its columns and keeps beside the name those that fit, by importance (`Col.main`, else money, then counts and the state, then the rest: `fitCols`). Every other column stands under the same row in an even grid with its name over the value. Nothing is hidden and nothing slides. The row's buttons keep a column of their own while there is room, else they go to the foot of the row.
- What stands under the rows is sorted from "Order by" above the table; headings still sort. A column that is empty on the whole page is left out of the part under the rows.
- The stock table is the same component (`StockTable` only says its columns), so it pages like the others; its total is of all rows found.
- The ledgers drawn by hand go into `FitTable`: a table while it fits, each row an even grid when it does not.
- `MoneyDock`: the two money buttons of Udhaar, a person's page and len-den stand in a bar of their own right above the phone's tabs; the page leaves room for it. On a computer Udhaar's bar is at the foot; the person's page keeps its big buttons.
- Tab rows and the stock's count cards wrap on every width.

**Consequences.** A wide list shows taller rows on a phone; "Fields" makes them shorter. No server change.

## ADR-184 · 2026-12-17 · Accepted · The phone view: the side panel's pages, one size for everything

**Context.** Shopkeepers who open the software in a phone's browser said that options of the desktop's side panel are not seen there, and asked for a phone view that is easy, attractive, aligned and of standard sizes. Measured on 50 screens at 360 px: the top bar took 148 px in three uneven lines, rows of pills broke into 2-5 ragged lines of four different heights, some tab rows hid their last tabs past the edge, and the Return screen slid sideways.

**Decision.**
- One list of pages, `app/menu.ts` (`useShopMenu`): the side panel and the phone's menu both read it, so a page can never be on one of them only. Roles, modules and the owner's switches decide as before.
- A **Menu** button at the start of the phone's top bar opens `PhoneMenu`: every page of the side panel as even tiles, then All options, Appearance, the language and dark / light. The home screen shows the same work pages as tiles under "Daily work", with Reports and All options.
- The top bar is one line of 48 px buttons (Menu, the shop's name, Hide, Messages, Profile) with the clock on a thin line under it. The language button moved into the menu and the Profile menu on phones; a computer keeps it in the bar.
- Sizes live in `index.css` under one media rule (below `lg`): `.pills` makes a row of pills an even grid, 44 px high, with its "?" at the end of the first line; `.pill-tabs` puts the icon over the words; `.phone-head` is a 48 px top button; `.head-actions` gives a page's own buttons one full even row when they do not fit beside the title; `.seg` gives more than four choices two lines.
- Nothing slides sideways to show a choice: tab rows wrap into the grid.

**Not changed.** The computer's look, any figure, any rule of who sees what, and the bottom bar.

## ADR-183 · 2026-12-16 · Accepted · Every list as cards or as a table

**Context.** Shopkeepers sent a picture of another program's product list (a table with fields, a search, rows per page and View / Edit / Purchase / Barcode / Delete on every line) and asked for that layout as an option everywhere: stock, udhaar and people, and the other modules. Only the phones' stock had a table (with its fields, sorting and totals); all other lists were cards.

**Decision.**
- One component, `components/ListView.tsx`: a list gives its columns, its row's buttons and its old cards as `children`. It brings the "Cards | Table" switch, "Fields", sorting by a heading, 25 / 50 / 100 / all rows a page, and an actions column at the end of the row (kept in view on a computer).
- One choice for all lists (`lib/listView.ts`, on the device). The stock list keeps its four views; cards and table go together with the others. The columns are kept per list.
- Cards stay the default: the live shops see what they saw, plus the switch.
- The buttons are the live ones (`RowActions`, `BillActions`, `WaShare`, the screen's own sheets). A table never edits in place, never deletes by another way, and adds nothing up. It sorts and pages what the server sent.
- Cost and profit columns appear only when the server sent them.

**Lists.** Khata, people, sales, purchases, payments, accessories (also inside "All stock"), phones' stock (now with open, sell and sticker on the row), old stock, stock by person, invoices (bills, dealer-wise, customer-wise, edited), sale & purchase (bills, people), expenses, amanat, repairs (jobs, customers, labs, the shop's people, udhaar, entries), instalments, balances, both return lists and their people, branch transfers, staff, hazri, activity, brands & models.

**Not changed.** Lists that already were tables (the stock ledger, the bills' full ledger, reports), the short lists inside sheets, and notifications. A sort covers the rows the screen loaded; a list with a server limit says so as before.

## ADR-182 · 2026-12-16 · Accepted · The server's disk: old releases, photo backups, container logs

**Context.** The owner saw 30 nightly files in the control room, asked whether only the latest should be kept, and wants the server's storage and memory used well. The files he listed come to about 300 MB, nearly all of it photos: each night's photos file holds every photo again. Reading the scripts showed a likelier cause of a full disk: every release's two images carry the commit as their tag, and `docker image prune -f` removes only untagged images, so no old release was ever removed. The containers' logs had no size limit. How much each takes on the server has not been measured: this PC has no access to it.

**Decision.**
- `deploy.sh`: after a healthy release, the images of this software's two repositories are removed except the running tag, the one before it (rollback) and `latest`. Never a general `docker system prune`: other apps live on the same server. A failure there never fails a deploy.
- `backup.sh`: the database stays 14 nights. Photos stay the newest 3 nights, and only after that night's off-server copy succeeded; without an off-server copy, or when it fails, they stay 14 days as before. The off-server copies stay 30 days.
- `docker-compose.yml`: each container's log is at most 3 files of 10 MB.
- The deploy prints disk, memory, Docker's use and our containers' memory in its log, so that the next decision rests on numbers.
- The control room shows the newest database and photos files; older nights are behind one button, a line for each night.

**Why not only the latest file.** A mistake is often noticed days later; the newest backup then holds the mistake too.

**Not done.** No memory limit on a container and no fewer web workers: without measured figures a limit could stop the live app. No making photos smaller on upload: ID card photos are evidence and must stay readable, and all photos together are about 20 MB now. The new `deploy.sh` is used from the release after the one that brings it.

## ADR-181 · 2026-12-16 · Accepted · Repairs in one place: two ways to start, five tabs, figures on the screen

**Context.** Shopkeepers: opening Repairs must offer two things — a customer's unit taken in, or a laptop / mobile / watch of our own stock sent for repair; the statistics must be seen, not only downloaded; who repairs, what is at which lab and since when, the len-den with labs and customers and the way it was paid belong in this module; and a repair lab must be able to use the software on its own.

**Decision.**
- **Two buttons to start**, and the form asks first whose it is. A customer's unit also says what it is (`repair_jobs.device_type`: phone, laptop, tablet, watch, other; NULL on old jobs, migration `1c4e6a8b0d2f`). The shop's own unit is picked from its stock (in stock or faulty). The customer may be any person, so a lab takes units from shops and dealers. A shop that trades no devices sees only the customer's side: that is a repair lab.
- **Five tabs of `/repairs`** (`?tab=`): *Repairs* (a tile per place — not given back, in the shop, at a lab, ready, late, given back — as filters), *Customers*, *Labs & technicians*, *Len-den*, *Statistics*. `/repairs/labs` opens its tab. The report files stand at the foot of Statistics.
- **All figures are the server's** (`repairs/hub.py`: `/repairs/board`, `/customers`, `/staff`, `/money`, `/stats`). Statistics is the repairs audit (`RepairFigures` is one component for both) plus whose and what kind the units were.
- **How it was paid** is kept for an advance, the money at give-back and the money paid to a lab on return (the ordinary `payment` details, `paymode`). Later money is the live `PaymentForm`: a payment in can now be put on a delivered repair (`document_type: repair`) up to what is left; a deleted payment takes it back. A lab is paid on its khata, its oldest charges count as paid first.
- **What was written can be corrected** while the repair is open (name, IMEI, kind, faults, estimate, day, technician, notes). The shop's own unit is corrected on its own page.
- **Found on the way:** a repair deleted as a mistake was still counted as "came in" in the repairs audit; it no longer is.

**Who sees what.** Customers and Len-den need VIEW_LEDGER and are not a technician's; the labs' side of Len-den needs VIEW_COST; Statistics needs REPORTS_ALL. The PIN lock masks the same tabs.

**Not built.** Undoing a repair already given back; the cost of a part typed by hand (only parts from stock have one); a second advance on an open repair.

## ADR-180 · 2026-12-15 · Accepted · A WhatsApp button wherever something is shared, with its own ready message

**Context.** Shopkeepers: "we need a WhatsApp button everywhere we can share something — a len-den, an invoice, a report — with a specific message". The button existed on a few screens, each with its own text; bills, payments, returns, purchases, amanat, items and reports had only a file to share.

**Decision.**
- **The server writes the message** (`modules/share`, `GET /share/message?kind=&id=&lang=en|ur|roman`): sale, purchase, return, payment / len-den, a person's khata, amanat, repair, a phone at a lab, an instalment plan, an item. One text for every screen, the document's own figures, the khata as it stands now. Nothing is posted, stored or sent.
- **Who sees what** follows the screens: a purchase and a return to a seller need VIEW_COST, an older bill the sale-history switch, a khata the ledger switch, a dealer's balance the dealer switch. A message to a person never holds the cost, the profit or the pieces in stock.
- **A report's message** comes from the report itself: `rmsg=<lang>` on its address (beside `rcols`, `rhide`, `rnocost`, ADR-144) answers with its name, dates, entries and totals instead of the file, through `_file` and `a4.page`. A report whose rows are not a plain list names its figures (`sums`, `own_total`). Cost and profit are left out unless the reader ticks them.
- **One sheet** (`WaShare.tsx`, `WaHost` beside the app, `openWa`): language, the person's chat or one picked in WhatsApp, the text to change, copy, and "Send with PDF" through the phone's share sheet. `wa.me` cannot carry a file, so with the PDF the person is chosen in WhatsApp; the text is copied too, because some phones drop it beside a file.
- **Two wrong totals found on the way and put right**, because those pages are what is sent: a report that ends with its own "Total" row (udhaar khata, stock worth, general ledger, bills, returns) had it added once more on the printed page, so the total was double, and the day's hisaab the profit and loss page and the shop audit report's "Item / Value" lists showed a sum of unlike rows; and a deleted bill or expense was counted in the total of the printed sales, purchases and expenses. The files' rows and the books were right and are unchanged.

**Not built.** Sending by itself from here (the Cloud API of the notifications module stays the way for that); a message for one expense, a branch transfer or a staff claim (nobody outside the shop gets them; the expenses report has its message).

## ADR-179 · 2026-12-15 · Accepted · PTA tax on a phone; staff on expenses: whose salary, and what they paid from their own pocket

**Context.** Owner: (1) the phone's "Add expense" needs a way to add a category, and PTA tax built in; (2) an optional "tax paid" status while buying a phone; (3) staff are often told "bring this, I will give you the money later" — they need to write that; (4) the salary category must show the staff's names, and let a missing one be added on the spot.

**Decision.**
- **Kinds of a phone's expense.** `pta_tax` is built in. Any category of the shop's own (`expense_categories`) is a kind too, by its key; "New category" in the form adds to that one list, so it also appears on the expenses page. The entry keeps the category's name as it was (`label`).
- **PTA tax** raises the phone's cost like any expense on it, marks `devices.pta_tax_paid`, and — ticked by default on a phone that is not approved — sets PTA approved. What both facts were is kept in the event; undoing the expense puts them back (unless another PTA tax expense stands).
- **"PTA tax paid" while buying** is an optional pill: a mark, no money. The tax was in the price. An amount there was considered and left out: the shop usually pays later, and money written in two places would be counted twice. The hint says where to write it.
- **Who works here** (`expenses/staff.py`, `GET /expenses/staff`): the shop's staff logins and helpers without a login (a person with the new kind `staff`), each with salary + advance given this month. A salary / advance carries `staff`; it is optional.
- **Paid from his own pocket** (`expenses.paid_by_party_id`): Dr the expense, Cr *his khata* — no cash account. The shop owes him like any person, and giving it back is an ordinary payment out, so profit is hit once. A login's khata is a person row linked by `parties.user_id`, made when first needed, or the row he already has by his number. The owner is refused here: his own money in the shop is capital, which is not built.
- **A claim** (`staff_claims`): a staff member without the expenses right writes what he paid; nothing is posted until the owner / manager accepts (then it is the expense above, in the same transaction) or refuses with a reason. Staff cannot make the shop owe them by themselves. He may take it back while it waits. Salary, advance and owner drawing cannot be claimed.
- Deleting a person with everything (`force.py`) takes his own-pocket expenses too.

Migration `0b3d5f7a9c1e`: three nullable columns and one table; nothing existing changes.

**Not done.** A photo of the receipt on a claim. Staff paying a *phone's* expense from their own pocket (write it on the expenses page or pay from cash). Monthly salary amounts, due salary and deducting an advance. The owner's or a partner's own pocket (needs capital postings).

## ADR-178 · 2026-12-15 · Accepted · "Why minus?": a figure below zero explained in plain words

**Context.** Shopkeepers see "Profit −35,000", "In hand −90,000", "Cash & bank −15,959,700" on the home screen, do not know how a minus came about, and conclude that they are losing money. Most do not read accounts.

**Decision.**
- The three home figures that can go below zero carry a button: "Why minus?" (quiet "How was it made?" when above zero). Also on the day's hisaab (in hand) and on a below-zero account in Cash & bank.
- `GET /reports/why?figure=profit|in_hand|cash_bank` (`reports/why.py`) takes the figure apart into signed **steps that add up to exactly the card** — pinned by the test. A cancelled entry and its reversal meet in one reason. Beside them: expenses by category and bills sold below cost (profit), each account's opening and balance and the biggest payments out (the cash figures), and the balance sheet in five lines with the profit since the first entry ("so is the shop really in loss?").
- The server sends facts, the app chooses the sentence (`features/why/WhyFigure.tsx`, texts `why.*`, with the same language switch as every "?"): only *profit* speaks of a loss; *in hand* is money spent, mostly on stock; *cash & bank* below zero means an entry is missing or wrong, because real cash cannot be.
- "How to put it right" lists only what the facts speak for, likeliest first, each with the button that opens the live screen: first-day money never written, stock taken on udhaar but saved as paid, money received but not written, a move between accounts, money borrowed, an expense twice; for profit: home expenses under Owner drawing, big expenses, a wrong cost, more margin.
- It says to count the cash and write only what is true, never an amount to make the minus go away. Nothing is changed from the sheet.
- Needs REPORTS_ALL and VIEW_COST; *profit* needs VIEW_PROFIT; the shop's position needs VIEW_LEDGER and VIEW_DEALER_TOTALS — so staff switches, the PIN and the eye hold here too.

**Not done.** The same button on the Shop Audit pages and on a single account's book. The software cannot know which of the reasons is the true one; it lists them.

## ADR-177 · 2026-12-14 · Accepted · Where an entry could be made but not put right: a closed day, an amanat still out

**Context.** Owner: find where create / see / change / delete is missing and add it wherever it is needed.

**How it was looked at.** Every write route of the server was listed by module (about 150) and set against the app's source: each one is called by a screen. Then each kind of entry was checked for a way to see it again, to correct it and to take it back.

**Found complete** (make, see, correct, take back — by an edit, or by undo + re-entry where money moved): sales, purchases, returns, payments and len-den, expenses and their categories, partners, people, old balances, cash accounts and transfers, phones (details, cost, IMEI, old stock), money spent on a phone, accessories and their variants and stock movements, reservations, held sales, repairs with their parts and lab trips, exchanges (delete, enter again), branch transfers (undo), brands / models / colours / storages, staff (changed and switched off — never deleted, their history stays), attendance.

**Found missing, and built.**
- **A closed day.** `POST /expenses/day-close` made it; after that the app showed only "Already closed". The list existed on the server and no screen read it; a wrong count could not be corrected and a day closed by mistake could not be opened. Now: the day-close sheet lists the days closed (`DayCloses.tsx`); the owner / manager **counts again** (`PATCH /expenses/day-close/{id}` — the day's figures are read again from the books, the count and note are corrected) or **opens the day again** (`POST …/reopen`, a reason). A close is a note of the count, never a posting: neither moves the books (pinned by the test); the audit log keeps the old count and what a reopened close said.
- **An amanat (loan) still out.** It could only be cancelled. Now its return date and note are corrected (`PATCH /loans/{id}`), while it is out; a wrong phone or shop is still cancel + give again, because that is a different phone's history.

**Left as it is, said to the owner.** Staff are switched off, not deleted. A phone is deleted through its bill or its old-stock entry. A shop's own fee payment sent by mistake is rejected by the provider, not cancelled by the shop. An exchange is deleted and entered again. Whether cancelling the payment of an instalment that was collected re-opens that instalment was not checked.

## ADR-176 · 2026-12-14 · Accepted · The sale's search finds accessories, and "Accessories" is a pill of its own

**Context.** Shopkeepers: in the sale window an accessory typed by name is not found, and accessories have no pill of their own — they sit behind the "Accessory / watch" button under the phone list.

**Found.** In a shop that trades phones, the sale's search box asked only for units (`/devices`); items were reachable only through the "Accessory / watch" button, which opens a second sheet with its own search. The pills were All / Mobile / Tablet / Smart watch (/ Laptop).

**Decision.**
- The pills gain **Accessories** (a shop with the accessories module). On it the list is the shop's sellable items (`GET /accessories?sale_only=true`, the picker's own source), narrowed by the same search box; the phone-only controls ("Pick several", "Tap the phone…") are not shown there.
- Under **All**, two or more letters typed also show the matching accessories below the phones, under an "Accessories" heading. With nothing typed the list is the phones, as before.
- A tap on an item does what the picker does (`addItem`: the price for this customer, its stock, one line on the bill). No new way of selling, no server change.
- The search box says "IMEI, model, name, phone or accessory" in a shop with accessories.
- The "Accessory / watch" button and its sheet (with the kinds as chips) stay.
- An accessories-only shop (ADR-162) is unchanged: it has no phone search to begin with.

**Not done.** The exchange and the loan screens search phones only. Accessories are not part of "Pick several".

## ADR-175 · 2026-12-10 · Accepted · A unit's cost is corrected also after it was sold

**Context.** Owner: "a mistake can happen at any time" — the cost (and the asking price) of a phone must be correctable after the phone was sold too. Until now both cost corrections (a purchase's, ADR-063; old stock's, ADR-168) were refused once the unit was sold, because the sale had already taken the old cost into profit.

**Decision.**
- A cost correction is allowed while the shop holds the unit **or while it is out on a sale that still stands**. A unit that left another way (returned to its seller, sent to a branch, its old-stock entry removed) is still refused.
- The correction then has two halves, in one transaction:
  1. where the unit came in — unchanged: the purchase's `change_cost` (stock against the seller's khata, or cash for a typing mistake) or old stock's (stock against the owner's capital), dated like the entry;
  2. the sale — `sales/costfix.py`: the same difference moves from stock to the cost of goods sold in a group `sale_cost_change`, dated like the sale; the bill line's `cost` and the bill's `cost_total` follow. So that sale's profit is right in the ledger and on the bill, and the stock holds nothing of a phone that is gone.
- Nothing the customer was charged changes: price, tax, paid and khata of the bill are untouched. The unit's history says from what to what and on which bill.
- **Deleting that sale afterwards** takes its cost corrections back (`costfix.undo` in `void_invoice`), so the phone returns at its corrected cost. A cost correction is not a "move" for the sale's delete or its delete-check (`state.is_cost_fix`; both rules changed together).
- **A return afterwards** needs nothing new: a return reads the cost on the bill line (ADR-101), which is now the corrected one.
- A unit sold, returned and back in the shop is corrected like any held unit (the old refusal "it was sold once" is gone: the return put it back at the bill line's cost, and the correction moves from there).
- The asking price could already be changed on a sold unit (it is only the unit's label); the test now pins it.
- The app offers the correction on a sold phone (the old stock list, the phone's page, "Edit all details") with a note that the sale's profit follows and the bill does not change.

**Consequences.** A past period's profit changes when a cost of that period is corrected later — the correction groups are dated like the entry and the sale, as the earlier corrections are. `InvoiceLine.cost` is corrected in place like `PurchaseLine.unit_cost` already was (ADR-063): it is the shop's own figure, never shown to the customer.

**Not done.** Accessories (items sold by quantity from batches) have no such correction. A phone sold and then returned by the customer keeps the old cost on the returned bill's line (its margin was undone at that cost; nothing is left to correct there). A sale closed in a day-close is corrected the same way — cash is not touched.

## ADR-174 · 2026-12-10 · Accepted · Old stock: found among the bills' searches, and its cost reachable from "Edit all details"

**Context.** Shopkeepers: (1) a cost typed wrongly on old stock "cannot be edited"; (2) an old-stock phone's IMEI "is not found in any search, only in the old stock list".

**Found (tried in a browser on a fresh shop).**
- The cost correction of ADR-168 works, but its only ways in were the "Correct cost" button of the old stock list and a small "Correct" button far down the phone's page. The big "Edit all details" button opens a form with no cost in it — that is where a shopkeeper looks, and concludes it cannot be changed.
- The home search, the stock list and the sale's search all find an old-stock phone (by the whole IMEI and by its last digits). The **invoices page** ("Bill no, name, phone or IMEI") and **sales & purchases by brand and model** do not: old stock has no bill and is never a purchase (ADR-168).

**Decision.**
- `OldStockHits.tsx`: wherever bills are searched, the units entered as old stock that match the same words are shown apart ("Old stock (no bill)"), each opening its own page. The matches are the server's existing list (`GET /devices/opening-stock/entries?q=`); no cost is shown, and nothing is counted into the bills' figures — old stock is still not a bill and not a purchase. On the invoices page (all views) and in the by-model search.
- The "Edit details" sheet of a unit starts with its cost and a "Correct cost" button that opens the existing correction (a reason, a dated correction group) — for an old-stock unit and for a purchased one alike, when the correction is allowed. The cost is still not a field of the form: it moves the books and needs a reason.

**Not done.** Old stock is not listed as rows of the invoices page or counted in the purchases by model. (Superseded the same day by ADR-175: a sold unit's cost is corrected too.)

## ADR-173 · 2026-12-09 · Accepted · Expenses: the shop's own categories, an expense divided between partners, the figures page

**Context.** Shopkeepers asked for: their own expense categories; a figures screen with filters (today, yesterday, month, dates; by category; by partner; which category and which partner is the highest); edit and delete on every entry; and one expense shared by partners in any ratio or amounts — rent 50,000, of which 30,000 is partner A's and 20,000 partner B's.

**Found.** The server already created, renamed and removed a shop's own category, and corrected (`PUT`, undo + re-entry) and cancelled an expense. The screen had rename and delete of a category but **no way to add one**, hid the category list inside the new-expense form, and a correction could not change the date. There was no figures page, no filter by date or category, and an expense carried one partner only (ADR-169).

**Decision.**
- **Categories:** "Expense categories" is a button on the expenses page; the sheet adds a category by name (the existing `POST /expenses/categories`), beside rename and delete. Built-in categories stay unchangeable; a used category is put away, not erased.
- **Divided between partners:** table `expense_shares` (expense, partner, amount, order; migration `9a2c4e6b8d0f`). `ExpenseCreate.shares` — the parts must be above zero, a partner once, of this shop, and add up to exactly the amount (`shares_total`); one part for the whole amount is stored as that one partner. It is the same **mark** as ADR-169, never a posting: the expense is still Dr its account, Cr the cash account for the whole amount, and every account stands where it stood (pinned by the test). `expenses/shares.py` (`parts_of`, `has_partner`) is the one place a partner's part is read: the partners' summary and ledger, the list's partner filter, the figures and the partner's delete-or-archive rule all go through it. The form offers "Equal parts" and "By their shares" (the partners' `share_pct`) as fill-ins; the server only checks the total.
- **The figures:** `GET /expenses/stats` (`expenses/stats.py`, needs REPORTS_ALL, typed answer): for a period (default this month) with an optional category and partner (or "nobody marked") — spent for the shop, what partners took (owner's drawing, shown apart as on the partners' page), entries, average per day, by category with shares, by partner, day by day (up to 62 days), month by month, the costliest day, the five biggest, and today / yesterday / this week / this month / last month at a glance. Read from the expense documents; cancelled ones never counted. `ExpenseStatsPage.tsx` at `/expenses/stats` draws only what the server gave; "See these entries" opens the list with the same filters. An entry in the reports list (`expenseStats`).
- **The list:** period chips, a category filter and the partner filter ask the server (`date_from`, `date_to`, `category_id`, `partner_id`); the filters live in the address.
- **Correcting an entry:** the form now carries the date and the partners' parts, so a correction (still undo + re-entry, the old one kept struck out) can change any of them.

**Not done.** A partner paying an expense from his own pocket (money that did not leave the shop's cash) is still not built — it needs a posting to that partner's capital or a payable (ADR-169 said so); the division only says whose part is how much. No percentage typed per expense (the two fill-in buttons and the amounts cover it). The expenses download does not list the parts. The paid-from account cannot be changed in a correction from this screen.

## ADR-172 · 2026-12-06 · Accepted · The whole software's backup in the control room

**Context.** The owner wants a complete backup of the software — all shops — on the admin side, taken daily, so that if something goes wrong or the VPS's rent ends he has the whole database. A nightly backup already exists on the server (`deploy/backup.sh`, cron 02:30: `pg_dump` of the whole database and the uploaded files, 14 days kept, an encrypted copy on Google Drive since 2026-11-17), but nothing in the app showed that it ran, and a file could only be fetched over SSH.

**Decision.**
- The nightly job stays the backup. No second format: an app-made copy of the tables would need its own restore and would be unproven; `pg_dump`'s file has a documented restore (docs/12).
- `admin/backups.py`, super admin only: `GET /admin/backups` lists the backup files with date and size, the time since the last database backup and `stale` (none newer than 26 hours — the nightly job did not run); `GET /admin/backups/{name}` sends one file (only a name the list gave; audited); `POST /admin/backups` takes a database backup now.
- The nightly folder is mounted read-only into the backend (`${BACKUP_DIR:-/opt/mobileshop-backups}:/data/backups:ro`, `BACKUPS_DIR`). The app never writes there.
- "Back up now" runs `pg_dump --format=custom` (the same format as the nightly file) into `<UPLOAD_DIR>/_provider/backups/`, keeps the newest 3, and on SQLite (dev, a one-PC install) copies the database with SQLite's own backup. The password goes to `pg_dump` in its environment, never on the command line; a failure is a plain message and its cause stays in the server's log.
- The backend image installs `postgresql-client-16` from PostgreSQL's package source (the database is postgres:16 and `pg_dump` must not be older). If that source cannot be reached the image is still built and the app says the button is not available on this server.
- The control room: a "Backup of the whole software" card (`BackupsCard.tsx`) under the links card.

**Not done.** No restore from the app (docs/12: `pg_restore` on the server). "Back up now" is the database only — photos are in the nightly `uploads-*.tgz`. Whether the off-server copy succeeded cannot be seen from the app. A file is downloaded through the browser's memory, so a very large photos file is better fetched from Google Drive or over SSH. `pg_dump` in the image and the mounted folder were never run here (no Docker on the development PC): CI builds the image, and the first look at the card on the live server is the check.

## ADR-171 · 2026-12-06 · Accepted · A customer's data in the provider's hands: full backup, clear, delete for ever; shops by city

**Context.** The owner wants, in the control room, for each shop: a download of its complete database backup, and to truncate / clear / delete its data; and to see how many shops there are in each city, with a filter. Until now a customer could only be moved to the bin (ADR-054: "never really deleted") or frozen (ADR-170), and the only backup was the shop's own readable CSV set (`/plan/backup`). The usual cases: a shopkeeper tried the software with test bills and wants a clean start; a test or dead account should go altogether.

**Decision.**
- `admin/shopdata.py`, super admin only, never the provider's own shop.
- **Full backup** — `GET /admin/shops/{id}/backup`: one zip with every row of the customer (all its branches), table by table, as `json/<table>.json` (exactly as stored; money as text) and `excel/<table>.csv`, plus `manifest.json` (shops, rows per table, database revision) and a README. Read-only, audited (`provider_backup`). Left out on purpose: password / PIN / code hashes, sign-in keys and sessions, idempotency keys, the FBR token. Uploaded files are not in the zip (their `_path` columns say where they lie).
- **Clear the entries** — `POST /admin/shops/{id}/clear`: "truncate" and "clear" are this one action. Bills, stock, people, khata, money entries, repairs, loans, messages go; the organisation, shops, users and their sign-in, staff switches, privacy PIN, cash accounts, expense categories, partners, the shop's own brands / models / colours / storages, the fee record (dues, payments, keys, codes), AI usage, job runs and the audit log stay (`KEPT`). The bill counters start at 1 again.
- **Delete for ever** — `POST /admin/shops/{id}/erase`: only for a customer already in the bin. Every row goes, the shops and logins too (the mobile numbers are free again). Its approved fee payments go with it and leave the provider's income figures — the preview says how many and how much.
- Both ask for the shop's name typed again, a written reason and (in the app) a tick, and show first what would go (`GET /admin/shops/{id}/data`, read-only).
- **Nothing is removed before a copy lies on the server.** The same full backup is written to `<UPLOAD_DIR>/_provider/wipes/<id>.zip` (the uploads volume; no shop's file address can reach it) and its size checked; then the rows are deleted in one transaction together with a `data_wipes` row (who, when, why, rows per table, the copy). A failure rolls everything back and removes the copy. The customer's uploaded files are moved beside the copy, never deleted (a clear leaves the logos and the fee proofs). `GET /admin/wipes` lists these acts and `GET /admin/wipes/{id}/copy` downloads the copy — in the app under the "Deleted" filter.
- Which rows are a customer's is worked out from the tables themselves (`organisation_id`, `shop_id`, or the row a child hangs on by a cascading link). Every table is in `KEPT`, in `GLOBAL`, or is an entry; `tests/test_admin_shopdata.py` fails when a new table is undecided or when a kept table points at an entry through a pointer that cannot be emptied.
- **Shops by city** — `GET /admin/cities`: shops, customers and frozen ones per city (the bin is not counted); a city is one whatever its capitals and spaces (`city_key`, also on each admin shop row). The shop list has a row of city chips with these counts; a tap shows that city's shops.

**Consequences.** ADR-054's "a customer is never really deleted" now holds for the bin only: the provider has a deliberate way to remove data, behind a copy, a name, a reason and the bin. The ledger stays append-only for a shop; this is the provider removing a tenant's rows, not a correction of books. Migration `8f1b3d5a7c9e` adds the `data_wipes` table only.

**Not done.** No button loads a copy back (a developer can, table by table). The copies on the server are never cleaned up automatically. The backup is built in memory, so a very large customer makes a large answer. No clearing of one branch of a customer with several (all its branches go together, as with the bin and the freeze).

## ADR-170 · 2026-12-05 · Accepted · The provider freezes a customer until it gets in touch

**Context.** The provider made accounts for some shopkeepers who are not using them. He wants a button to stop such an account until the shopkeeper contacts him. The bin (ADR-054) is too much for this: it takes the customer out of the lists, the figures and the night jobs, and asks for the shop's name to be typed.

**Decision.**
- `organisations.frozen_at / frozen_by / frozen_reason` (nullable; NULL = not frozen). `admin/freeze.py`: `freeze` (`POST /admin/shops/{id}/freeze`, a reason is optional) and `unfreeze` (`POST …/unfreeze`), super admin only, written to the audit log.
- One gate: `auth.service.assert_org_open` — already asked at login, at token refresh and on every request — refuses a frozen customer with `shop_frozen` ("This account is paused. Please contact the software provider to open it again."). Open logins of the owner and his staff stop at once; nothing is deleted or changed.
- A frozen customer **stays** in the shop lists, the provider's figures and the night jobs; the provider can still open the shop to look inside. Its own shop is never frozen; a customer in the bin is restored first.
- Opening again can give the frozen time back: with "give back the days", `plan_expires_at` moves by the time it stood frozen (only when the plan has an end date).
- The control room: a freeze card at the top of a customer's sheet (`ShopFreezeCard.tsx`), a "Frozen" chip on the row and a "Frozen" filter with its count.

**Not done.** No automatic freeze after N days without use, and no message sent to the shopkeeper — the provider decides and tells him. Fee reminders of a frozen shop are not paused.

**Consequences.** `tests/test_admin_freeze.py`, `e2e/admin-freeze.spec.ts`. Additive migration `7e0a2c4f6b8d`.

## ADR-169 · 2026-12-04 · Accepted · Partners: who spent, who took

**Context.** A shop run by two partners wants each partner's expenses kept apart: who spent what for the shop, who took what for himself, a ledger for each and the figures side by side.

**Decision.**
- A partner is a row of `partners` (name, an optional share %, active) and a nullable `expenses.partner_id`. **The mark is not a posting**: an expense posts what it always posted (Dr its expense account — or the owner's drawing — Cr the cash account), so the books, the day close and every report are the same with or without it. A shop without partners has no rows and sees nothing new.
- Meaning, derived from the expense documents (`expenses/partners.py`): any category but `owner_drawing` marked with a partner = he spent it for the shop; an `owner_drawing` marked with a partner = he took it for himself. A voided expense is never counted; a corrected one (void + new) carries its partner.
- `summary` (`GET /partners/summary`): per partner spent / took / total, his top categories, per month, the expenses nobody was marked on; when every active partner has a share and they make 100%, what each should have taken of the total taken and how far over or under he is. `ledger` (`GET /partners/{id}/ledger`, file `GET /exports/partners/{id}/ledger`): his lines oldest first with spent-so-far and taken-so-far.
- Who: the owner adds, changes and removes partners (MANAGE_SETTINGS); anyone who enters expenses picks one; the figures and ledgers need REPORTS_ALL (owner / manager). A partner with marked expenses is archived (his ledger stays), one without is deleted.
- The app: a partner picker in the expense form only when the shop has partners ("Which partner took it?" on a drawing), the partner on each expense row and a filter by partner, `/partners` and `/partners/{id}` (`PartnersPage.tsx`), an entry in the reports list.

**Not done, on purpose — each needs its own posting and the owner's order.** A partner paying a shop expense from his own pocket (the shop then owes him: Dr expense, Cr his capital); a partner putting money into the shop (capital in — ADR-142 has no free cash entry); splitting the profit between partners and a capital account per partner; a login per partner.

**Consequences.** `tests/test_partners.py` pins the figures and that another shop's partner cannot be used. Additive migration `6d9f1b3e5a7c`.

## ADR-168 · 2026-12-04 · Accepted · Old stock: its own list, and a wrong cost corrected

**Context.** A shopkeeper entered watches and phones as old stock with a wrong cost. A unit from a purchase bill has "Correct cost" (ADR-063), an old-stock unit had none — it could only be removed and typed again. Old stock has no bill, so he found it neither in the invoices nor anywhere as a list of what he had entered.

**Decision.**
- `devices/opening.py`. `change_cost` (`POST /devices/{id}/opening-cost`, owner / manager with VIEW_COST): one correction group dated like the entry moves the difference between stock and the owner's capital (no seller, no cash); a `corrected` event (`document_type = opening_stock`, `field = cost`) says from what to what; `cost_price` moves by the difference, so money spent on the unit later (ADR-140) stays on top. Only while the shop still holds the unit — the purchase's rule.
- `entries` (`GET /devices/opening-stock/entries`): every unit ever entered as old stock, derived from the events — cost entered, cost now, where it is now (in the shop / sold / left / deleted), who entered it, whether its cost can still be corrected or the entry deleted — with the totals of what the filters hold. Cost only with VIEW_COST. The file is `GET /exports/old-stock-entries` through `_file`.
- Removing an entry (`cancel_opening_stock`) no longer treats a corrected cost as "something happened to the unit": it reverses the entry's group and each correction's group.
- The app: `/stock/old` (`OldStockPage.tsx`) with a tab in `StockTabs` (units only), figures and filters from the server, each row handing over to the unit's own page (`?edit=1`, `?cost=1`, `?delete=1`); the unit's cost sheet serves old stock too (no "why" question — there is no seller); the invoices page, when it has no bills, links to the list; an entry in the reports list.

**Not done, on purpose.** Old stock is not shown as a bill in the invoices and gets no bill number: it is not a purchase (nothing was bought from anyone, nothing is owed), and counting it there would raise "Total purchases" by stock the shop already had. Items (accessories) entered with an opening quantity are not in this list — their corrections are the item's stock adjustment.

**Consequences.** A new way old stock can be changed is a line in `opening.py` and must keep `tests/test_old_stock_entries.py` passing (the books balance after every step).

## ADR-167 · 2026-12-03 · Accepted · The eye on the screen, and the stock's sheets in their own tab
**Context**: (1) the owner: wherever cost, profit, asking price or other important figures show, there should be an eye and a "hide fields" choice in every module, so the person running the software can hide them when someone stands in front of the screen. (2) shopkeepers: the sheets at the foot of the stock screens, and the tally sheet, are found only by scrolling — they did not know they were there.

**Explored**: two screens had their own eye (bills centre, Sale & purchase); the khata statement has column eyes (ADR-166). But cost and profit are drawn in some sixty places, most by a role check. One mechanism already hides whole areas everywhere, consistently: the owner's PIN lock (ADR-147) — it takes capabilities away from a request and the ADR-146 rules do the hiding, in lists, pages, downloads and print pages alike.

**Decision — the eye rides on that mechanism, without a PIN** (no migration, nothing stored on the server):
- **Server**: a reading request may carry `X-Hide: cost,ledger,dealer_totals` (`privacy.service.hidden_for`, `SCREEN_AREAS`). Those areas' capabilities are taken from that one request exactly as the lock takes them (`ctx.hidden`, also in `ctx.locked`), so every module answers as it does for a login without them. A page that is nothing but the hidden thing answers `screen_hidden` (not `locked`: no PIN is asked). It only ever takes away, so any login may send it; it never applies to writes, to Settings, to the fee pages, or to unknown names.
- **App**: an eye in the top bar of every screen (`ScreenHide.tsx`, `lib/hide.ts`) opens "Hide on this screen": Cost and profit · Khata and statements · Dealers' balances and totals · Asking prices, with Hide all / Show all. The choice travels with every request and file, the app's own checks follow (`canDo`, `isLocked`), what was loaded is dropped and asked for again, and the choice is kept on the device so a reload does not show what was hidden. A masked value's eye opens this menu when the eye (not the PIN) closed it.
- **Asking prices** are not a permission: the app masks them on the stock list (rows, cards, the total line) and a phone's page. Selling still shows the price being charged.
- **It is not a lock** — anyone at the screen can open the eye; the menu says so and points to the security PIN.
- **Stock sheets**: a fifth stock tab, **Sheets** (`/stock/sheets`, `StockSheetsPage.tsx`): the tally sheet, the full stock list with price lists, the item-wise sheet and the stock's worth — the same server sheets as before, on one screen. The stock tabs now wrap instead of scrolling sideways, so no tab is out of sight on a phone. The cards also stay at the foot of the summary, under a heading that names the tab.

**Limits**: "profit only" is not offered (a line's own margin beside its cost is not hidden by the profit capability — ADR-146 — which would mislead); hiding cost also hides what a login without cost does not get at all (the purchases list, cost corrections) until the eye opens; customers' balances are not a capability and stay.

**Consequences**: a new figure about cost, profit, the khata or dealers follows the eye by following ADR-146 (`ctx.can`, `access.*`); a new place that shows an asking price in a list asks `useHide((h) => h.asking)`; a new stock sheet gets a card on the Sheets tab.

## ADR-166 · 2026-12-02 · Accepted · The khata statement: an eye on every column
**Context**: a shopkeeper shows or prints a person's khata statement while that customer or dealer is looking on, and some columns are not for their eyes (the cost, the running balance, what a phone sold for). The report window had only whole sections to tick and "Hide profit". He asked for an eye beside every column to show or hide it.

**Decision** (no migration):
- **Server**: `GET /parties/{id}/khata-report` takes `hide=<table>.<column>,…` (`units/khata.py`). The four tables are now built from column lists (key, head, cell); a hidden column is left out of the page — head and cells — so the preview, the print and the PDF all follow. The first column of each table (what the line is) cannot be hidden. With nothing hidden the page is byte for byte what it was (checked against a saved copy before the change).
- Hiding never shows more: cost and profit are still offered only to a login that may see them; an unknown name changes nothing; the value is limited to letters, dots and commas.
- **App** (`ReportWindow` in `PartyKhataFull.tsx`): under the section ticks, each shown table has its columns as chips with an eye (open / struck through). The choice is sent to the server and remembered on the device (`localStorage`), as a per-viewer convenience; Reset clears it.

**Not done**: the Excel / CSV button of this window is the statement export (`/exports/parties/{id}/statement`), which has its own columns and the reader's choices of ADR-144; the balance card at the top of the page is not hideable; other reports keep their ADR-144 choices.

**Consequences**: a new column of this report is one line in its table's list and one in `COLS` / `pkh.col.*`. `units/khata.py` is shared with the new product on `staging`: carry this over when that restarts.

## ADR-165 · 2026-12-02 · Accepted · The owner may delete an entry with everything that stands in the way
**Context**: a shopkeeper made a demo customer and a demo dealer, entered a purchase, a sale and payments, and then wanted them gone. He had to clear the len-den, delete the product, delete the customer — and the money entries were still in Cash & bank. His words: not easy, too technical. Through the owner: a "force delete" for a product with debit / credit on it and for a person, after a warning, that undoes what is attached by itself; a ledger to download first as a backup; and a delete on the entries of Cash & bank.

**What was the rule** (ADR-090 / ADR-100, kept for the ordinary delete): a delete undoes one entry's own effect; later separate entries are never cascaded — the delete is refused and "First do this" lists them, because one tap must never remove things nobody looked at.

**Decision** — the rule stays the default; the owner gets a second, explicit way (no migration):
- **`delcheck/force.py`**: `POST /delete-check/force/{sale|purchase|party}/{id}/preview` and `POST …/{id}` `{reason}`. It writes no posting of its own: it calls the **existing deletes** in the right order — payments on the bill, its returns, its installment plan, the exchange it belongs to, the loan / repair / reserve a phone is under, the later sale of a phone the purchase brought in — then the entry itself. Each is reversed in the ledger and kept as Deleted, with who and why. **Nothing is erased.**
- **A person**: every live entry of theirs, newest first (payments and len-den, returns, exchanges, sales, purchases, open repair jobs, loans, old balances), then the person is archived — only when the khata then stands at zero.
- **One transaction**: all of it, or none. What a delete cannot undo (a repair already given back, a booked lab charge, a phone sent to another branch, a phone that went out and came back) stops it; the answer says what, and nothing has changed.
- **The preview is the run rolled back** (as ADR-102): it lists exactly what will be deleted, in order, with person and amount — also entries of *other* people that hang on it (a dealer's phone sold to a customer).
- **Who**: the owner only. A reason is required; the app also asks for a tick "I have read the list". The whole chain is one line in the shop's audit log (`force_delete`) besides each entry's own.
- **`devices.state.moved_since`** (widens ADR-099): a sale that was deleted and a loan that was cancelled are not a move — the phone is where it was, at its cost, with the ledger reversed. Before, a purchase whose phone had once been sold could never be deleted, even after that sale was deleted; the check and the delete share the rule, so both follow.
- **App**: `ForceDelete.tsx` — under "First do this" on a sale's and a purchase's delete sheet; on a person's page ("Delete this person with all their entries", with the ledger as PDF / Excel to keep first); on each line of the Cash & bank book for the owner (a bill through this, a payment or an expense through its own delete).

**Not done**: no hard erase of anything (the ledger is append-only); managers keep the ordinary delete only; accessories-only stock lines and repair jobs already delivered are not undone by this; the Cash & bank book still shows a deleted entry and its reversal, struck through — it does not hide them.

**Consequences**: a new kind of entry that can hang on a bill needs a line in `force.py` (how to undo it) beside its line in `delcheck/service.py` (how to say it); `tests/test_force_delete.py` pins the order, the books and all-or-nothing.

## ADR-164 · 2026-12-02 · Accepted · A phone or an item instead of money
**Context** (shopkeepers, through the owner): under "How was it paid?" on a sale, "How did you pay?" on a purchase, and money received / paid on a person's khata, there should be a way to say that a phone or an item changed hands instead of money. A buyer gives his old phone for part of the bill — worth less, the same, or more than the bill, with the difference on the khata or handed back; the shop pays a dealer or a customer with a phone or an item; in len-den the shop gives an item.

**What the books already do**: goods are never a way of paying in the ledger — they are stock. Goods taken from a person = a purchase from him with nothing paid (Dr stock, Cr his khata). Goods given = a sale to him on udhaar (Dr his khata, Cr sales, with its cost and profit). Both meet the other bill on his one khata, so the difference is his balance; cash for the rest is an ordinary payment. One old phone for one phone is the **exchange** (`/exchanges`), which does both in one transaction and can hand money back. `tests/test_goods_instead.py` pins all of this, including the owner's example (a 16,000 phone for a 15,000 one, 1,000 handed back).

**Decision — no new kind of entry, no migration, no server change**:
- A tile **"Phone / item instead of money"** in `PayPicker` (it is not a pay method: it opens a panel, `GoodsInstead.tsx`), on the sale, the purchase and the payment form (so also len-den).
- **Sale**: for one phone and nothing else, the panel's first button opens the exchange on that customer and that phone (`/exchange/new?party=&device=&price=`), waiting for his old phone. Otherwise (or for an item): "Take it in from <name>" opens Add stock on him with udhaar chosen (`/purchase/new?party=&onkhata=1&then=sale`); its done screen offers "Now make the sale to <name>", which opens the sale on him on udhaar. The sale in hand is not saved meanwhile, and the panel says so.
- **Purchase**: the panel sets the bill to udhaar; its done screen offers "Now give the phone / item to <name>" — a sale to him on udhaar.
- **Money received / paid (and len-den)**: the panel opens Add stock from him, or a sale to him, on his khata.
- A form opened this way shows whose khata it goes on. A walk-in has no khata, so the panel asks for a person first. The tile is not offered on a payment tied to one bill, nor to a shop without phones on the sale (items still go through the khata).

**Why not one posting "paid by goods"**: it would be a second way to bring stock in and out with its own cost, verification, IMEI and profit rules; a sale and a purchase already carry all of them, and the khata joins them.

**Limits**: two bills, not one — if the second is not made, the first stands on the khata as an ordinary udhaar (which is true); only the exchange is a single transaction. The used phone taken in waits for its ID check like any bought from a person.

**Consequences**: a new place where money is asked for offers the tile through `PayPicker goods`; goods never become a `PaymentMethod`.

## ADR-163 · 2026-12-02 · Accepted · Unticking Mobiles switches Repairs off for an accessories-only shop
**Context**: after ADR-162 an accessories-only shop still had "Repair" in its menu, because Repairs is its own module and had to be switched off by hand. The owner: it should go off by itself when Mobiles is unticked.

**Decision** (no migration):
- **The provider's ticks** (`TradePicker` in `AdminPage.tsx`): when a tick leaves the shop with neither Mobiles nor Laptops, `repairs` is taken out of the module list in the same change, and a line under the ticks says so. Ticking Mobiles or Laptops again puts `repairs` back when the shop's package has it. The module list below still lets the provider tick Repairs by hand — an accessories shop that does take phones for repair keeps it.
- A shop without mobiles that keeps **Laptops** keeps Repairs (laptops are repaired too).
- **A package order does not bring it back** (`order.apply`): for a shop set up with `no_mobiles`, without `laptops` and without `repairs`, the modules of the package it orders are applied without `repairs` — the same way a shop set up without accessories keeps that (ADR-122). Repairs ticked by hand for such a shop is kept.

**Not done**: nothing changes for a shop already set to accessories only before this — the provider opens it and unticks Repairs (or unticks and re-ticks nothing: the module list shows it). No repair job is deleted when the module goes off; its screens are hidden.

**Consequences**: what follows from "accessories only" is decided in one place in the app (the tick) and one on the server (the order); another module that should go with it is added in both.

## ADR-162 · 2026-12-02 · Accepted · An accessories-only shop is shown nothing about phones
**Context**: the owner gave the software to an accessories shop; the shopkeeper asked to see only what is about accessories. The switch exists since ADR-109 / ADR-122 (the provider's three ticks: Mobiles, Laptops, Accessories; `no_mobiles`), and Home, Add stock and the More tiles already followed it. An audit of a shop set to accessories only found the rest still talking about phones.

**Found and changed** (app only; no migration, the server's rules unchanged; a shop that trades mobiles sees exactly what it saw):
- Stock: the locked "Mobiles" / "Laptops" chips with the WhatsApp request are gone for a shop with neither (`useMissingLines` answers nothing when `trade.devices` is false). **This narrows ADR-122**: a shop that has phones and lacks another line still sees that line locked; a shop set up without any phone or laptop line is not shown them at all — the provider can still switch them on.
- Sell: "Accessory / watch" reads "Add an item"; "+ Another phone" is not offered.
- Bills centre and Sale & purchase: the Mobile / Tablet / Smart watch kinds are not offered.
- Return screen: the two cards' lines, the search hint and the empty text speak of items, not mobiles or IMEI. Returns report: no phone count, no "took another phone" / "sold again" tiles.
- Day's hisaab and both overviews: no phone counts; "…is now goods in your shop".
- Settings: no "phones: tax paid at import", no phone / tablet sale types in the FBR card, no "the phone's IMEI" barcode choice, no device preferences card.
- Bulk Excel: no phones sheet. Open balances: no "by phone" view. Reports list: the stock audit (phones only) is not listed; two lines are worded for items (`hub.r.<id>.di`).

**Left as it is, on purpose**: Repairs (its own module — an accessories shop that takes phones for repair keeps it; the provider switches it off otherwise); words about the device in hand ("your fingerprint stays on this phone", a printer's "phone / tablet"); two barcode hints that say "phone or item".

**Consequences**: a new screen or text about phones asks `useTrade()` and is hidden or worded for items when `devices` is false; `e2e/accessories-only.spec.ts` walks twenty screens of such a shop and fails on a phone word.

## ADR-161 · 2026-12-02 · Accepted · The slip of a return, 80 mm and A4
**Context**: the owner's Return mock-up ends with a printable voucher, and a return had no paper at all — nothing to hand to the buyer who brought a phone back or to the seller it went back to. Left out of ADR-158 until the owner asked for it.

**Decision** (no migration, nothing stored):
- **`returns/slip.py`**, `GET /returns/{id}/receipt?format=thermal|a4&lang=`: the shop's own header and footer (`profile.header_html / footer_html`), "Sale return" / "Purchase return", the return number, date, the bill it is against, the person, each item with its IMEI and price, the value, cash handed back / got back with its account, the cut, what went on the khata, the khata right after this return (the ledger up to the return's own posting), the reason, the condition, who entered it. A deleted return prints "DELETED". The A4 page has two signature lines.
- It follows the shop's language unless `?lang=` says otherwise; money through `profile.money`; the 80 mm slip ends with `THERMAL_INK`, the A4 page with `PRINT_SAFE`.
- **Cost**: a return to a seller is at the shop's cost, so its amounts and the khata print only for a login with `VIEW_COST`; without it the slip lists the items only. A dealer's khata goes through `access.party_balance`. The address was already under the old-bill rule of `access._BILL`.
- **App**: `ReturnSlip.tsx` (the server's page through `openPrintable`) — on the done screen of a buyer's return; on a new done pane of the return-to-seller sheet (the sheet used to close at once; it now shows "Returned to the seller", the slip and Done); in the returns report's sheet; on each row of the two return lists.

**Limits**: one layout, not a choice of designs like the sale bill (ADR-150); no QR or barcode on it.

**Consequences**: a new fact about a return that should print is added in `slip.page`, once, for both sizes.

## ADR-160 · 2026-12-02 · Accepted · Two return lists with filters, the khata and a file
**Context** (shopkeepers, through the owner): the sale returns and the purchase returns should each have their own list with every filter — customer, dealer, dates, brand, model — and the account side: what was handed back, what went on the khata, with whom and for which item; and the ledger of each as a download, whole or as filtered, the way People & khata gives one.

**What existed**: the returns report (ADR-097) — both kinds on one screen as two tabs, its own dates, totals, why / who, every return in a sheet. No filter but the dates, no grouping by brand, model or person, no file.

**Decision** (no migration; the report and every posting are unchanged):
- **`returns/ledger.py`**: the report's rows of the period for one side, narrowed (person, dealers / customers, brand, model by its name key — ADR-125, a search over return no., bill no., name, phone, item, IMEI) and added up: returns, pieces, value, handed back / got back, cut, went to the khata; **by brand → model** (pieces, value); **by person** with those figures and the **balance now** (`access.party_balance`, ADR-146). The filters' choices are what the period holds.
- A filter keeps **whole returns** (a return is in when one of its items matches), so a return's own money — handed back, cut, khata — is never split between items.
- `GET /returns/ledger?side=sale|purchase&…` and `GET /returns/ledger/sheet?format=pdf|xlsx|csv&…` (the same list through `_file`, so it has the report look and the reader's column choices; one line per item, a return's money on its first line, a total line). The bought side needs `VIEW_COST`; without the sale-history capability the list starts today (`access.since`); both addresses are in `access._RULES`.
- **App**: `ReturnsLedger.tsx` at `/returns/sale` and `/returns/purchase` — period, search, dealers / customers, person / brand / model, the tiles, three views (List, Brand & model, People), the download. Reached from the Return screen (a button per kind) and the Reports list (`saleReturns`, `purchaseReturns`). `/returns` (the report with its detail sheet, undo and correction) stays.

**Limits**: "went to the khata" is the part of a return not settled in cash; the balance shown is the person's whole khata now, not only returns. An item with no model (a counted accessory) is grouped under its own name.

**Consequences**: a new figure about returns is added in `report.report` and shows in both; a new filter is a line in `ledger.keep`.

## ADR-159 · 2026-12-02 · Accepted · A receipt for every fee payment in two sizes; the provider corrects a login number
**Context** (owner): shopkeepers ask for an invoice when the provider enters their payment himself, and the control room had no way to print one; it should come as an 80 mm slip and as an A4 page. A shop was opened with a wrong number and the provider could not correct it. On a phone's page "Return to the seller" was under More.

**Decision** (no migration):
- **One receipt page**, `plan/receipt.py`, for an approved `fee_payments` row: `?format=a4` (default) or `thermal` (72 mm, ends with `THERMAL_INK`), `?lang=`. The shop's own `GET /plan/receipts/{id}` now uses it, and `GET /admin/fee-payments/{id}/receipt` gives the provider the same page for any shop. It shows what the row holds (shop, package, amount, how paid, reference, date, months, paid until, the part against unpaid fee) and works nothing out. A payment still waiting has no receipt.
- **App**: `FeeReceipt.tsx` — the receipt number with "A4" and "80 mm" — on every approved payment: in the control room right after a payment is recorded (both forms) and on each line of the payments lists, and on the shop's Software fees page.
- **Login number**: `POST /admin/shops/{id}/owner-phone` (`access.set_phone`) changes the owner's number, or one user's by id. Only the number changes — password, PIN, shop and data stay; a number another login uses is refused (`phone_taken`); the change is in the shop's audit log with the old and new number. The form sits under the owner's password in the shop sheet.
- **A phone's page**: "Return to the seller" joins the main buttons (`DeviceEasyView.MAIN`), and both return buttons carry the return colour and icon.

**Not done**: the receipt carries no provider letterhead (name, NTN, address) — the billing settings hold only the bank and the support number; sessions already open on the old number are not ended (the login is the same person).

**Consequences**: a new place that lists fee payments shows `FeeReceipt`; a new print size for it is a branch in `plan/receipt.page`.

## ADR-158 · 2026-12-01 · Accepted · One Return screen for both kinds of return
**Context**: shopkeepers asked for two clear choices under Return — take back what was sold, or send back what was bought — because a shop sells to and buys from both customers and dealers. They want the bill, the item and the person's dealings on the same screen. The owner sent a mock-up (`chaudhary_mobiles_pos_return_f9_module.html`) and said shops already working must not be disturbed.

**What already existed**: both postings, their preview, undo, correction and the returns report (ADR-081, 097, 101, 102). What was missing was the door: "Return" (Home, F9, More) opened only the customer's return; the return to the seller could be reached only from inside a purchase bill.

**Decision** (no migration, no change to any posting):
- **`/returns/new` (`ReturnHub.tsx`)**: two cards — "Take back what I sold" and "Send back what I bought" — each with a line in the shopkeeper's words and what happens to stock and money. Under them a search (IMEI, scan, bill number, model, name), Everyone / Dealers / Customers, and the list. Picking a line shows its bill (sold / bought for, paid, still due, IMEI, barcode, Open the bill) and the person's khata (balance, latest entries, Open the full khata).
- **It posts nothing.** "Take this back" opens the live return form on that line (`/return/new?invoice=&line=`); "Send this back to the seller" opens the purchase bill's own return sheet on that line (`/purchases/{id}?return=1&line=`). The money, the cut, the reason and the server's preview stay where they were — one copy of each.
- **`GET /returns/candidates?mode=sale|purchase&q=&who=`** (`returns/candidates.py`, read-only): sale-bill lines not yet returned; purchase-bill lines not yet returned whose phone is in the shop (in stock or faulty). It decides nothing — the posting and its preview do.
- **Who sees what**: the sold side for anyone who may sell; the bought side shows costs, so it needs `VIEW_COST` (a salesman sees one card, and the server refuses the other).
- Home's Return tile, F9, More → Return and the bills centre's "Return" now open this screen with the sold side chosen, so the old first step (find the sold phone) is still the first thing on screen. Every deep link to `/return/new` (a phone's page, a bill, the returns report's correction) is unchanged.

**From the mock-up, not built**: a printed return voucher (80 mm / A4) — no return slip exists yet; the "today's returns" tab (the Returns list is one tap away); a second settlement form (the live forms already do cash, an account, the khata and the cut); two languages on one screen (one language at a time is the rule).

**Consequences**: a new way to start a return goes on this screen, never a second return form.

## ADR-157 · 2026-11-30 · Accepted · A shopkeeper opens his own shop with a free trial

- **Context:** the owner: could a shopkeeper make his own shop and use it free for a week? Until now only the provider opened shops (owner 2026-10-26); a visitor sent a request and waited. The sign-up page and route existed, closed by `PUBLIC_SIGNUP` (on only in dev / tests), and a shop made there had no expiry at all.
- **Decision:**
  - **A switch of its own, `SELF_SIGNUP`** (off by default). `PUBLIC_SIGNUP` stays what it was — throwaway shops without a trial for dev and tests — so no test and no existing shop changes.
  - **The trial** (`auth/selfsignup.py`): plan `trial`, ending after the provider's trial days (control room → Pricing; the default is now 7), with no days of grace. After it the ordinary soft-lock and fee screens apply; the first approved fee gives the usual grace back. The shop keeps `organisations.signup_source` — the channel its owner came from (ADR-156), which also marks it as self-opened.
  - **Against abuse:** a mobile number has one shop ever (so one trial); with `SIGNUP_OTP` the number is proved by a code first (the existing flow); one address opens at most `SELF_SIGNUP_PER_IP` (3) shops a day and everyone together `SELF_SIGNUP_DAILY` (50) — past that the page says "message us on WhatsApp"; the provider gets a message for every shop (`trial_signup_admin`) and sees "Opened by its owner · <source>" on it.
  - **On the site, only when the switch is on** (`public/info.self_signup`): the landing page's first button and a card above the request form go to `/signup`, the login page offers it, the sign-up page says "N days free, nothing to pay now". The request form stays for those who want it opened for them. Inside a trial shop the bar says "Free trial: N days left".
  - **The provider's numbers:** the Visitors card gains "Shops" per source.
- **Limits, said plainly:** without `SIGNUP_OTP` a number is not proved, so a person with several SIMs — or anyone typing numbers that are not theirs — can take several trials; the address limit is kept in memory (it resets when the server restarts) and reads the address the proxy reports. WhatsApp codes need Meta's Cloud API set up on the server and Meta charges for each code message. A one-PC install never uses this (it has ADR-155).
- **Consequences:** migration `5c8e0a2d4f6b` (one nullable column); `tests/test_self_signup.py`; `e2e/self-signup.spec.ts` (skips itself on a server without the switch); compose passes the three new keys.

## ADR-156 · 2026-11-30 · Accepted · Which channel brings visitors: a count per public page and source, and the source on a shop request

- **Context:** marketing starts (docs/45). Nothing said which channel a visitor or a shop request came from, so a post or an ad could not be judged. The landing page already has the request form (`shop_requests`, 2026-10-29) — it only lacked the source.
- **Decision:**
  - **A daily count, nothing else** (`public/visits.py`, table `site_visits`: day, page, source, count). No visitor, address, device, cookie or id is stored, so there is nothing to consent to and nothing to leak. `POST /public/visit` adds one; a crawler (by its name) and a one-PC install are not counted.
  - **The app says the source** (`lib/visit.ts`): the link's `utm_source`, else the kind of site the visitor came from (facebook, google, chatgpt …), else `direct`. It is kept for the browser tab, a page is counted once per tab, and a logged-in user or the Android app is never counted.
  - **Only known pages and tidy names:** the page must be one of the public addresses (`visits.PAGES`, else "other"); a source is lower-case letters, digits, `_ . -` up to 40; a day takes at most 60 different sources, the rest land in "other" — a flood of made-up names cannot grow the table.
  - **A request carries its source and page** (`shop_requests.source`, `.landing`, both nullable; old requests keep NULL and are shown as "unknown").
  - **The provider reads it** in the control room: Business → "Visitors to the public pages" (7 / 30 / 90 days; visits and requests by source, visits by page — `GET /admin/visits`, the provider only), and each open request says where it came from.
- **What the numbers are not:** unique people (one person on two days is two visits; a private window counts again), or tamper-proof (anyone may send a count). They rank channels; they are not an audit. Shops opened per source is not shown — a request is opened into a shop by hand and the two are not linked beyond the request itself.
- **Consequences:** migration `4b7d9f1c3e5a` (additive, idempotent); `tests/test_site_visits.py`, `lib/visit.test.ts`, `e2e/visits.spec.ts`. A new public address is added to `visits.PAGES` and calls `countVisit`.

## ADR-155 · 2026-11-30 · Accepted · A new one-PC install runs 7 days, then waits for a key

- **Context:** ADR-154 found that a shop made on the Windows program had no expiry until its first key, so nothing made a new install ask for one. The owner: a trial of 7 days; no offline install is in use today (the shops run on the web and Android), so nothing running is affected.
- **Decision:** a shop made in local mode gets `plan_expires_at = now + LOCAL_TRIAL_DAYS` (default 7; 0 = no expiry, as before) and `grace_days = 0`, so the trial is exactly its days. After it the existing soft-lock applies unchanged: everything can be read, exported and backed up, nothing new is written, and More → Software fees (where the key is typed) stays open. The first key extends the plan by its months through the same `plan.redeem` and puts the grace back to the usual one. The reminders and the clock guard are the existing ones.
- **The notice (owner, same day):** the lock screen, the popup and the red bar are the existing ones (ADR-035); the reminder answer carries `offline` (the server's `LOCAL_MODE`) and on such an install they say "ask the provider for your key" and their button is "Enter the key", which opens More → Software fees on the key's box (`?key=1`). A website shop sees what it saw.
- **What it does not do:** a shop of the website gets no such trial (its plan is the provider's, as before); a one-PC database made before this keeps having no expiry; deleting the program's data folder starts a new shop with a new trial — an offline program cannot know better, and the shop loses its data doing it.
- **Consequences:** `tests/test_provider_console.py::test_a_new_one_pc_install_runs_its_trial_then_waits_for_a_key`; `test_local_mode_signup_is_chain_without_expiry` now pins the switched-off case.

## ADR-154 · 2026-11-30 · Accepted · The three links in one place; the Windows installer served by the site; a failing assistant call says so

- **Context:** the owner wants to launch the product: one place with the web, Android and offline (Windows) links to send to a client, and license keys for the offline program. An audit found the keys, the provider's console and the installer build all exist (ADR-039, `docs/15`), but (1) the installer was only a GitHub Actions artifact — no address to send; (2) the control room showed only the Android link; (3) a call to Claude that failed (the local key was refused with 401) came back as a bare server error.
- **Decision:**
  - **The installer is part of a release.** `deploy.yml` calls `windows.yml` beside the Android build and copies `MobileShop-Setup-*.exe` into the web image as `/MobileShop-Setup.exe` (Caddy serves it as a download, 404 when a release had none). A failed Windows build never stops the site's deploy, exactly like the APK. `windows.yml` no longer runs by itself on a push to `main` (the release calls it); a run by hand stays.
  - **One card, three links** (`AppLinkCard.tsx` in the control room): web, Android app, Windows program — each with open / download, WhatsApp and copy, and "all three" as one message. The card asks the site whether the two files are there and says so when one is not, instead of handing out a dead link.
  - **The assistant** (`ai.service._Guard`): a refused key is `ai_key_invalid`, any other failure of the call (busy, no credit, no internet on a one-PC install) is `ai_busy` — both 503 with a plain message; the cause goes to the server's log only. A failed call is not counted against the day's limit.
- **Not done here — decided the same day, see ADR-155:** a newly installed Windows program has no expiry until its first key is typed in (`auth.service`: local mode → plan "chain", pinned by `test_local_mode_signup_is_chain_without_expiry`). So a key extends a paid period, but nothing makes a fresh install ask for one. A trial length and what happens to installs already running are the owner's to decide.
- **Not known:** the release with the Windows job has not run yet — the first one shows how long it adds and how big the web image becomes. The assistant was not run against the real Claude API: the key in the local `backend/.env` is refused.
- **Consequences:** `tests/test_ai.py::test_a_failing_claude_call_is_a_plain_message`; `e2e/admin.spec.ts` (the three links).

## ADR-153 · 2026-11-30 · Accepted · The Android app: an update notice, and the places that only worked in a browser

- **Context:** the owner asked whether every feature of the website is in the Android app, because shopkeepers want to use the app. The app is the same React build inside an APK (ADR-004), so every screen is there — but (1) the APK carries its build and never updates itself, with nothing telling the user a newer one exists, so a phone stays on the day it was installed; (2) a few places used browser-only ways that an Android WebView does not do; (3) nothing has been run on a real phone by the developer.
- **Decision:**
  - **A build mark and an update notice.** `vite.config.ts` hashes the app's sources (`src/`, `index.html`, `package.json`, line ends evened out) into a 12-character mark, compiled in as `__APP_BUILD__` and published by the site as `/version.json`. The APK and the site built from one commit carry the same mark whatever machine built them (checked: a web build and a `--mode native` build gave the same mark); no CI file was changed. In the Android app only, `UpdateNotice` asks the site for its mark on opening and on coming to the front (at most every 10 minutes); when it is another one, a card offers "Update" (opens `/app.apk` in the phone's browser) or "Later". Nothing is forced. More shows "Version <mark>".
  - **The cash book as a server report** (`GET /exports/cash-book`, made with `_file`): the Cash & bank screen built its own CSV with `a.download` and printed with `window.print()` — neither works in the app. It now uses `DownloadButton` like every report (PDF, Excel, CSV, print, share), which also brings the wait screen, the column choices and the staff / PIN rules. Owner / manager only, as the book is (ADR-142).
  - **Outside links** (`lib/open.openExternal`): WhatsApp, the PTA site and message links open through the phone's own handler in the app, a new tab in a browser — ten places that called `window.open` directly.
  - **The exchange's "Check now"**: it opened the phone's check in another window so the exchange stays filled. The app has one window: there the exchange is put aside in the tab's storage (30 minutes) and restored when the user comes back.
- **What was already there and is unchanged:** a print page opens in Chrome with its print window (`openInChrome`, owner 2026-10-28); PDF / Excel / CSV are saved to the phone's Documents or sent through its share sheet (`lib/share.ts`); fingerprint login uses the phone's own (`lib/fingerprint.ts`); the app opens offline because its files are in the APK, and a document made offline waits in `lib/offline.ts`.
- **Not done / not known:** none of this was run on a phone — `docs/44-ANDROID-APP-TEST.md` is the test for the owner. Printing stays in Chrome (the app cannot talk to a printer, ADR-119); in-app printing would need native Android code that cannot be built or tried here. An app installed before this release has no notice and must be updated once by hand. The provider's own CSV of software fees still uses `a.download` (the provider works in a browser). No iPhone app.
- **Consequences:** `tests/test_cash_book_export.py`, `lib/appVersion.test.ts`, `e2e/cash-bank.spec.ts` (the book through the Download sheet).

## ADR-152 · 2026-11-30 · Accepted · A wait screen while a file is made; a short message when something is done

- **Context:** shopkeepers: a tap on PDF does nothing they can see for several seconds, so they do not know it is working; and after an action — stock added, a payment taken — nothing tells them it went through.
- **Decision — the wait screen:** `lib/busy.ts` + `BusyOverlay.tsx`, mounted once at the app's root. Every maker of a file or print page runs inside `busy(...)` — `printPagePdf`, `fetchFile` (`lib/share.ts`), `downloadFile`, `openPrintable` (`lib/files.ts`) — so every Download / Share / Print in the app has it without its screen knowing. It says which step is running: getting the page, drawing it, "page 2 of 5" with a bar. It covers the page, so a second tap does not start the same file twice, and comes down when the maker ends, also when it fails. The ring turns by a transform, so it keeps turning while the page is being drawn (that drawing blocks the browser); the maker gives the screen a breath between steps (`paint`).
- **Decision — the message:** `lib/toast.ts` + `Toasts.tsx`. The API client (`lib/api.ts`) calls `announce(method, path)` after every write **the server accepted** — the one place that knows — and a table says what each write means ("Stock added", "Purchase saved. Stock added.", "Payment saved", "Deleted. It stays in the record as deleted.", "Settings saved" …); a write not in the table says "Saved" / "Deleted". A write that is not a finished piece of the user's work says nothing (`SILENT`: a preview, a scan check, a login or token, the PIN lock, a held cart, a file upload, a reminder). A document kept for later while offline says so ("Saved on this phone. It will be sent when the internet is back."). A screen never raises a message itself for work it has only sent.
- **How it sits on the screen:** bottom of the screen above the tab bar (bottom right on a laptop), three at most, gone after 3.6 s. `pointer-events: none` — it never takes a tap from the page. The words are drawn from the element's label by CSS (`attr(data-text)`), with `role="status"` and `aria-label`: so a message is not a second piece of text on a screen that already says "Purchase saved" itself.
- **Not done:** no sound and no phone notification — these are on-screen messages inside the app. Low-stock or "stock finished" alerts are not part of this (the owner's sentence was read as "when stock comes in"; say if an alert on stock running out is wanted). The wait screen cannot show a true percentage for the first steps (fetching, drawing), only for the pages. On the Android app a print page opens in Chrome, where the wait is Chrome's own.
- **Consequences:** `lib/toast.test.ts` (what says what, what stays silent), `e2e/busy-toasts.spec.ts`.

## ADR-151 · 2026-11-30 · Accepted · The price sticker in several designs; a QR picture that was cut off

- **Context:** the second half of the mock-up of ADR-150: five barcode sticker designs. The owner asked for them after the bill designs.
- **Decision:**
  - **Five designs beside the sticker as it always was** (`labels/designs.py`): standard (shop and date on top, the bars, the price below), grid (storage, PTA, condition and the code in a table), tag (centred, for small rolls), qr (a QR beside the bars — both carry the same code and find the phone), showcase (a dark top bar and a large price). "Classic" stays the default and its page is unchanged, byte for byte.
  - **A design only lays the sticker's parts out.** The same ticks decide what is printed (`want`), the bars are the same real code (the IMEI or the shop's own, ADR-106), and a price in code is the shop's own and only for a login that may see cost (ADR-117). A roll under 22 mm high keeps the compact sticker in every design. Phones and items both.
  - **Chosen where the sticker is printed** (`LabelSheet.tsx`, with the size and the ticks) and remembered with them — on the shop for the owner, on the device for everyone (ADR-119). `design=` on `/labels/devices` and `/labels/items`; an app that does not send it prints what it always printed.
  - **Different from the mock-up:** its QR was a pattern, not a QR, and its barcode a hand-made table — ours are `barcodes.codes.svg`. Its cost cipher (XABCDEFGHI) is not built in: the code is the shop's own word or pattern, as before.
- **Bug found and fixed on the way (live since ADR-052):** `barcodes.codes.svg("qr", …)` drew the QR at a fixed size (100–148 px) with no `viewBox`. In a smaller box its right and lower parts were cut off: the sale bill's QR sits in a 0.9 in (86 px) square, so a bill-number QR lost its edge and a QR of the bill's online link lost about a third and could not be scanned. It now carries its `viewBox` and scales whole into any box (the bill, the FBR QR, QR stickers).
- **Not done:** nothing was printed on a sticker printer — the designs were checked as pictures at 60 × 40, 50 × 30 and 38 × 25 mm with every tick on (a test fails when a line or the bars fall outside the sticker), and no scanner was pointed at them. A long model name is shortened with "…" on the grid and qr designs.
- **The classic sticker, crowded (added 2026-11-30, the owner's request):** with every tick on it printed the price over the details, and with both codes ticked the second code ran off the edge. Now the lines are counted (`service._LINE`): when they do not fit the name keeps one line (`data-tight="1"`), and when that is not enough the text is set a little smaller (`"2"`); the price with both codes puts the codes one above the other. A sticker whose lines fit — the usual one — is printed as before, with no marker. The browser test now also fails when two lines of text, or text and the bars, lie on each other.
- **Consequences:** `tests/test_label_designs.py` (9 tests, the QR's viewBox among them), `e2e/label-designs.spec.ts` (a picture of every design and size in `test-results/sticker-*.png`).

## ADR-150 · 2026-11-29 · Accepted · The sale bill in several designs

- **Context:** shopkeepers asked for a choice of invoice designs. The owner sent a mock-up ("15-design print & barcode studio": five A4 invoices, five 80 mm receipts, five barcode stickers) and asked for it to be built. The mock-up is not committed (it carries a shop's name and people).
- **Decision:**
  - **A design is only a look.** `sales.service.receipt_html` still works out everything a bill says — lines, tax by rate, an exchange's trade-in, installments, change, the FBR number, the bill's QR — and hands those pieces to `sales/designs.py`, which lays them out. No figure is computed twice and no design has its own totals; the rows under the items are the classic bill's own rows.
  - **"Classic" is the bill as it always was** and stays the default for every shop; its output is unchanged (the old receipt tests pass untouched, and `?design=classic` equals no parameter byte for byte).
  - **Six looks per paper**, chosen apart: A4 — classic, navy, minimal, tax (commercial), bilingual, inspection (hand-over sheet); 80 mm — classic, sharp, barcode, compact, bilingual, warranty (QR and shop's copy). Stored in `shops.print_prefs` as `design_a4` / `design_80` (no migration); `?design=` on the receipt route previews one. A save of the print ticks from a screen that does not know the designs keeps them (`profile.keep_designs`).
  - **Nothing is printed that the bill does not know.** The mock-up's made-up parts are not built: its QR was a pattern, not a QR (ours is `barcodes.codes.svg`, as are the bars of the barcode slip); its "FBR POS integrated", FBR reference, HS code column and "sales tax paid at import" lines are left out — the FBR block prints only for a bill that has an FBR number (ADR-050), tax numbers only from the shop's profile; its "14 / 14 PASS" inspection is an empty list of checks to tick by hand, because the software records no such check.
  - **80 mm designs are all black** (ADR-135): they end their style with `THERMAL_INK`, so the mock-up's inverted black strips became boxes and rules.
  - **Two languages on one bill** (the two "English + Urdu" designs) is an exception to the one-language rule, by the owner's own request for this feature: labels read "Total / کل رقم", both shop names and both sets of terms print. Every other design follows the shop's language as before.
  - **App:** Settings → "Bill design" (`BillDesignCard.tsx`): the designs per paper, "See" shows the server's own page of the shop's last bill in that design, a tap chooses. Nothing else in the app changed — every print and share of a sale bill asks the same address and gets the chosen look.
- **Not done:** the five barcode sticker designs of the mock-up (stickers stay the ADR-024 / ADR-106 page; say if they are wanted next). Other documents — payment receipt, repair slip, purchase, return, a phone's printed details — keep their look. A shop with no sale yet sees no preview. The designs were looked at as pictures on screen (one phone on the bill, English, and the two-language A4); they were not printed on paper, and long bills (many lines, tax by rate, an exchange, installments) were not looked at in each design, though they use the same rows.
- **Consequences:** `tests/test_bill_designs.py` (13 tests), `e2e/bill-designs.spec.ts` (a picture of every design in `test-results/bill-*.png`, none wider than its paper).

## ADR-149 · 2026-11-29 · Accepted · The security PIN can lock managers' logins too

- **Context:** the PIN (ADR-147) locked the owner's login only. The owner asked for the manager's login to be locked as well: a manager's login left open shows cost, profit, the khata and reports just like the owner's.
- **Decision:** a switch in Privacy & security, "Also lock managers' logins", off by default (stored beside the areas as `managers`). Off: as before, only the owner's login. On: a manager's login in that shop loses the same locked areas until the PIN is typed on that login (`privacy.service._governed`); the unlock is that user's own. A manager can type the PIN but manages nothing: no PIN change, no areas, no "Forgot the PIN?" — those stay the owner's. A salesman or technician is never under the PIN (ADR-146 is theirs).
- **Why a switch and not always:** shops already use the PIN; locking their managers by an update would hide things nobody chose to hide (the programme's rule: nothing changes until the owner turns it on). The owner asked for the lock, not for the default; say if it should be on for everyone.
- **Not done:** a separate PIN for managers — there is one PIN per shop, so a manager who is told it can also open the owner's login.
- **Consequences:** `tests/test_privacy_pin.py::test_managers_are_locked_only_when_the_owner_switches_it_on`; `e2e/privacy-pin.spec.ts` (second test).

## ADR-148 · 2026-11-29 · Accepted · Privacy & security, phases 3 and 4: the Settings pages behind the PIN, and a forgotten PIN

- **Context:** the last two phases of the owner's "Privacy & Security" brief. Ledger, Reports and downloads behind the PIN came with ADR-147 (an area is a set of capabilities); what was left: protecting the Settings page itself, and a way back in when the owner forgets the PIN, without SMS or e-mail.
- **Decision — the Settings area (phase 3):**
  - A new area `settings` = `MANAGE_SETTINGS` + `MANAGE_STAFF`. It is the one area that locks **changes as well as reading** (`privacy.service.WRITE_LOCKED`): otherwise a person at the owner's open login could switch the protection, or a staff member's switches (ADR-146), off. Staff is included for that reason.
  - Never behind the PIN (`ALWAYS_OPEN`): paying the software's fee and the plan (`/fees`, `/plan`) and the privacy routes themselves (they ask for the PIN in the body where it matters).
  - App: `/more/settings` and `/more/staff` are wrapped in `PinGate`, which shows a locked note with the eye until the PIN is typed.
- **Decision — a forgotten PIN (phase 4):**
  - Table `pin_resets` (`3a6c8e0b2d4f`). The owner taps "Forgot the PIN?" in the PIN box → `POST /privacy/forgot` makes one open request per shop.
  - The provider's control room lists the open requests (shop, owner, phone, time — nothing of the PIN) at `GET /admin/pin-resets`. The provider checks who is asking outside the app (a call, WhatsApp) and approves or rejects (`POST /admin/pin-resets/{id}/approve|reject`).
  - Approving makes a one-time 8-digit code, shown to the provider once and kept only as a bcrypt hash, good for 30 minutes. The owner types the code and a new PIN together (`POST /privacy/reset`); the code works once. Wrong codes are counted with the wrong PINs (five → 5 minutes' wait). What the PIN locks stays as it was; older unlocks end (`pin_version`).
  - No external service is used. The provider cannot see or set a PIN — only allow the owner to set a new one.
  - Audit (`audit_log`, entity `privacy`, on the shop): `reset_requested` (the owner), `reset_approved` / `reset_rejected` (the provider's user id), `reset_code_wrong`, `reset_done`; with ADR-147's `pin_set`, `pin_changed`, `pin_removed`, `areas`, `unlock`, `pin_wrong`. Staff permission changes are the `user` / `update` rows of ADR-146.
- **Also fixed here:** the unlocked list of what the login may do is kept in memory only (`usePrivacy.openCaps`), never in the stored login — before this, a page reload while unlocked came back with the old list, asked the server for a locked page and opened the PIN box by itself.
- **Not done:** e-mail or WhatsApp delivery of the code (the brief's optional part) — the provider passes it on by hand. The request shows the phone of the login that asked, which the provider should compare with the number on record. A manager's login is still not locked (the owner has not asked for it). The reading of the shop's settings that every screen needs (`GET /shops/current`) is not locked — only the Settings and Staff pages and their changes.
- **Consequences:** `tests/test_privacy_pin.py` (the settings area, the whole reset, rejection, an expired code); `e2e/privacy-pin.spec.ts` (page lock, forgot → the control room approves → code → new PIN).

## ADR-147 · 2026-11-29 · Accepted · Privacy & security, phase 2: the owner's security PIN

- **Context:** the owner's login is sometimes left open at the counter and a salesman uses it. Phase 2 of the "Privacy & Security" brief: an optional PIN that hides chosen areas on the owner's login until it is typed.
- **Decision:**
  - **An area is a set of capabilities.** `privacy.service.AREAS` maps profit, cost, earlier bills, dealers' balances, khata, reports and downloads to the capabilities of ADR-146. While locked, `privacy.locked_for` takes those away from the one request (`CurrentContext.locked`), and everything that already asks `ctx.can(...)` — the handlers' cost / profit rules, `core/access.gate`, the report columns — hides it as it does for a staff member. No second set of rules. So the brief's phase 3 items "protect Ledger / Reports" and "PIN for download / share" are already covered here; phase 3 keeps "protect the Settings page".
  - **Storage:** one new table `shop_privacy` (`2f5b7d9e1a3c`), a row only for a shop that set a PIN: the bcrypt hash (`hash_pin`, never the PIN), the areas, the minutes one unlock lasts, the wrong tries, `locked_until`, `pin_version`. No row — every existing shop — means nothing is locked and the request does one primary-key lookup, for an owner's GET only.
  - **Who:** the lock applies to an owner's login in that shop and only an owner can unlock. Staff are governed by their own switches (ADR-146) and cannot unlock with any PIN. (Decided as the brief says; the owner was asked whether managers' logins should lock too and has not answered.)
  - **Reading only:** only GET requests are locked. Selling, buying, taking money and every other write go on as the role allows; a customer's own slip is never locked (ADR-146).
  - **Unlock:** `POST /privacy/unlock` with the right PIN returns a signed token (`typ = unlock`) tied to the user, the shop and `pin_version`, lasting the owner's choice (1–30 minutes, default 5). The app keeps it in memory only (`lib/privacy.ts`) and sends it as `X-Unlock`; time up, "Lock now", logout or a page reload ends it; each tab has its own. One unlock opens every locked area. A changed or removed PIN raises `pin_version`, so older unlocks stop at once. A link made for the Android app while unlocked carries the unlock (`unl` in the link token).
  - **Wrong tries:** counted in the row; the fifth closes the PIN for 5 minutes (429), also for the right PIN. Every wrong try, every unlock and every change (PIN set / changed / removed, areas) is an `audit_log` row with entity `privacy`; the PIN is never written anywhere but its hash.
  - **Changing things needs the PIN:** changing the PIN needs the current one; saving the areas or removing the PIN needs the PIN. Removing the PIN clears the areas.
  - **App:** `/me` gives `caps` without what is locked and `locked` (what the lock holds back), so `useCan` hides and `useLocked` shows a masked value with an eye (`Masked`). A refused request with code `locked` opens the PIN box and leaves the screen's own state alone. A small chip under the shop's name shows Locked / the time left with "Lock now". While unlocked nothing is written to the phone's kept copy (`shouldDehydrateQuery`), and closing the lock drops what was loaded.
  - **Also:** the khata statement sheet's own print page (`/parties/{id}/khata-report`) is now a download for both the staff switch and the PIN (the owner's request, 2026-11-29).
- **Not done:** "protect the Settings page" (phase 3); Forgot PIN through the provider (phase 4) — until then a forgotten PIN is cleared only by the provider on the database. The eye is shown on the dashboard's profit, a person's closed khata and the download buttons; other locked places are simply absent and open after the chip or a refused request asks for the PIN. A payment's answer still carries the person's balance after it (ADR-146). The provider looking into a customer shop as an owner is locked like the owner.
- **Consequences:** `tests/test_privacy_pin.py` (default, locked areas and one unlock, expiry and PIN change / removal, wrong tries in the database and the audit log, staff, links); `e2e/privacy-pin.spec.ts`.

## ADR-146 · 2026-11-29 · Accepted · Privacy & security, phase 1: the owner's switches for one staff member

- **Context:** the owner's brief "Privacy & Security" (2026-11-27) asks for per-staff permissions (cost, profit, sale price history, dealer totals, ledger, reports, download / share) and, in later phases, an owner PIN that locks areas, with a reset through the provider. The brief was written for another codebase: here a salesman has never seen cost or profit (`Cap.VIEW_COST`, checked in the handlers) and reports are behind `REPORTS_ALL`, the live database is Postgres with Alembic, and one function already decides every such question: `CurrentContext.can()`.
- **Decision (phase 1):**
  - **Storage:** one nullable JSON column `users.access` (`1e4a6c8f0b2d`), holding only the switches that are off (`{"can_export_share": false}`). NULL — every existing user and every new one — means "what the role allows", exactly as before. Decided with the owner: existing and new staff keep today's behaviour; nothing is hidden until the owner switches it off.
  - **One answer:** `core/permissions.caps_of(role, access)` is the role's capabilities less what was switched off; `ctx.can()` uses it, so every existing cost / profit / report rule follows without being touched. Five new capabilities (`VIEW_PROFIT`, `VIEW_SALE_HISTORY`, `VIEW_DEALER_TOTALS`, `VIEW_LEDGER`, `EXPORT`) are given to every role that could do those things before.
  - **A switch only takes away.** `VIEW_COST` also guards owner / manager work (bulk import, branch transfers, opening stock, the cash book), so it is not handed to a salesman by a tick; the cost and profit switches are offered for a manager only (`flags_for`). The owner is never restricted.
  - **One gate** (`core/access.gate`, called from `tenancy.get_current_context`): for a login with a switch off it refuses the GET addresses that capability covers — downloads and print pages, khata / statements / the books, reports, a dealer's own pages, a bill older than today. It returns at once for a login without switches, so a shop that never uses them runs the old code path. Refusal: 403 `switched_off`, in both languages.
  - **Download / share:** a report or list. A customer's own document of one deal (receipt, payment receipt, repair slip, declaration, a phone's printed details, stickers) is never refused.
  - **Sale price history:** without it the bill lists hold today's bills only (`access.since` / `todays`) and an older bill or its slip is not opened; a phone's history shows no amounts of earlier days. Today's work — the sale, its slip, a return of today's sale — goes on.
  - **Dealer totals:** a dealer's (supplier / other shop) balance is not sent (`PartyOut.balance` may now be null) and that person's khata pages are refused; customers are untouched.
  - **Profit** (a manager who keeps cost): the profit pages are refused (the Shop Audit, profit & loss, business overview, best sellers, the unit ledger sheet, the day's download), the home and day figures come without profit (`access.no_profit`), and every `_file` / `a4` report leaves its profit columns out (`options.PROFITY`, set by the gate through a per-request holder because the gate runs on another thread). Decided with the owner: where cost and sale price stand side by side (a bill line, the bills pages) the profit is their difference and is not hidden.
  - **App:** `useCan(cap)` / `canDo` read the server's list on `/me` (`user.caps`); a login stored before the list existed answers by role as before. `lib/me.ts` refreshes `/me` when the app opens or comes to the front. The staff sheet shows the switches the server lists for the role (`flags`).
- **Not done in phase 1:** the owner PIN, the unlock token, the area toggles (phase 2); locking Ledger / Reports / Settings and exports behind the PIN (phase 3); Forgot PIN through the provider and its audit trail (phase 4). The switches cannot give a salesman cost or profit. A payment's answer still carries the person's balance after it, also for a dealer. On the bills pages a manager without profit still sees each line's profit beside its cost (see above). Screens that offer a download outside `DownloadButton` show the server's refusal when tapped instead of hiding the button (the two bills pages hide it).
- **Consequences:** `tests/test_user_access.py` — the old capability matrix unchanged, a switch only takes away, an untouched login opens everything it did, each switch, and the migration on a database that already has users (upgrade, second run, downgrade).

## ADR-145 · 2026-11-27 · Accepted · A live clock, the day's work first in the side panel, reports for the accountant

- **Context:** the owner asked for a live clock in the software, for the side panel's quick actions to come first in this order — sell, purchase, People & khata, Sale & purchase, return, stock — and for reports to be more detailed and easier to read, because the accounts department, FBR and the CA read them closely.
- **Decision:**
  - **Clock** (`components/LiveClock.tsx`): the running time and the day and date under the shop's name in the header, on every screen and size. It is the device's clock; bills and reports keep the server's time. Latin digits in every language.
  - **Side panel** (`app/SidePanel.tsx`): the quick rows are in the owner's order, then the other jobs (udhaar khata, repairs, invoices, expenses). People & khata and Sale & purchase became quick rows; they left the shop tiles below. The rows are a little lower so all four designs still fit 1280×720. The home screen's tiles and the F-keys are unchanged.
  - **Reports** (every `_file` page, and the `a4.page` tables): the dates asked for in the title bar; the money and quantity columns added up as the table's last row and, for a single-table report, as figure cards (zero ones left out); a stored code word printed as words ("Partially paid"); a bill number, date or IMEI kept on one line and a heading never broken inside a word; "page / pages" at the foot when printed.
- **Rules:** a total is the sum of figures already in that report and is made by the server (`a4.totals`); rates, ages and a running balance beside debit / credit are never added up. Excel and CSV stay plain data (no total row), so the accountant's own sums are not doubled.
- **Not done:** no report gained new columns or a line-by-line (item-wise) version; the fixed-layout pages (ADR-144) are as they were; the page number is not in the app's own PDF, only when printed.
- **Consequences:** `tests/test_report_options.py` (totals, period, words), `e2e/counter-ux.spec.ts` (the order, the clock), `appearance.spec.ts` unchanged and passing.

## ADR-144 · 2026-11-26 · Accepted · One report look, the reader's choices on every report, a PDF of whole rows

- **Context:** shopkeepers complained that reports and ledgers are not well formatted or detailed, have no optional fields, cannot hide cost and profit, and that in the PDF some rows come out cut in half at the page end. The owner named the person's khata report (ADR-136) as the format they like and asked for it across the software, with every report shareable, downloadable and printable.
- **Found:** almost every report is made by one of two builders — `exports.router._file` (the single-table downloads and the bills-hub sheets) and `exports.a4.page` (overview, shop audit, repairs) — and offered by one component, `DownloadButton`. The PDF is drawn on the device from the server's page (`lib/share.printPagePdf`); it looked for a blank line of pixels to end a page on, and a table's side lines run through every row, so it never found one and cut where the page ended.
- **Decision:**
  - **One look** (`exports/frame.py`): the shop's own header as on its bills, a title bar with the period and when it was made, figure cards, bordered tables with a grey head, the shop's name and a signature line. `_printable` and `a4.page` both use it.
  - **The reader's choices on every report** (`exports/options.py`, a small ASGI middleware): `rcols=1` answers with the report's columns, `rhide=<numbers>` leaves columns out, `rnocost=1` leaves out every cost / profit column and figure. PDF, Excel and CSV all follow. `DownloadButton` shows them in its Download / Share sheet: "Hide cost and profit" (owner / manager) and "Choose the columns". Print is offered in both sheets.
  - **Whole rows:** `frame.PRINT_SAFE` (table head repeats; a row, card or heading is never split) is in every A4 report page, including the khata report, the unit ledger and the A4 bill. The app's PDF ends a page under a row / card or above a heading, read from the laid-out page (`pageStops`); the pixel search stays as the fallback.
- **Rules:** the choices only remove what the login was given — a report's own VIEW_COST rule is untouched and nothing here can add a column. The server leaves columns out; the app never edits a report. A new report made with `_file` or `a4.page` gets all of this by itself; a report page with its own style must end its `<style>` with `frame.PRINT_SAFE`.
- **Not done:** the pages with their own layout (stock sheet, tally sheet, the person's statement, the khata report, the unit ledger) keep their layout and their own options — "Choose the columns" says the columns are fixed there. No new filters were added to a report; each still takes its screen's filters. Screens with no download today (returns, cash book has its own CSV / print) were not given one. The table head is not repeated on later pages of the app's PDF (it is when printed).
- **Consequences:** `tests/test_report_options.py`, `e2e/report-options.spec.ts`. Strings `rep.*`. `test_exports` checks `<table` instead of `<table>`.

## ADR-143 · 2026-11-26 · Accepted · Shop Audit: sales & purchases by brand & model with every phone's trail (from the new product's file 22)

- **Context:** the owner asked for the audit module to be upgraded to what the new product's file 22 (the executive shop audit, `/new/audit` on `staging`) does. Compared with it, the live audit already had every section (overview, finance, sales & purchases, returns, people, udhaar, len-den, repairs, stock, products, bills, staff, security, the reports centre), the period presets with as-of, and each section's PDF / Excel. What file 22 adds is on the Sales & purchases tab: the phones themselves, by model, each with its trail.
- **Decision:**
  - **Sales & purchases gains a second view, "by brand & model"** (`?view=models`, `features/audit/TradeUnits.tsx`): each model with the server's totals (units, sales, cost, profit; for purchases: bought, sold, in the shop, money put in, profit so far) and picks (the highest-profit and the lowest-cost phone sold; the cheapest and the dearest buy), and every phone — a sold one: its bill, who it was bought from and at what cost, the buyer, the price, what the bill has been paid, the profit, the khata status; a bought one: its bill, supplier, cost, whether the bill is paid, where it is now (and to whom it went) and the profit if sold. A search (model, IMEI, supplier, buyer, bill). IMEIs open the phone, names the person, bill numbers the bill. The bills view is unchanged and stays the default.
  - **The books one tap from the audit** (owner / manager): Master ledger (`/reports/ledger`) and Accounts & trial balance (`/accounts`), on every audit screen.
  - The finance tab's remittance list shows the detail typed with a stand-alone remittance payment (currency, rate, sender) instead of PKR only.
  The server is the new product's, from `staging`: `shopaudit/units.py`, `GET /shop-audit/sales/units`, `/shop-audit/purchases/units` (read-only; the purchases one and every cost / profit figure need VIEW_COST), the remittance detail in `shopaudit/finance.py`, `tests/test_shopaudit_units.py`.
- **Rules kept (docs/17):** read-only, every figure the server's and traceable to its bill or phone; model totals equal the products audit's; returned lines are left out as there.
- **Not built:** the mock-up's profit eye across the whole audit (a salesman never receives cost; an owner hides nothing from himself on his own screen), its branch picker and the WhatsApp summary.
- **Consequences:** strings `autr.*`. `e2e/audit-trade-units.spec.ts`; the existing audit specs unchanged.

## ADR-142 · 2026-11-26 · Accepted · Cash & bank: figures, accounts as cards, the book on the page (from the new product's file 03)

- **Context:** the owner asked for Cash & bank to be upgraded to what the new product's file 03 (the treasury hub, `/new/more/cash` on `staging`) does. The live page had the accounts as a plain list, the below-zero hint, moving money with its list and undo, add / edit / delete, and the book as a bare list inside a sheet.
- **Decision** (`features/more/CashAccountsPage.tsx`, the live design system; no server change):
  - **four figures**: all the money, cash in hand, bank / online (each opens that book), this month's cash flow (in and out, moves between accounts left out — `GET /reports/cash-flow`);
  - **the accounts as cards** (kind, the counter's galla, account number, balance); tapping one chooses it;
  - **the chosen account's book on the page**: its name, opening balance and number of entries, the current balance; a search (note, kind, date, amount) and All / Money in / Money out / Transfers; each line with its kind, the amount and the balance after it, opening its bill;
  - **money in / out by hand**: money out is recorded as an **expense paid from this account** (its category); money in opens People & khata or the sale — there is no free cash entry (docs/38 §4);
  - **Export CSV** (the server's book rows written to a file) and **Print book** (the device's print window);
  - in Edit account, for an account below zero, **one tap fills the opening balance that brings it to zero**.
  Moving money, the list of moves with undo, add / edit / delete are unchanged.
- **Rules:** balances and book rows are the server's; the page adds the account balances together only for the three cards (as the new product does). The book, the cash flow, CSV and the manual entry are for owner / manager (the book API refuses others); a salesman sees the accounts only.
- **Consequences:** `CashAccount` gains `account_no` in the app's types (the API already sent it). Strings `cashx.*` (the new product's `ncash`). `e2e/cash-bank.spec.ts`; `transfer.spec.ts` and `edit-undo.spec.ts` unchanged.

## ADR-141 · 2026-11-26 · Accepted · Stock: four screens one tap apart, stock by dealer, the stock ledger (from the new product's file 23)

- **Context:** the owner asked for the stock module to be enhanced to what the new product's stock screen (mock-up 23, `/new/stock` on `staging`) does. Compared with it, the live stock already had: the kinds with their counts, the status tiles, the tick-box filters as removable chips, the column chooser (Fields), three views, sort, search and scan (`/stock`), and the summary by kind → brand → model (`/stock/summary`, ADR-131 / ADR-132). Missing: the stock by dealer / customer, the stock ledger, the worth at asking and what is owed to suppliers, and a way from one stock screen to the next.
- **Decision** (`features/stock/StockHub.tsx`, the live design system):
  - **`StockTabs`** on every stock screen: Summary · All items · By dealer & customer · Stock ledger;
  - on the summary, beside the worth at cost: the **worth at asking** and **still to pay suppliers** (which opens the dealer-wise screen);
  - **`/stock/people`** — each dealer or customer the stock came from: their kinds, brands and models, how many are still here and sold, the stock's cost, what was billed, their khata balance; opens their page on the Phones tab;
  - **`/stock/ledger`** — every piece in and out in a period (bought, sold, returned either way, branch moves, adjusted, used for parts) with its voucher, person, unit cost, the price and profit when sold, and the stock at cost after each line; figures for the period; filters by kind, movement, brand and dealer; a row opens its bill or the unit.
  The server is the new product's, from `staging`: `stockhub/` (`GET /stock-hub/overview`, `/models`, `/parties`, `/ledger`, read-only; the service was already here as a helper, the router is now registered), `tests/test_stock_hub.py`.
- **Rules:** every figure is the server's and a filter asks the server; cost, profit, billed and balances only for owner / manager (the server sends none of it to a salesman). ADR-131's rule for the summary stands — its own figures stay `reports.stock_summary`'s; the two new ones are the stock hub's and are shown apart.
- **Not built** (already there in another form, or decoration): the mock-up's own units screen (the live `/stock` list does it), category shares and totals over the shown rows, a reorder button per phone, a branch picker.
- **Consequences:** both screens are in the list of every report (`hub.r.stockPeople`, `stockLedger`). Strings `sth.*`. `e2e/stock-hub.spec.ts`.

## ADR-140 · 2026-11-26 · Accepted · A phone's page: expenses on the unit, its own ledger sheet, quick check (from the new product's file 20)

- **Context:** the owner asked for the item detail to be upgraded to what the new product's file 20 (item detail with ledger sheet, `/new/item/:id` on `staging`) does. The page keeps its look and ADR-114's rules (three views, a new fact is a line of the details table with its action and "?").
- **Decision:** the page gains:
  - **money spent on the unit after buying it** — a line of the details table ("Spent on this phone", with Add) and a card (bought for / added / true cost, each expense with its date and note). The server posts it: `unit_expense` — Dr stock (this unit), Cr the cash account picked; the unit's `cost_price` goes up; an immutable `cost_added` event. An expense typed by mistake is **deleted with a reason** (a reversing entry) while the unit is still the shop's. Costs a repair added (outside technician, lab) are listed with it, read-only;
  - **the unit's own ledger** — every rupee out on it and in, with the net after each line (bought, paid to seller, spent on it, sold, received, returns, transfers, price corrected), its totals, and the **ledger sheet**: the server's A4 page in English / Urdu, CSV, and a short summary to paste in WhatsApp;
  - **quick check (QC)** — the unit's faults as pass / issue per kind of device; a tap marks or clears a fault through the live `marked_faulty` / `faulty_cleared` events (no new state);
  - in "More": **Item ledger sheet** and a **WhatsApp offer** (the phone's name, details, warranty and asking price as a message);
  - the **margin** line of a sold unit counts what was spent on it (`true_margin`).
  The server piece is the new product's, from `staging`: `devices/expenses.py`, `units/ledger.py`, `device_money` (+ `ledger`, `costs`, `summary.added / net_cost / true_margin`), `POST /devices/{id}/expenses`, `/expenses/{group}/undo`, `GET /devices/{id}/ledger-sheet`, `EventType.COST_ADDED`, with `tests/test_item_ledger.py`, `test_unit_expenses.py`.
- **A change to live posting:** a purchase return of a unit that has added cost now also writes that added cost off (Cr stock, Dr cost of goods) so stock is left at zero for that unit — without it the expense would stay in inventory for a phone the shop no longer has. A unit with no expense returns exactly as before.
- **Rules:** expenses, the ledger and the sheet are cost — owner / manager only (the server refuses the others; `ledger` and `costs` are not sent to them). An expense is never edited: delete with a reason and enter it again. No expense on a unit that is sold, returned or transferred. The app adds up nothing.
- **Consequences:** `cost_price` is the true cost (purchase + what was spent); the purchase bill's own figure stays on the bill line. Strings `dled.*`, `stock.events.cost_added`, help `stock.unit.added` / `baseCost`. `e2e/device-ledger.spec.ts`.

## ADR-139 · 2026-11-26 · Accepted · Sale & purchase: one page in the side panel (from the new product's file 25)

- **Context:** the owner asked for the new product's sales & purchases screen (mock-up 25) in the live software, as its own entry in the side panel.
- **Decision:** a new page `/sale-purchase` (`features/trade/SalePurchasePage.tsx`), in the live design system, reached from the side panel's shop links, the More page (Records) and the list of every report (`hub.r.trade`). It has two sides:
  - **Sales** — six figures (total sales, cost of goods sold, received, udhaar, gross profit, loss on sales; received / udhaar / loss set the filter), five views: kinds & brands, models sold with each line's profit or loss, customers & dealers with their bills, the sale bills (several can be settled at once — one payment per bill), the full sales ledger;
  - **Purchases** (owner / manager) — five figures (total, paid, still to pay, the average buying cost of a unit, where the stock is now), the same five views with, on every line, where the unit is now (in shop / sold, to whom and on which bill / part sold for an item).
  Both have a search with Scan, the period, filters by kind of stock, deal, brand and payment mode, the cost eye, New sale / New purchase, and the ledger report (A4 in English or Urdu, Excel, CSV). Correct and delete reuse the invoices page's sheets, so they hand over to the live screens.
  The server is what ADR-137 already brought: `GET /bills-hub/sales`, `/bills-hub/purchases` and their `/sheet` (read-only). No server change.
- **Rules kept:** every figure is the server's and a filter asks the server; a bill is never edited in place or deleted from a list; the purchases side and all cost / profit only for owner / manager (the server refuses `/bills-hub/purchases` to a salesman, and the page shows no purchases side). Not built: "duplicate", "+ Add <brand>", bulk delete.
- **Consequences:** the side panel has nine shop links (it still fits a 1280×720 laptop in every design). `/sales` and `/purchases` (the plain lists) stay. Strings `stp.*` (`stp.s` / `stp.p` are the new product's `nsales` / `npsc`). `e2e/sale-purchase.spec.ts`.

## ADR-138 · 2026-11-26 · Accepted · A person's page: profile, actions, then one section at a time

- **Context:** a shopkeeper's complaint after ADR-136: the page of a person is confusing — the actions have to be searched for, the information is scattered (some at the top, some at the end), the person's details and the figures are not in one place. The page had grown into one long column of ten cards.
- **Decision:** the same content, in a fixed order that fits one screen, nothing removed:
  1. the **balance** (with the phones / other split and the kinds), as before;
  2. the **profile** — one card with everything about the person: phone with Copy, WhatsApp, CNIC, city, address, note, and the account's dates (opened, first and last dealing, the promised date with Change). The separate details card is gone;
  3. **"What do you want to do?"** — every action in one block: money received, money paid, then WhatsApp khata, full ledger report, money without a bill, old balance (the last two open the Len-den section at their card);
  4. **five sections as tabs** (`?tab=` in the address, sticky while scrolling): **Summary** (every figure in one place: their phones in shop / sold / returned, money by channel, profit, the whole journey), **Ledger** (the complete ledger with search, kind filter and Fix / Edit, and the account-ledger download), **Phones** (by brand and model with pay / receive, the stock & sales tracker, brand & model), **Len-den & old balance**, **Payments** (by channel, each with its receipt).
- **Consequences:** a new card about a person goes into the section it belongs to, never under the tabs as one more block; a new action goes into the actions block. A link that needs a section says so (`/parties/{id}?tab=lenden`). `KhataBook` takes `only` to show one pane. Tests that looked for a section on load now open its tab.

## ADR-137 · 2026-11-26 · Accepted · The invoices page is the shop's bills centre (from the new product's file 24)

- **Context:** the owner asked for the existing invoices module to do what the new product's bills screen (mock-up 24, `/new/invoices` on `staging`) does. The live screens keep their look and gain the functionality (the new product is paused, docs/43 §0 on `staging`).
- **Decision:** `/invoices` keeps what it had (search with Scan, the period, type and money chips, a tap on a bill opening its own page) and gains, in the live design system (`features/invoices/InvoiceHub.tsx`):
  - header buttons — **New bill** (a chooser of the live forms: sale, purchase, return, repair, exchange), the **bills ledger report** (the server's A4 page in English or Urdu, or Excel / CSV, profit hidden or shown) and the **profit eye**;
  - filters by **kind of stock** (mobile, laptop, watch, tablet, accessories) and **payment mode** (cash, bank, online, cheque, from abroad, udhaar), and Reset;
  - **five figures** — total sales, total purchases, still to get, still to pay (both set the filter when tapped), net sales profit;
  - **five views** — all bills, dealer-wise and customer-wise (each person's bills with billed / paid / left and their khata), **edited bills** (what was corrected and why), the **full ledger** (money in / out, what is left, profit);
  - on every bill: **View** (lines with IMEI, print in English or Urdu on 80 mm or A4, WhatsApp, open the bill, correct, return items, the repair stage, the phone's page, delete, history), **Settle** (the live `PaymentForm` already put against that bill), WhatsApp, correct, delete.
  The page now reads `GET /bills-hub/bills` (and `/bills/sheet`), the new product's server piece taken unchanged from `staging`: `billshub/`, `stockhub/service.py` (its helper; the stock-hub routes are not registered), `invoices.service.list_documents(per_kind=)`, `tests/test_bills_hub*.py`. `/bills-hub/sales` and `/purchases` come with it for the screens that will use them.
- **Rules kept:** a bill is never edited in place and never deleted from a list (ADR-090 / ADR-099): "correct" lists the live corrections (edit the whole bill = replace, change customer / dealer, what was paid, a phone's price, return items), "delete" goes to the bill's own page, which checks and asks for a reason. The mock-up's in-place edit form, "duplicate" and bulk delete are not built. Cost, purchases, still-to-pay and profit only for owner / manager (the server sends none of it to a salesman).
- **Consequences:** every figure on the page is the server's; the page filters by asking the server. Strings `ihub.*` (the same words as the new product's `nbill`). `e2e/invoices-hub.spec.ts`; the old `invoices.spec.ts` still passes.

## ADR-136 · 2026-11-26 · Accepted · A person's page carries the full khata (from the new product's file 21)

- **Context:** the shops asked for what the new product's party khata (mock-up 21, built at `/new/parties/:id` on `staging`) can do, in the software they run. The new product is paused (docs/43 §0 on `staging`); the live screens keep their look and gain the functionality.
- **Decision:** `PartyDetailPage` (a dealer, customer, other shop or repair lab — one page for every kind) keeps everything it had and gains, in the live design system (`features/parties/PartyKhataFull.tsx`):
  - the account's dates — opened, first and last dealing, the promised date of an open len-den with **Change** (`PATCH /payments/{id}/due-date` for each open entry) — and the phone with Copy;
  - **WhatsApp khata** (the server's balance and money either way in an editable message, `waNumber`) and the **full ledger report**: the server's A4 page (`GET /parties/{id}/khata-report`) previewed with presets, from / to, the sections ticked and profit hidden or shown; print, PDF / CSV (the live statement export), share, copy;
  - three cards: their phones **in the shop / sold / returned** with the dearest still here, the **money by channel**, the **profit from them** with hide (owner / manager);
  - the statement as a **book in four tabs** with a search and a kind filter: the complete ledger (kind, date and time, amount, running balance to get / to give, **Fix / Edit** on every line), the **stock & sales tracker** (each phone with its cost, sale and profit; sell now, return to dealer), **brand & model**, the **payment method log** (each channel, each payment with its receipt);
  - an entry can carry the **date** it really happened (`PaymentForm`, the API already took `date`).
  The server piece is the new product's, taken unchanged from `staging`: `units/khata.py`, `GET /parties/{id}/khata` and `/khata-report` (read-only; cost, paid-out and profit only with VIEW_COST), `tests/test_party_khata.py`.
- **Fix / Edit never edits a line in place** (ADR-090 / ADR-099): it opens the live correction for that kind — a sale: open, change the customer, delete; a purchase: open, change the dealer, what was paid, delete; a payment or len-den: print, delete with a reason (wrong amount or person = delete and enter again); an old balance: delete with a reason; a repair / return: its own screen. The mock-up's free "correct date / amount / move to another party" form is not built for that reason.
- **Not built:** the "A+ trusted partner" badge (sample decoration, no rule behind it); time of day on an entry (the server stamps it). What money was paid at the counter on a bill is counted as money (not goods) in the kind filter.
- **Consequences:** a new fact about a person's account is a line of `khata.party_khata` shown here — the app only searches and filters, it adds up nothing. Strings `pkh.*` (three languages, the same words as the new product's `nkf`). `e2e/party-khata-full.spec.ts`.

## ADR-135 · 2026-11-26 · Accepted · An 80 mm slip prints in full black

- **Context:** a shop (Phonecity) sent a photo of its 80 mm sale receipt: the bold lines printed, the light ones (the address, the phone's details line, the cashier, the amount in words) came out faint or not at all. Those lines are `<small>` in grey (`#555`), and a thermal head prints by heat — grey and thin strokes are dropped.
- **Decision:** one rule, `profile.THERMAL_INK`, ends the `<style>` of every 80 mm slip the server prints — the sale receipt, a phone's 80 mm details slip, the repair job sheet and a payment receipt: every text and line pure black (`!important`, so it wins over any grey), body text semi-bold (600), the small lines 10 px semi-bold, headings and totals 800. The A4 pages keep their look (grey stays readable on a laser / inkjet). The app still never talks to the printer (ADR-119).
- **Consequences:** a new 80 mm slip must add `THERMAL_INK` last in its style (`tests/test_thermal_ink.py`). Nothing about the content of the slips changed; a shop sees darker, slightly heavier text on the roll.

## ADR-131 · 2026-11-22 · Accepted · The stock summary opens with a card per kind of stock

**Context**: tapping Stock opened "What is my stock worth?" — one total and every brand together, with tablets, watches and laptops counted as "phones" and no accessories at all. The owner: show the kinds first, each with its figures (pieces, worth, brands, models), then that kind's brands and models as now, then the stock list.

**Decision**: three steps on the same address. `/stock/summary` shows a card for each kind the shop trades (mobiles / tablets / watches unless `no_mobiles`, laptops and accessories with their modules — `useTrade`, ADR-109); `?kind=<kind>` shows that kind only: its worth, its brands, their models, and a model opens `/stock?model_id=…&category=<kind>`. The accessories card opens them by their kind and a kind opens `/accessories?category=…`. A shop with one kind has no cards: it sees that kind at once, as before. The tally sheet and the item-wise sheet stay on the first screen.

**Figures**: all from `reports.stock_summary`, extended and not replaced — `kinds` (per type: count, value, brands, models; a model counted by brand + `name_key`, ADR-125) and `items` (items with pieces, pieces, value, low, finished, and the same by kind); `?category=` keeps `brands` / `count` / `value` to one type. Without the parameter the old keys say what they said (the download and the assistant's tool read them). Devices are valued as before (cost with `VIEW_COST`, asking otherwise); accessories the same way — pieces × average cost, or × sale price for a login without cost. The heading on the first screen is the sum of the cards shown, so it now includes accessories for a shop that keeps them; the Home tile's "Worth" is unchanged.

**Not changed**: no migration, nothing stored; the stock list, its filters and the items' screen; the download of the summary (devices by brand and model).

## ADR-130 · 2026-11-22 · Accepted · The stock screen shows the accessories with their details

**Context**: since ADR-123 "All stock" carried a box of accessories above the phones, but only three names with a count, and "See all" left the screen. The owner: a shopkeeper who taps Stock must see the accessories there, with their details.

**Decision**: the box (`ItemsInStock`) lists each item as the items' own screen does — name and variant, code, kind, brand, colour, what it fits, shelf, pieces, sale price, and "Low stock" / "Out of stock" on the row. The first ten are shown (or everything the search finds); "Show all N items" opens the rest in place and "Show fewer" folds it back. A row opens the item; "Open" still goes to the items' screen, where adding, editing, filters and reports live.

**Not changed**: it is the same list the items' screen reads (`GET /accessories`) — no new endpoint, no second count; the box is read-only; the cost is not shown here (the sale price only), so it needs no `VIEW_COST` rule; a shop without the accessories line still sees no box; the phones' list, filters and totals are untouched.

## ADR-129 · 2026-11-21 · Accepted · Four more colour sets: Material, Mac, Lime, Fintech

**Context**: the owner showed four sample screens from another project (a Google Material 3 style, a macOS style, a ride-app style in black and lime, a payments-dashboard style in slate and orange) and asked whether they can be added to Appearance. Appearance already has colour sets (`data-palette`: Modern, Professional, Navy, Colorful) made of the design tokens of `index.css`.

**Decision**
1. Four more sets — `material`, `mac`, `lime`, `fintech` — each a block of the same tokens for light, dark and "same as phone", with its own corners and font (Mac uses the device's own font). Only colours, corners and font were taken from the samples; no layout, no component, no logo.
2. **The names are descriptive, not brand names**: the app does not say Google, Apple, inDrive or Payoneer anywhere. They are other companies' trade marks and the software is sold to shops; "Material", "Mac", "Lime" and "Fintech" say what the look is.
3. **Lime** is the one that could not be copied as it is: lime on white cannot be read, and the app's main colour is used both as a button's background (white label) and as text on white. So lime is a background only — the hero's figures on black, the Sell tile, the highlight button — and links and buttons use a deep green.
4. A set a build does not know (an older app reading a newer choice, a hand-edited value) falls back to Modern (`PALETTES` in `lib/theme.ts`).

**Consequences**: no server change; the choice stays on the device as before. A new set is one entry of the table that generated these blocks plus its name in three languages; `theme.test.ts` checks every set has its three blocks and its names, `e2e/look-sets.spec.ts` checks each one's text contrast in light and dark.

## ADR-128 · 2026-11-21 · Accepted · The ID card check can be skipped wherever it stops the counter

**Context**: a shopkeeper doing an exchange got "This device cannot be sold until verification is complete" after tapping **Complete exchange**, with no way on. The skip ("I know this person") existed in the purchase and in the sale, and the server's exchange already took `override_reason` — but the exchange screen never offered it, the check's own page showed the skip to the owner / manager only (behind a typed reason), and the dashboard's "28 phones: ID card check pending" opened the whole stock list with no way to clear them.

**Decision**
1. **Exchange** (`ExchangeWizard`): when the phone going out has its check pending, the settle step shows it before the tap — **Check now** (opens the check in another window, so the exchange being filled is kept; the phone's state is read again) or **Skip and exchange (I know this person)**; **Complete exchange** stays grey until one is chosen. A phone marked as suspected stolen: the owner, with a reason, as in a sale. The old phone coming in: **Check later** or **Skip, I know this person**, as in a purchase.
2. **One list** (`/stock/id-pending`, `PendingChecksPage`): the dashboard's line opens the phones in stock whose check is pending or flagged. Each has **ID card check** and **Skip**; **Skip all N** asks once and skips every pending one.
3. **Everywhere the check is shown**: the check's own page has the one-tap skip for a pending phone, for anyone who can sell; the phone's page has **Skip** beside **ID card check** on its line (a line of the details table may carry a second job).
4. **Server**: `POST /api/v1/verification/skip-pending` (`reason`, optional `device_ids`) — all or none, one history line and one audit row per phone, shop-scoped; `GET /devices?id_pending=true` is the dashboard's own count as a list. The skip itself is `verification.service.skip_check` (no commit, no permission rule — the caller owns both).
5. **A fault closed on the way**: the sale used to skip through `override`, which commits. In an exchange that meant a skip followed by a failure further on (a refund too large) left the trade-in purchase saved without its sale. The sale now skips inside its own transaction; `test_skip_pending_checks.py` pins it.

**Not changed**: a skip is still a bypass, never a completed check — the Shop Audit counts it against the person who did it and its thresholds still flag a person who skips a lot; skipping 28 at once is 28 bypasses under one name. A flagged phone is never skipped in bulk and still needs the owner / manager with a reason. Who may skip is unchanged (anyone who can sell, as since the owner's "skip when you know the person").

**Consequences**: no migration. A new place that sells a device must offer the skip before the tap and send `override_reason`; never call `override` inside another transaction.

## ADR-127 · 2026-11-21 · Accepted · Items, phase D: a kind asks its own details; colour and size together

**Context**: phase D of docs/42 §5 — the product card asked every kind of thing the same optional fields under "More details" (a charger's watts sat beside a cover's phone model), and a variant could differ by one thing only (colour **or** size): a cable in two colours and two lengths had to be typed as labels.

**Decision**
1. **Details by kind** (`KIND_DETAILS` in `ItemForm.tsx`): a new item is asked, in the form itself, the one or two details that matter for its kind — charger: watts and connector; cable, earphones, mouse, keyboard, hub, adapter: connector; cover, glass, part, SIM tray: the phone it fits; power bank: capacity and watts; battery: fits and capacity; memory: capacity; watch: size. Each field is on the screen once: shown above when the kind asks for it, under "More details" otherwise. No new column and no new setting — these are the card's existing fields, moved. When editing an item the card is as it was.
2. **Colour and size together** (`BothPicker`, the fourth choice of "what the variants differ by"): tick the colours, tick the sizes or lengths (or write your own of either), and every pair is a variant — "Black · 2m" — with its own count; a pair is dropped by unticking its colour or its size. The server's `VariantIn` gained optional `color` and `size`, so each lands in its own field while the label carries both; the app sends this as `variant_by: other`.

**Not done**: sub-categories (a second level under the kind) — it needs a column and an agreed list, and the built-in list's finer kinds (Mouse, Keyboard, Hub …) already do part of that job; attributes the shop defines itself; fields by kind when editing.

**Consequences**: a new kind with its own details is one line in `KIND_DETAILS`. No migration.

## ADR-126 · 2026-11-21 · Accepted · Items, phase C: the four numbered steps for "New item" everywhere; the item page starts short

**Context**: phase C of docs/42 §5 — the short form existed only inside a purchase (ADR-121); "New item" on the items' own screen still showed the whole product card, and an item's page listed every lot and every movement at once.

**Decision**
1. **One form, two places** (`ItemForm`, creating): the same four numbered steps — what it is, what kind (one chip when it came from the built-in list), which colours or sizes, how many and the prices — on the items' screen as inside a purchase. Outside a purchase step 3 reads "Which colours or sizes do you keep?" and the pieces are what is on the shelf now (opening stock, with its cost, posted as before); inside a purchase they are what was bought and come in with the bill. The reorder level joins brand, fits and quality under "More details". Editing an item still shows its full card.
2. **The item's page**: the variant is in the header beside the kind; the lots show the first five and the history the first eight, each with "Show all N".

**Not done**: a picture for an item (the column exists; an upload needs the file store and a size rule — to be ordered); folding the details card.

**Nothing removed**: every field of the card is still there, under "More details"; the full lists are one tap away.

## ADR-125 · 2026-11-21 · Accepted · One model, one name: a model saved twice is counted, listed and offered as one

**Context**: a mobile shop (through the owner, with a screenshot of the stock summary): "iPhone 18 pro max" was on two lines — 5 phones and 1 phone — "ek brand model ka total piece ek bar hi aana chahiye, 6 piece". The summary grouped by `model_id`, and that shop has two records of the model.

**How two records can exist**: a shop's own model was checked only against the exact name (`lower(name) == lower(typed)`), so the same name with another spacing passed; and nothing in the database stops two shop-owned models of one name (the unique index of ADR-089 covers the built-in list only), so a save sent twice makes two. Which of these happened in that shop cannot be seen from here.

**Decision** — a model is its brand and its name, whatever the capitals and the spaces (`catalogue.service.name_key`); records are not rewritten, everything that reads them reads through the name:
1. **Counted on one line**: the stock summary (`reports.stock_summary`) and the Shop Audit's products by model (sold units and "in stock") group by brand + name key; the tally sheet and the stock sheet, which group by the written name, give rows of one model one spelling first (`tidy_model_names`).
2. **Opened as one list**: `GET /devices?model_id=` returns the phones of every record of that model (`same_model_ids`), so the summary's line opens all six.
3. **Offered once**: the model list for a brand shows one record per name — the built-in one if there is one, else the older — so new phones stop being split.
4. **Not made again**: creating a model whose name differs only in capitals or spacing is refused (`model_exists`); a new name is saved with tidy spacing.

**Not done**: merging the two records in the database (re-pointing the phones and removing one). It would rewrite rows of live shops for no visible gain once every list reads by name; it can be done later as an explicit provider action if wanted. A database-level unique rule for shop-owned models is not added because existing duplicates would make that migration fail.

**Consequences**: a new list that counts or filters by model must use `name_key` / `same_model_ids`, never the bare `model_id`. No migration.

## ADR-124 · 2026-11-21 · Accepted · Purchase, phase B: kind cards beside the search, a discount on one line, and what each line comes to and earns

**Context**: the owner (2026-11-21), after the Easy Mode audit (docs/42): "go ahead, phases start kar do — lekin search bhi rakho aur category ka card bhi." Phase B of docs/42 §5 was the rest of the purchase: selling price and expected profit on a line, a discount per line, freight.

**Found first**: freight / loading already exists — `purchases.extra_costs`, spread over the lines into the stock cost, on the screen under "Discount, bill no." (owner addendum 5). docs/42 had marked it missing; corrected there.

**Decision**
1. **Kind cards** (`KindCards.tsx`) under the purchase's item search: the usual twelve kinds as cards, the rest under "More kinds" — the shop's own kinds and the kinds of the built-in list (`GET /accessories/library/kinds`). A tap shows that kind only: the shop's items of that kind and the built-in lines of that kind (`library?kind=`, no typing needed), with the kind as one chip and "All kinds" to take it off. The search stays first and works with or without a card. The sixteen filter chips are no longer shown while buying (the cards do that job); the sale's picker is unchanged.
2. **A discount on one line** (`MiscLineIn.discount`, an amount): it comes off that line first; the bill's own discount is then spread over what is left of each line; the two together are the purchase's `discount`, so the total, the dealer's khata, each item's cost and the books are worked out by the same code as before. A line discount above the line's total is refused (`line_discount_too_big`). A purchase without one posts exactly the figures it did (tested). No migration — `discount_share` on the line already held a line's part of the discount.
3. **Under each item line on the bill** (`LineFoot`): "This line comes to", "Sells at … · earns … a piece" (or "loses", in red) from the item's selling price and the line's cost per piece after its discount, and "+ Discount on this line" folded until tapped. The selling price itself is changed on the item, not on the bill.

**Not done**: a discount on a phone's line (a phone's cost is typed as what was paid); the supplier's balance inside the picker; focus that moves from field to field; editing the selling price from the bill.

**Consequences**: when a purchase is opened for correction its line discounts come back as part of the bill's discount (same total); the line split is on the saved bill's lines.

## ADR-123 · 2026-11-21 · Accepted · An accessories shop's stock is its items; accessories inside "All stock"; no "where from" question; the Easy Mode audit

**Context**: the owner sent a full specification for an "Accessories Shop Purchase, Inventory & Sales Module" with the instruction to improve the **existing** module from the shopkeeper's side — find where he struggles, reorganise into an Easy Mode, remove nothing, build no parallel module, purchase first — and two complaints from the accessories shop: (1) "accessories stock mein nazar nahi aa rahi — search karte hue pata chala ke accessories to options mein hai; as an accessories shop hamara stock to yehi hai"; (2) "purchase par *From a dealer* aur *Buy a customer's phone* kyun nazar aa raha hai, hum to accessories par deal karte hain — *Add device* kyun aa raha hai".

**Found** (looked at as an accessories-only shop): the bottom tab opened the items (ADR-109), but `/stock` from anywhere else opened the phones' screen — IMEI search, "All stock 0", an empty list — with Accessories as one chip. In a shop with mobiles too, "All stock" listed only devices and its search did not find an item. The purchase's first step asked "Where is the stock coming from?" with a single card. "Buy a customer's phone" and "Add device" appear only while Mobiles is ticked for the shop — the complaining shop still has it ticked. The sale's first step said "Which phone?".

**Decision**
1. **`StockGate`** on the `/stock` route: a shop that trades no phones or laptops is sent to its items, with the query kept. Its items' screen is titled "Stock" and has no "All stock" chip.
2. **"All stock" includes the accessories** (`ItemsInStock`): above the phones, a block with the pieces in stock, low and finished, the first three items with their counts — or, when something is typed in the search box, the items that match (up to eight) — and the way to the whole list. Typing a phone's IMEI shows no empty box about items.
3. **Purchase**: without devices the source cards are not shown; the dealer is asked at once ("Which dealer did you buy from?"), the step is named "Which dealer?".
4. **Sale**: the first step is "What are you selling?" for a shop without mobiles.
5. **The audit** asked for by the brief is `docs/42-ACCESSORIES-EASY-MODE-AUDIT.md`: the complaints as seen, where a shopkeeper struggled screen by screen, the specification section by section against what exists, what this round built (ADR-118, 121, 122, 123) and the phases left for the owner to order.

**Not done here**: what docs/42 §5 lists (line discount, freight in stock cost, fields by kind, a permission per action, a category-cards step, the four-step form outside a purchase). Unticking Mobiles for the complaining shop is the provider's action.

**Nothing removed**: for a shop with phones the `/stock` screen, its chips, filters and cards are as they were, plus the accessories block; the item screens, the purchase's cards for a shop with devices and every route stay.

## ADR-122 · 2026-11-21 · Accepted · What a shop trades is three ticks for the provider; what is not in the package is shown locked with a WhatsApp request

**Context**: the owner (2026-11-21): when the super admin gives a shop accessories, that shop should see only the accessories side of purchase — mobiles and laptops hidden — with a line that they are not in its package and that it may contact the software company, with a WhatsApp link for the request. The same for a laptop shop and a mobile shop; any mix must be possible (mobiles only, laptops only, accessories only, mobiles + accessories, laptops + accessories, all three). Existing shops must not be disturbed.

**What existed** (ADR-108, ADR-109): the three lines are already derived from a shop's modules — mobiles unless `no_mobiles`, `laptops`, `accessories` — enforced on the server and followed by the app (`useTrade`). Every mix was already possible. Missing were: a plain way for the provider to choose (he had to know that "Without mobiles" is an inverse switch), any word to the shop about what it does not have, and one hole — a package bought on the fees page put `accessories` back, because it is part of every package.

**Decision**
1. **Provider**: "What does this shop trade?" — three ticks, Mobiles / Laptops / Accessories, above the module list in the shop sheet and in "Open a new shop" (`TradePicker`). They write the same module keys as before (no second business-type setting — ADR-109's rule); the first change turns "follow the plan" into a hand-picked list; the last ticked line cannot be unticked. The three keys leave the generic module list.
2. **Shop**: a line that is not ticked stays hidden as before, and now says so (`NotInPackage`): on the stock screen a dashed, locked chip per missing line that opens the note; on the purchase's "what was bought" step the note under the add buttons. The note: "Not in your package: …. To add it, contact the software company." and a WhatsApp button whose message is already written — the shop's name, the owner's number, the lines wanted — to the provider's number (`/public/info`, else the maker's).
3. **Nothing is switched on from the shop.** The button only writes a message; the provider ticks the line.
4. **A package order keeps the lines** (`order.apply`): a shop set up without accessories stays without them when it pays for a package (as `laptops` and `no_mobiles` already did). A shop that follows its plan gets the package as it comes.
5. The purchase's item button is now shown only with the accessories line (the server already refused it).

**For existing shops**: nothing is taken away. An ordinary mobile shop (mobiles + accessories) now sees one dashed "Laptops" chip on the stock screen and one note on the purchase step, because laptops are a line it does not have — this is the wish, and it is the only visible change for them. A shop with all three lines, and the provider's own login, see no note.

**Not done**: a request recorded in the software (it is a WhatsApp message, as the owner asked); prices per line on the fees page; hiding the note for staff who cannot buy a package (anyone may ask).

**Consequences**: a fourth line would be one more tick in `TradePicker`, one more entry in `modules.lines` / `useTrade` and `pkg.line.*`. `tests/test_business_lines.py` walks the mixes and the package order.

## ADR-121 · 2026-11-21 · Accepted · Buying an accessory as short as buying a phone; every kind of stock in sight on the stock screen

**Context**: the accessories shop (2026-11-21, through the owner): (1) "accessories ko add karna, mean purchase karna, easy nahi hai — form ki entry samajh hi nahi aati kya likhein, kaise start karein, jabke mobile ki bohat easy hai"; (2) "stock add karne ke baad option nahi hai ke accessories ka, laptop ka, watches ka, tablet ka stock kaise dekhein — only mobiles ka hai"; and: every kind should work like mobiles do — sale, purchase, reports, len-den — without disturbing what runs in the shops.

**What was found** (looked at as that shop, on a phone-sized screen):
- *Purchase.* Step 2 offered two buttons that read alike — "Add accessory / watch" (the stock items) and "+ Charger, cover or other item" (a typed line that never enters stock). The first opened a search with sixteen kind chips and, for a new shop, "Nothing found". A new item then meant a third screen with name, sixteen chips, price, reorder level, the variants box, brand, colour, fits and five quality chips before "Save and add" — and the pieces and cost were asked afterwards, back on the bill. The built-in list (ADR-118) appeared only once a name was typed inside that form.
- *Stock.* The type chips (All stock, Mobiles, Tablets, Smartwatches, Laptops, Accessories, Spare parts, Other) were one row that scrolled sideways: on a phone "Accessories" was out of sight. "All stock" counted and listed only devices ("0 phones"). The items' screen had no way back to tablets or watches. Nothing said how many of each kind the shop has.
- *Sale, reports, len-den.* A sale already takes devices of every type and items from one screen (item button, search, scan, the variant chip of ADR-118). The reports list (ADR-111) already carries the item reports beside the phone ones. Len-den and the khata are by person, not by kind of goods. Nothing was changed there.

**Decision**
1. **The search is the start** (`StockItemPicker`, buy mode): one box, "Type what you bought: name or code", one line of how-to for a shop that has nothing yet, the shop's own items, and under them the lines of the built-in list for the same words. The sixteen kind chips show only when the shop has more than eight items to filter. An item the shop keeps goes onto the bill in one tap, as before.
2. **A short form in four numbered steps** (`ItemForm`, compact = inside a purchase): 1 What is it? · 2 What kind of thing? (from the built-in list it is one chip with "Change") · 3 Which colours or sizes did you buy? — ticked, each with **Bought** pieces · 4 How many, and the prices — cost of one piece, selling price. Brand, fits, quality and the reorder level moved under "More details". "Save and add" puts every variant that has pieces onto the bill with its quantity and cost; nothing is typed again on the bill.
3. **Pieces bought are not opening stock.** Inside a purchase the items are made with zero stock and the pieces arrive with the bill (one batch, one posting, the dealer's khata) — `ItemForm` hands them to the purchase as `Bought`, it does not post them.
4. **The typed line stays** (shops use it), with one line under it: it is only written on the bill and does not go into stock. A shop that trades no devices gets the item button as the primary one.
5. **Stock screen**: the type chips wrap instead of scrolling, and each carries what is on hand (`stock-status` gained one read-only key, `by_kind`; items show their pieces). The same row sits on the items' screen (`value="items"`), so mobiles, tablets, watches, laptops and accessories are one tap from each other. Under the devices on "All stock" a card says how many accessory pieces are in stock, how many are low or finished, and opens them. The count line names the kind shown ("3 tablets", not "3 phones").

**Not done**: one merged list of devices and items on "All stock" (they are different things — units with an IMEI and counted pieces — with different columns and actions; a card and the chips join them instead); status cards (reserved, in repair …) for items; the same four-step form for "New item" on the items' own screen (that one keeps the full card, with opening stock).

**Nothing existing was removed**: button names, the full item form, the typed line, the old picker in a sale and every route are as they were; `accessories-only`, `items`, `item-params`, `accessories`, `stock-screen`, `laptops`, `old-dealings-bulk` and `labels` specs pass unchanged.

## ADR-120 · 2026-11-20 · Accepted · The FBR guide: what the shop brings, what it does, what we do — a public page in three languages

**Context**: the owner (2026-11-20): "FBR ke related bhi guide likh do — jo jo client ki taraf se humein chahiye FBR configure karne ke liye aur jo hum karenge, each step, taake layman bhi samajh jaye." Until now this lived in `docs/36` (research, for us) and in the "?" texts of the FBR card; nothing a shopkeeper or his tax adviser could be sent.

**Decision**
1. A page of the app, `/fbr-guide` (`FbrGuidePage.tsx`), open without a login, in English, Urdu and Roman Urdu, built like the printer guide (ADR-119): nine short sections — the short answer; what happens to a bill; **what we need from you** (NTN, STRN, the registered name / address / province, what the shop sells, the tax adviser's four confirmations, a token from IRIS) with an example for each and a red box of what is never asked for (the IRIS password; the token over WhatsApp); how the shop gets the token; **what we do, step by step** — eight steps, each tagged You / We / Together; what the shop sees afterwards; what to do when a bill waits or is turned down; what is not built yet; common questions.
2. A button "Open the FBR guide" at the top of the FBR card in Shop settings; the page is in the sitemap.
3. **Buttons are named as the app shows them in that language** (the Urdu guide says "بل FBR کو بھیجیں", not "Send bills to FBR") — one language at a time holds inside a guide too.
4. **It says what is not true yet**, because a client will act on it: the integration has never been run against a real FBR account (ADR-050's open items stand); sale returns are not sent as credit notes; POS integration (Tier-1, POS ID) is not built; repairs are provincial. And: it is not tax advice — rates, codes and who must issue digital invoices are the tax adviser's to confirm.
5. **The token is typed by the shop**, not sent to us — the guide puts that step on "You", in line with the card (write-only, never shown again).

**Not claimed**: the exact IRIS menu path for the token (it changes; the guide sends the reader to his adviser or FBR's helpline), a time to go live, or any fee.

**Consequences**: when the FBR card's labels, the open items of ADR-050 (returns, POS, a real sandbox run) or the list of what a shop must bring change, `fguide.*` changes in three languages in the same commit.

## ADR-119 · 2026-11-20 · Accepted · Printers in Shop settings (set up per device, with a test page) and a printer guide open to anyone

**Context**: the owner (2026-11-20): "shop setting mein printer connect ka option bhi daal do — Bluetooth ke sath USB ya Wi-Fi — sticker ke liye, 80 mm ke liye aur A4 wala bhi; aur jo printers ki guide banayi thi us ka button bhi shop setting mein … koi bhi person wo guide dekh sakta hai, easy to read, proper example ke sath taake lay man ko bhi samajh aaye." The guide of 2026-11-16 was a Roman-Urdu PDF in `docs/guides`, not reachable from the app.

**What "connect" can honestly mean here.** The app is a web page (and, on Android, the same page in a shell that prints through Chrome). It cannot pair with a printer or keep a connection to one: every print opens the phone's or computer's own print window and the printer is chosen there. Talking to a printer directly (Web Bluetooth / WebUSB with ESC/POS) would mean a second way of drawing every bill, sticker and report, would not work in most browsers, and was not built.

**Decision**
1. **Shop settings → Printers** (`PrintersCard.tsx`): three printers — sticker, receipt (80 mm), A4. For each the shop says how it is connected (USB cable / Wi-Fi-LAN / Bluetooth) and gets four numbered steps for *this kind of device* (computer or phone / tablet — guessed, changeable), a warning where that pair is known to be troublesome (a Bluetooth printer on Windows, a thermal printer over Wi-Fi from Android, OTG power), a **Test print**, and "Did it print right?" — Yes marks the printer Working with the date; No lists what to try.
2. **The test page is the server's** (`labels/printer_test.py`, `GET /labels/printer-test?kind=&size=`): a page of exactly that paper size (the sticker size chosen, an 80 mm slip, A4) with a frame along its edge, a millimetre ruler and a Code 128 barcode. Whole frame on the paper = the size is right; the scanner reads the barcode = stickers will scan. No shop data on it, nothing saved, any login of the shop.
3. **Kept on the device, not on the shop** (`localStorage`): a printer belongs to the phone or computer it is installed on; the counter laptop and the owner's phone set up their own. Nothing is written to the server, so no migration and no setting another shop could see.
4. **The printer guide** is a page of the app, `/printer-guide` (`PrinterGuidePage.tsx`), open without a login, in English, Urdu and Roman Urdu: the short answer, how printing works here, sticker sizes, the three ways to connect each with an example, phone or computer, setting it up in the software, what to do when it goes wrong, what to ask the seller. A button on the Printers card opens it; it is in the sitemap. It replaces the PDF as the place this is written.

**Honest limits**: the steps are general (Windows settings names, the RawBT app on Android) — no printer model was tested for this change; the facts come from the 2026-11-16 guide and the one shop's report of an MPT-II over RawBT. "Working" is the shopkeeper's own tick, not something the software can see. iPhone / iPad printing is described (AirPrint) but was not tried.

**Consequences**: a new kind of printed paper (e.g. a 58 mm receipt) is a `kind` in `printer_test.py`, a row in the card and its texts. Printer advice changes in `pguide.*` (three languages), not in a PDF.

## ADR-118 · 2026-11-20 · Accepted · A built-in list of accessories, and variants of one product (colour, length, size) as items of a group

**Context**: an accessories shop that sells in a shop and online (xcessorieshub.com, Lahore — 3,114 products, about 40% with variants, mobile + laptop + gadget accessories) asked for the software for its shop only (no WooCommerce sync, no courier / COD yet). Their two conditions: "accessories mein bohat cheezein built-in honi chahiyein — sirf search kar ke select kar ke stock mein add ho jayein", and "variants bhi built-in hon; built-in na hon to khud add kar sakein". docs/40 §4 already listed variants as the biggest gap; until now every colour was an unrelated item written by hand.

**Decision**
1. **A variant is an ordinary item.** Two nullable columns on `accessories` (migration `b4d6f8a0c2e4`): `variant_group` (which items are kinds of one product) and `variant` (this one's label: "Black", "2m"). Each variant keeps its own stock, batches, cost, SKU, barcode, price and sticker, so `stock.py`, purchases, sales, returns, transfers, reports and the books are untouched — they already work per item. Existing items keep NULL and stand alone.
2. **Made together, all or none.** `POST /accessories/with-variants` = the item card + `variant_by` (colour / size / other) + the variants (label, opening quantity, optional own price and cost). The server makes one item per variant by calling the existing `service.create` (now with `commit=False`) inside one transaction: SKU, barcode, opening stock and its posting exactly as for a single item. The label is also written to `color` or `size`, so the old filters and the duplicate warning keep working. A SKU / barcode typed for the product is dropped (it cannot belong to every variant).
3. **Added later.** `POST /accessories/{id}/variants` copies the item's card (never its stock or codes) into new variants; an item that stood alone becomes the first of its group, labelled by its colour or size. The same label twice is refused (`variant_exists`). `GET /accessories/{id}/variants` lists the kinds.
4. **The built-in list is data in code, not rows.** `seeds/accessory_library.py`: 185 kinds of product (chargers, cables, power banks, audio, watches, holders, memory, computer and laptop goods, networking, cameras, personal care, parts) written once and once per brand usual in Pakistan — 2,480 lines — each with its kind, what it is for, usual details (watts, connector, capacity) and usual variants. `accessories/library.py` searches it in memory (every word must match) and, from the same words, makes "Back Cover / Tempered Glass / Battery / LCD … for <model>" and "Laptop Charger / Battery / Keyboard / Screen for <laptop model>" on the fly from the catalogue's models. `GET /accessories/library?q=` is read-only; `have` says how many of the shop's items already carry that name. No table, no migration, no per-shop copy.
5. **In the app** (`ItemVariants.tsx`): the new-item form shows matching lines under the name ("From the built-in list"); a tap fills name, kind, brand, details and offers the usual variants. "Colours or sizes you keep": chips to tick, "Add your own", a count per variant. An item's page has "Kinds of this item" with the stock of each and "Add another colour or size". Lists and the sale / purchase picker show the variant as a chip; the search finds it.
6. **Laptop model names in the list.** ADR-108 hides laptop brands and models from a shop without the laptops module; the built-in list still offers "Laptop Charger for HP …" to an accessories shop, because that is what it sells. Only the name is used — no laptop device, brand or model becomes selectable.

**Not done (said to the shop as "later")**: WooCommerce sync; courier / COD; one screen that shows a product's variants as a grid with a combined total (they are separate rows with a chip); two attributes at once as a matrix (colour × length is written as a label, "Black 2m"); sub-categories; product pictures; quantity-tier prices (docs/40 §4).

**Honest limits of the list**: the lines are kinds of product per brand ("Anker 20W USB-C Charger"), not makers' model numbers, and were written from general knowledge of the market, not from a supplier's price list — the shop corrects the name before saving. It grows by adding lines to the seed file.

**Consequences**: anything that lists items may show `variant`; anything that makes items in bulk (Excel import) still makes single items. A change to `service.create` reaches variants too, since they are made by it.

## ADR-117 · 2026-11-20 · Accepted · The shop's own price code on stickers: signs for digits, lakh / thousand / hundred, prefix and postfix; for cost and for the asking price

**Context**: shopkeepers (2026-11-20): each shop has its own "price keywords" — 1 = A, 2 = B … 9 = I, 0 = Z, lakh L, thousand T, hundred H, something before and after — and wants to print the cost and the asking price on a sticker in it, with a setting of its own. Their example: 285,000 → `##BHEL@@` (## prefix, 285 = BHE, L because the price is in lakhs, @@ postfix). Until now a sticker had only the "cost code": the cost spelled with a 10-letter word (BLACKHORSE), no units, no affixes, cost only.

**Decision**
1. **The pattern** is `shops.price_code` (one nullable JSON column, migration `a3c5e7f9b1d2`): `digits` (ten signs for 0-9, one character each, all different), `lakh` / `thousand` / `hundred` (one character or empty, different from each other), `prefix` / `postfix` (up to 8 characters), `style`. `labels/pricecode.py` validates (`clean`) and encodes (`encode`). NULL = the shop keeps its code word; nothing changes for an existing shop.
2. **Three styles**, because the shopkeepers' own rule loses information:
   - `short` (the default, their example): the digits without the zeros at the end, then the sign of the price's size — 285,000 → BHE L, 45,000 → DE T, 950 → IE H. Short, but 2,500 and 25,000 read the same; the settings page says so.
   - `exact`: each part with its sign, as the price is spoken — 285,500 → B L · HE T · E H. Two different prices never share a code (tested).
   - `digits`: every digit, zeros too.
   A unit sign left empty falls to the next one down (no lakh sign → 285 thousand); with none, every digit is written.
3. **A unit may use a digit's sign.** Their example has 8 = H and hundred = H; refusing it would refuse the pattern they already use. It is allowed and the page says "Used for a digit and for a size too: H".
4. **On the sticker**: the existing tick `code` ("Cost in code") now prints in the pattern when the shop has one, else in the code word as before; a new tick `pcode` ("Asking price in code") prints the asking price the same way, beside or instead of the plain price. Both for phones and for items. An old app never asks for `pcode`, so its stickers do not change (ADR-106's rule).
5. **Who sees it**: a price in code gives the pattern away to anyone who also knows the price, and the pattern reads the cost off every sticker. So `pcode` and `code` are printed only with `VIEW_COST` (owner, manager), `GET /shops/current` blanks `price_code` for other logins, and the preview route needs `MANAGE_SETTINGS`. (The 10-letter word is still sent to every login as before — not changed here.)
6. **The app never encodes a price.** The settings card (`PriceCodeCard.tsx`) shows "How your prices will look" from `POST /labels/price-code/preview`, which runs the same `encode` that prints the sticker and saves nothing.

**Not done**: a different pattern for cost and for asking (one pattern, two ticks); decoding a code back into a price in the app; the code on the phone's slip / A4 page (ADR-114) or on bills.

**Consequences**: a new place that prints a coded price must call `labels.service.shop_code` (pattern, else word), never `cost_code` directly. A change to the pattern's fields changes `pricecode.clean`, `PriceCodeCard` and the help texts together.

## ADR-116 · 2026-11-20 · Accepted · "Add old dealing" asks one question at a time, and picks what went like a purchase

**Context**: the owner (2026-11-20, with a screenshot of the ADR-110 form): shopkeepers find the two rows of choices on one screen hard. His suggestion: a step-by-step flow — first "they owe me / I owe them", then "write what went / only the amount", then, for goods, the purchase's own way of choosing (mobile, tablet, watch, laptop, accessories → brand → model → pieces → rate each, "add another item"), then already paid, still left, date, note, save. "Is ko apnay according better kr lyna."

**Decision**
1. `OldDealingWizard.tsx` replaces the one-screen sheet with four steps under the usual `Stepper`: **who owes** (two large answers with a line of explanation and, in English, a Roman Urdu `Say` line) → **goods or amount** (the question follows the first answer: "What did you give them?" / "What did you take from them?") → **what went** → **paid and left**. Tapping an answer moves on; Back keeps everything written.
2. **What went**: the type first — the types this shop trades (`useTrade`: mobile / tablet / watch, laptop with its module, accessory) plus "Something else" always — then, for a device, the brand chips and the model search of the purchase form; "Not in the list? Write the name" turns it into a typed name. An accessory or "something else" is a typed name. Then pieces and rate; "Add to the list" puts the line in the list with its total. Next takes a finished item along, and is refused while an item is half written.
3. **Nothing changes on the server or in the books** (ADR-110 stands): what is sent is still `items[{description, qty, rate}]` — the description is "Brand Model" — or `amount`; the server's sum is what is saved. No device row, no IMEI, no stock; the wizard does not add brands or models to the catalogue (so no `QuickAdd` here).
4. The "already paid" field is named by the first answer ("Already received from them" / "Already paid to them") with a hint that it may stay empty.

**Not done**: storage / colour per line (a balance does not need them); a promise date for the old balance (len-den has `due_date`; an old balance has none — would need a column, ask first).

**Consequences**: a change to how the purchase form picks a brand or model should be mirrored here by hand (the pickers are small and were not extracted, to leave `DeviceLineSheet` untouched). `e2e/old-dealings-bulk.spec.ts` walks the four steps, both ways of naming an item, Back, and 320 px.

## ADR-115 · 2026-11-20 · Accepted · The provider's control room at `/control`; the landing page for accessories and laptop shops, with an address and an HTML head per kind of shop

**Context**: the owner (2026-11-20): (1) "super admin ka ak alg say url hona chye jis may only software ko control kiye jaye" — the provider's screens sat inside a shop's app (`/admin`, reached through More), with the shop's counter, menu and search around them. (2) The landing page still described the product of 2026-11-16: nothing about accessories-only shops (ADR-109), laptops (ADR-108), the reports list (ADR-111), old dealings and several pieces (ADR-110), numbers of any country (ADR-107), the phone's slip / A4 page (ADR-114); "SEO, AEO, GEO ko dakhtay ho info add krna so google pr rank krainy r hm ko orders hn".

**Decision**
1. **`/control`** is the provider's own address with its own frame (`ControlShell`): title, the provider's name, language, logout, two tabs (Shops and plans → `AdminPage`, Business → `ProviderPage` at `/control/business`) and a link into the shop app. It sits outside the shop `Shell`: no counter search, no shop menu, no plan reminders. `/admin` and `/admin/business` redirect there, so old links and bookmarks keep working. Not logged in → the login, and back to `/control…` after it (the path is kept in `sessionStorage`, only a `/control` path is honoured, a logout from the control room is not remembered). A login that is not the provider's sees "Only for the software provider". Nothing changed on the server: `is_superuser` is still checked on every admin request — the frame only separates the two for the eye. `robots.txt` disallows `/control` and `/admin`.
2. **A separate domain** (e.g. `control.…`) was not built: it is DNS + Traefik on the owner's server and would need the login shared across two origins. `/control` works on the present domain today; the sub-domain is listed in docs/29 as an option.
3. **Landing page**: twelve new cards on top of "What came in the last round" (accessories-only shops, laptops, every report in one list, old dealings without IMEIs, several pieces at once, numbers of any country, the phone's slip / A4 page, the IMEI sticker, amanat to anyone, returns report, general ledger and trial balance, buttons that say what they do); "who it is for" grows from three cards to six (accessories shops, laptop shops, dealers and wholesalers); six new questions in the FAQ; hero badge, sub-line, title and description name mobiles, laptops and accessories.
4. **An address per kind of shop** (`landing/topics.ts`): `/accessories-shop-software`, `/laptop-shop-software`, `/used-mobile-shop-software`. Each is the same landing page with that shop's h1, sub-line, a question answered first and four points (`landing.topic.<key>.*`, three languages), linked from the "who it is for" cards and the footer. The page sets its own title, description, canonical address and link-preview tags while it is open.
5. **A real HTML head per address** (`frontend/seo-pages.ts`, a build step): crawlers and answer engines that do not run JavaScript would otherwise get `index.html` with the canonical address of `/welcome` for every address. The build writes `dist/<slug>.html` — `index.html` with that page's title, description, canonical, og / twitter tags, a `WebPage` JSON-LD entry carrying the question and its answer, and its own `<noscript>` text — and Caddy serves it for that address (`try_files {path} {path}.html /index.html`). The texts are the app's English strings, not a second copy; a tag the step cannot find stops the build. Not in the Android build.
6. **`index.html`, `llms.txt`, `sitemap.xml`**: description, keywords, `featureList` and six more `FAQPage` questions (accessories-only shop, laptop shop software, which reports, old dealings, several phones at once, foreign numbers); `<noscript>` lists who it is made for with links; `llms.txt` gains "Who it is for", the new modules and questions; the sitemap lists the four addresses.

**Not done / honest limits**: ranking is not something code can promise — it needs Google Search Console (submit the sitemap), a Google Business Profile, and links from oopsolutions.com and elsewhere (docs/29). No new screenshots were taken: the new cards reuse existing screens or show none. The app is still a single-page app; a full pre-render of the page body was not built — the `<noscript>` text and structured data carry the content for readers without JavaScript.

**Consequences**: a new kind-of-shop page is one line in `topics.ts`, its `landing.topic.<key>` strings in three languages, a line in `sitemap.xml` / `robots.txt` / the Caddyfile's `@fresh` (`seo.test.ts` checks the first three). A new provider screen is a child route of `/control` and a tab in `ControlShell`.

## ADR-114 · 2026-11-20 · Accepted · A phone's page: a details table, and its printed details as an 80 mm slip or an A4 page
**Context**: shopkeepers said that on a phone's page several values (colour, IMEI 2 and others) have no edit beside them; they want one "edit everything" at the top that opens the purchase form; they could not tell the Smart / Tabs / Tiles / Compact styles apart and want them replaced by an 80 mm thermal preview and an A4 preview of the phone's details, with the lines ticked like the sticker, to print, download and share; IMEI 2, the accessories and the money on the phone belong with the other details; they dislike the coloured "Bought from" card and the tinted backgrounds, and asked for a table: icon, name, value, action button, small info button.

**Decision**:
- **Three views** (`DeviceLayouts.tsx`): Details · 80 mm slip · A4 page. Smart, Tabs, Tiles and Compact are removed; a style saved before opens as Details.
- **Details is one table** (`DeviceEasyView.tsx`): bands Identity, Details, Money on this phone, People, Accessories; each line = icon + name | value | action + "?". Every line is always shown — an unwritten one says "—" with Add / Edit — so nothing is without a way to change it. A line with a job of its own keeps it (Correct IMEI, Change price, Correct cost, PTA check, Mark faulty, lock check, ID check, Change dealer / customer); every other line's Edit opens the whole form, and so does "Edit all details" at the top. The money tiles and the accessories chips became lines of the table (the money figures are still the server's `/devices/{id}/money`).
- **The bought / sold cards are calm**: white, a coloured edge, grey inner tiles, a filled pay / receive button.
- **Printed details** (`devices/sheet.py`, `GET /devices/{id}/sheet?format=thermal|a4&fields=…`, `GET /devices/sheet-options`): the shop's header (`profile.header_html`), the phone's name, price, the lines ticked, the barcode (the IMEI when it has one, ADR-106). Read-only — it writes no event. Cost and "Bought from" only with `VIEW_COST`. The app's preview (`DeviceSheetPreview.tsx`) is this page in a frame, so what is seen is what prints; print, PDF download and share use the existing document actions; the ticks are kept per format on the device.

**Consequences**: one page to maintain instead of five layouts. The printed details are a slip about the phone, not a bill — a sale's bill is still the receipt on the sale. Editing what came with a phone (accessories) is still done at purchase or sale, not from this table.

## ADR-113 · 2026-11-19 · Accepted · The money buttons look like buttons: `ActionButton`
**Context**: after ADR-112 the four money buttons on a person's page carried a line of explanation, and shopkeepers said they could no longer tell that they were to be tapped: with two lines of text, a thin border and a white fill they read as notes.

**Decision**: one component, `components/ActionButton.tsx`, for a big action with an explanation — a filled colour, an icon in its own well at the start, the name in bold with its `Say` line, a round arrow at the end, a shadow that lifts it off the page and a press-down on tap; the "?" in the top corner, outside the button. Tones: `get` (emerald, money received), `give` (ink, money paid), `out` (red tint, gave with no bill), `in` (amber tint, took with no bill). One per row on a phone, two per row from the laptop width; checked at 320, 412 and 1280 px.

**Consequences**: an action that needs a line of explanation uses `ActionButton`, not a plain bordered button with more text in it.

## ADR-112 · 2026-11-19 · Accepted · A line under a confusing button says what it is for — Roman Urdu under English
**Context**: shopkeepers said the four money buttons on a person's page confuse them: "Money received", "Money paid", "I gave money", "I took money". The first pair is money against bills (udhaar being paid back), the second pair is money with no bill (len-den) — the names did not say so, and most users do not read English natively. The owner asked for one line under each button in the shopkeeper's words, and the same wherever a button or heading can be misread, in Roman Urdu beside the English.

**Decision**:
- **`Say`** (`components/Say.tsx`): a small line under a button, or under a heading, that says what it is for. The texts are the `say.*` keys. **In English mode the line is Roman Urdu**; in Urdu and Roman Urdu it is in that language. A heading that already carries a hint in the app's language gets its `Say` line only in English mode (`englishOnly`).
- This widens the one exception to "one language at a time" (ADR-094 allowed a short Roman hint in brackets after an English money word): an English button or heading about money may also carry one Roman Urdu line beneath it. Nothing else changes — Urdu mode stays only Urdu, Roman only Roman.
- **Applied to**: Money received / Money paid on a person's page (full line) and on the udhaar khata (short line); the two len-den buttons; the len-den heading, "Adjust against bills", and the Old balance heading (English mode); the top of the payment form, which repeats the line of the button that opened it.
- **The two len-den buttons are renamed** "Gave money, no bill" / "Took money, no bill" (ur: بغیر بل پیسے دیے / لیے; roman: Baghair bill paise diye / liye). Not "lent / borrowed": the same button also records the loan coming back, so the line says both ("udhaar diya, ya is se liya hua udhaar wapas kiya").

**Consequences**: the person page's money buttons are one per row on a narrow phone (two per row from 480 px). A new confusing action gets a `say.*` key in three files (en = Roman Urdu) rather than a longer button name.

## ADR-111 · 2026-11-19 · Accepted · Reports: one list of every report, the daily ones first
**Context**: shopkeepers coming from other software expect every report under "Reports". Here the reports had grown with their modules: the stock tally on the stock worth page, the khata on its own tab, the hisaab on another, accessory reports under Accessories, a dozen sections under Shop audit, the profit tabs under Reports. The owner asked for all of them reachable from the Reports module through a clear screen, with the reports wanted every day (stock tally, udhaar, sales, purchases, len-den) apart from the general ones.

**Decision**:
- **`/reports` is now a list of every report and sheet** (`ReportsHub`, drawn from `features/reports/catalog.ts` — 45 entries). "Every day" first, as tiles (hisaab, stock tally, udhaar khata, sales bills, purchases, len-den, cash and bank, expenses, returns); then by subject (sales and profit, stock, udhaar and people, money and accounts, staff and security). A search box filters by name; one date picker feeds the downloads and the screens that take dates; a row with an export gets compact download / share buttons.
- **No report was moved, copied or recomputed.** Each entry only says where the report lives, which module and role it needs, and its export if it has one. The old places keep working.
- **Everyone may open the list; each person sees what he may open** (`reportsFor`): module, owner / manager, owner-only, more-than-one-shop, and "keeps phones or laptops" (ADR-109). So `/reports` is no longer behind the `reports` module — a basic-plan shop gets its daily reports there — while the profit tabs moved to `/reports?tab=…` and gate themselves. Links that meant "profit" now say `?tab=profit`.
- A unit test keeps the list honest: every entry has its name and line in three languages, opens a route the router has, and the role / module / shop rules give the expected set.

**Consequences**: a new report must be added to the catalogue (the test fails on a name without an entry, not on a missing entry — a reviewer's job). Found while testing and fixed: the khata header's five buttons overflowed a 320 px phone; they wrap now, and the layout test waits for them before measuring. Still open: the Urdu-only test reports the Latin "CP" of "CP ID" on the settings page (older than this change).

## ADR-110 · 2026-11-19 · Accepted · Old dealings on the khata without IMEIs; several pieces of one model at once
**Context**: shops and dealers starting the software asked (1) how to enter what they gave to other shops and customers before — so many pieces of each model, part paid, IMEIs forgotten, sometimes money they owe — and (2) to enter several phones of one model together at a purchase, and sell several together. Plan: `docs/41-OLD-DEALINGS-AND-BULK-ENTRY-PLAN.md`.

**Decision**:
- **An old dealing is a balance, not stock.** It is entered on the person's page ("Old balance") as the amount still open, or as lines of what went (what · pieces · rate) with what was already settled; the server adds the lines and posts what is left through the existing `opening_balance` entry (the person's khata against the owner's capital). No device, stock, sale or profit is created — those phones left before the software, so their IMEIs are not needed. The lines are kept as words on the khata entry. The route gained `items`, `settled`, `as_of`; a list (`GET …/opening-balances`) and an undo (`POST /ledger/opening-balances/{group}/undo`, a reversing entry, only for this kind of entry, with a reason). No migration.
- **Several pieces of the same at a purchase / in old stock**: a switch in the add-device form; details once, then an IMEI (or serial number) per piece; the line expands to one line per piece in the app (`expandDraft`). The server and the device model are unchanged — every piece is its own unit with its own barcode and history, and every IMEI is checked again on save. IMEI 2 and an own barcode are not asked in this mode.
- **Several of one model on a sale**: "Pick several" (tick and add together) and "one price for all" of a model; each phone stays its own bill line, so cost and profit per phone are unchanged.

**Consequences**: the old-balance card is for owner and manager (the permission the route had). The app shows a running total of an old dealing while typing; the saved figure is the server's. Not built: old dealings with lines from Excel, a printed confirmation, pasting a column of IMEIs, several pieces in the exchange form.

## ADR-109 · 2026-11-19 · Accepted · What a shop trades: accessories-only and laptop-only shops by one switch
**Context**: three or four shops asked for the software for accessories alone; the owner's brief ("Accessories Business Mode", audited in `docs/40-ACCESSORIES-MODE-AUDIT.md`) asks for accessories-only, mobile + accessories and wholesale businesses inside the existing software, configured in the existing Super Admin, with live shops untouched. The audit found the foundation in place — two tracking strategies (units and counted items), branches with transfers, one ledger, retail and wholesale prices, modules per shop. The one thing missing for "accessories alone" was a way to say that a shop does not trade mobiles: the mobile side was the always-on basis of the app.

**Decision**:
- **One more tick in the existing module list: `no_mobiles`** ("Without mobiles — accessories / laptops only"), opt-in like `laptops` and `login_activity` (never in a plan). No new column, table, settings screen or migration. `admin/modules.lines(org)` derives what the shop trades: mobiles unless `no_mobiles`, laptops and accessories by their modules. It is absent for every existing shop, whatever its plan or hand-picked list, so their mobile side cannot change.
- **Server**: without mobiles, `new_device` refuses a phone / tablet / watch (`module_off`, module `mobiles`); "without mobiles" needs accessories or laptops (`no_business_line`). Existing phones of such a shop stay and can be sold — nothing is deleted or blocked on reading.
- **A package order keeps the provider's switches** (`plan/order.apply`): OPT_IN keys in force are carried into the new module list. Before, buying another package reset the list to the package and would have turned an accessories-only shop back into a mobile shop (and dropped laptops / login activity).
- **App** (`useTrade`): a shop with no phones and no laptops opens its items where a mobile shop opens its phones (Stock tab, Stock job, home search and glance), has no device, locked phone or walk-in purchase on Add stock, starts Sell on the items and is not offered the phone-only tiles; a shop without mobiles sees only the device types it trades and "stock" wording instead of "phone".
- The rest of the brief is listed with phases in docs/40 §4 (accessories "made for" a device type, variants, quantity tiers and selling by box, customer prices, transfers with in-transit, consolidated reports, purchase orders, an accessories dashboard).

**Consequences**: the name `no_mobiles` reads as a negative among positive modules; it is shown with a clear label and was chosen because a positive `mobiles` key would have had to be added to every existing shop's stored list. A few deeper screens still say "phone" for an accessories-only shop.

## ADR-108 · 2026-11-18 · Accepted · Laptops as a fourth device type, behind an opt-in module
**Context**: shopkeepers who also trade laptops (new and used, retail and wholesale) asked for them in the software. The owner asked for research and a plan first (`docs/39-LAPTOPS-PLAN.md`), the laptop on the purchase form like a mobile, shown only to shops that ask, common details first, and every brand and model (gaming too) built in.

**Decision**:
- **`devices.category = "laptop"`** — the device type of ADR-038 gets a fourth value; no new table, no copied screen, no migration. Purchases, stock, sales, returns, exchange, amanat, repairs, transfers, the ledger and every report work on it as on a phone.
- **Module `laptops`, opt-in** (like `login_activity`: never in a plan; the provider switches it on per shop). Without it a shop sees nothing new — no type, no tab, no laptop-only brand (Dell, HP …) or laptop model in any list — and adding a laptop is refused with `module_off`. Switched off later, laptops in stock stay and can be sold.
- **Identity is the serial number / service tag** (in `imei1`, as for every serial-only unit); when the sticker is gone the unit gets the shop's own code `LAP…`. IMEI 2, PTA, SIM time, SIM type / lock and region code are dropped on the server.
- **Spec sheet**: RAM and storage stay columns (RAM up to 256 GB); processor, generation, graphics, drive type, second drive, screen, touch, x360, backlit, gaming, battery backup are `specs` keys. The app asks the common ones in the main form and the rest under "More details". One line names a laptop everywhere (`types.laptop_line` on the bill and sticker, `laptopLine` in the app).
- **Catalogue**: 15 laptop brands and 1,143 models (228 gaming, marked so the form ticks "Gaming") seeded at start (`seeds/laptops.py`); storages 2TB / 4TB. A brand that makes only laptops is hidden from the phone list always, and from "all brands" for a shop without the module.
- **No ID check for a laptop** (the check is built on the IMEI — e-Gadget, PTA); a laptop is never held back from sale for it. Lock checks of a used laptop (BIOS password, activation lock, company lock) follow the shop's own "lock check for used" setting; a lock marked not cleared blocks the sale.
- **A laptop is never reclassified** to or from another type (`CATEGORIES` stays phone / tablet / watch for that tool and for the model-library CSV).

**Consequences**: shops without the module are unchanged (tested). Open for the owner (docs/39 §4, docs/29): a stored wholesale price per laptop, an ID check for laptops bought from walk-in people, laptops in the Excel import, a price for the module.

## ADR-107 · 2026-11-18 · Accepted · Mobile numbers of any country
**Context**: shopkeepers complained that only a Pakistani mobile number can be written, while their customers and dealers also come from other countries (the Gulf, the UK, Afghanistan, China …). Every mobile-number box showed a fixed +92 and the server refused anything that was not 03XXXXXXXXX.

**Decision**:
- **Storage: nothing existing changes.** A Pakistani number is stored as it always was — `03XXXXXXXXX` (logins, uniqueness, every saved row stay valid). A number of another country is stored with its country code — `+971501234567` (E.164; the 0 people write after the code is dropped). No migration; the columns are already wide enough.
- **One rule on the server** (`core/pk.normalise_phone`): Pakistani forms as before; otherwise `+<code>…` or `00<code>…` with a known country calling code (`DIAL_CODES`, the ITU list) and a sensible length — exact for the ~35 countries shops meet most (`NATIONAL_LEN`), 4–13 digits for the rest. `+92` must still be a Pakistani mobile. A foreign number without its code is refused (it cannot be told from a wrong Pakistani number). Every schema already used this one function, so parties, staff, sign-up, login, the guarantor, notification numbers, OTP, the shop request and the Excel import all accept it.
- **One input in the app** (`PhoneInput`): the code in front is a picker (a native list: country name and code, Pakistan first, then the countries shops meet most, then all others by name in the app's language via `Intl.DisplayNames`). For another country the box shows its name and how its numbers are written, stops at that country's length, and a whole number pasted with its code picks the country itself. The parent still gets one string (`03…` or `+…`). The table lives in `lib/phone.ts`; a server test reads that file and keeps it equal to the server's.
- **WhatsApp** links and Cloud-API messages use the number's own country code (`pk.wa_number`, `phone.waNumber`) instead of always putting 92 in front.

**Consequences**: Pakistan stays the default everywhere; a shop that never deals abroad sees only a small arrow beside +92. A CNIC stays Pakistani and optional. Landlines are still not accepted. Country names are not translated for Roman Urdu (English names are shown).

## ADR-106 · 2026-11-18 · Accepted · Amanat to anyone; sticker ticks for RAM / battery / serial; the IMEI as the sticker's barcode
**Context**: three requests from a shopkeeper. (1) Amanat (a phone given out on trust) was allowed only to a party of kind "shop", yet customers, dealers and technicians take phones the same way. (2) On a used iPhone the battery health and battery cycles sell the phone, and RAM and the serial number are wanted too — the shop should choose them for the sticker. (3) The sticker's barcode should be the IMEI, because the sticker is scanned where an IMEI is asked (buying a phone back); the shop's own code must stay available, since some units have no IMEI.

**Decision**:
- **Amanat to anyone.** The "must be a shop" rule is removed from `loans.create_loan` and from the device-event route. Nothing else changes: the loan, its events, return, cancel, and "they kept it" (a sale on that person's khata) work for any person of the shop. Both give-on-amanat forms use the people picker without a kind.
- **Four sticker ticks**: `ram`, `battery`, `cycles`, `serial`. RAM / battery health / cycles print on a line of their own (they used to ride on the "Storage · colour" line, which is cut off when long); the serial prints as `S/N …`. Each prints only when the phone has the value.
- **The bars are the IMEI when the phone has one** (`bar=imei`, the app's default), else the shop's own code; `bar=code` asks for the shop's code. `devices.barcode` is not touched — ADR-036's rule (assigned once, never changes) stands; only what the sticker prints is chosen. Both values already find the phone (`barcodes.lookup` matches barcode, IMEI 1, IMEI 2). A real IMEI is 15 digits (`imei1` may hold a serial or a made-up code for a unit without one). The IMEI prints as Code 128, or as QR when the shop's type is QR.
- **Old apps keep their sticker.** The new behaviour is asked for with `fv=2`; a request without it (an app not yet updated) gets the old "specs" line with RAM / battery / cycles and the shop's code in the bars. A label choice saved before this ADR keeps RAM / battery / cycles ticked when "Storage · colour" was ticked.

**Consequences**: no migration. Stickers already printed with the shop's code keep scanning. After the update a shop's new stickers carry the IMEI in the bars unless it chooses "Shop's own code" (remembered with the other label choices). Counted items (accessories) are unchanged. The short sticker (under 22 mm) takes the IMEI barcode but not the four new lines.

## ADR-105 · 2026-11-18 · Accepted · The "plan renewed" thank-you shows once
**Context**: a shopkeeper reported that after paying the fee, the "Thank you! Your plan is renewed" popup came back on every login. The server cleared it only when the app sent "seen" after the OK button, with the id of the payment it had shown. Closing the app, a reload, a failed request, or a manager (the route was owner-only, yet the popup shows to everyone who sees money) left it unmarked, so every later login showed it again — for ever, since nothing aged it out.

**Decision**:
- **Seen means shown.** The app tells the server as soon as the popup is on screen (`planReminder.refresh`), not when OK is tapped; OK sends it once more. The popup keeps its own copy of the payment, so a later refresh without `renewed` does not close it under the shopkeeper's finger.
- **The server marks the newest approved payment**, whatever id the app sent (`thanks_seen`): a stale id can no longer leave the newest one unmarked.
- **A thank-you is only for a fresh payment**: `renewed` is sent only while the payment was approved within `THANKS_DAYS` (3). An old payment never brings the popup back.
- **Whoever sees the popup can mark it** (`MANAGE_SETTINGS` or `VIEW_COST`), as the popup itself is shown to them.
- The reminder-state row is created race-safe (two requests at login could both insert it).

**Consequences**: no migration; shops that have the popup stuck today stop seeing it after the first login on the new version (payments older than three days at once, newer ones after one showing). A shopkeeper who pays and does not open the app for more than three days gets no thank-you — the fees page still shows the payment and its receipt.

## ADR-104 · 2026-11-18 · Accepted · Accounts & Reports: audit first, then only what is missing — phase 1
**Context**: the owner's brief asks for a complete Accounts and Reports module (19 accounts items, five report families, integrity rules, report UX), reusing what exists, in small phases, without disturbing live shops. It asks for an existing-versus-missing matrix before any code.

**Decision**:
- **The audit is `docs/38-ACCOUNTS-REPORTS-AUDIT.md`.** Most of the brief already exists: a double-entry append-only ledger, several money accounts with transfers, expenses with categories and receipts, khatas with allocations and advances, opening balances, day close, the audit trail, profit and loss, balance sheet, trial balance, cash flow, each account's book, ageing, and the Shop Audit's sales / purchases / stock / staff sections. No second accounting module is built.
- **Phase 1 (this ADR) — three read-only additions, no migration:**
  - **Chart of accounts** (`GET /reports/chart-of-accounts`): the trial balance's own lines with their balances.
  - **General ledger** (`GET /reports/general-ledger?account=&date_from=&date_to=`, export `GET /exports/general-ledger`): every line of one account for a period — balance before, debit, credit, running balance, totals, the document's number and the person. Everything ever posted is listed; a deleted entry and its reversal are both shown and marked. `receivable` / `payable` open the one sub-ledger of all khatas. The closing balance equals the chart's and the trial balance's figure for the account (a test walks every account). A request loads at most 5,000 lines and says so if the period has more.
  - **Accounts page** (`/accounts`): cash in hand, bank and wallets, to get, to give, and links to every accounts screen and report. A trial-balance line now opens its general ledger.
- **Phase 2 and 3** are listed in docs/38 §3 for the owner to order: other income with categories, recurring expenses, a consolidated view over branches, retail versus wholesale, a credit limit; later bank reconciliation and cost history by model.
- **Manual journal entries are not built** (docs/38 §4): a free journal would break "every figure traces to a document". An owner-only, reasoned adjustment limited to named accounts is offered as a decision.

**Consequences**: nothing existing changes. The general ledger shows raw ledger lines, so its wording is closer to an accountant's than the rest of the app; it sits behind Reports (owner / manager).

## ADR-103 · 2026-11-18 · Accepted · Account ledger and item-wise stock sheet
**Context**: a shopkeeper sent two printouts from his old software and asked for the same: an "Account Ledger" of one person (opening balance; each bill with its items — "Vivo X90 Pro 12/512 — 1 @ 90,000 = 90,000" — and each payment; debit, credit, running balance; totals) and a "Stock with Cost Price (Item Wise)" sheet (by brand, each model with quantity, unit price and cost; a total per brand and a grand total).

**What existed**: a person's statement export (date, memo, type, debit, credit, balance — no bill number, no items, no totals, and a deleted bill left a jump in the balance) and a stock-worth export (brand, model, count, value — no memory variant, no unit price, no totals lines).

**Decision** — two new reports beside the old ones, which are untouched (`exports/statements.py`; read-only, no migration):
- **`GET /exports/parties/{id}/ledger`** (`date_from`, `date_to`; pdf / xlsx / csv; en / ur): opening balance, then every ledger line of the person in date order with the document's number and, on the bill's first line, its items (sale and purchase lines as `model + RAM/memory — qty @ price = total`; a payment's method, reference and note; a return's lines). Debit, credit, running balance; totals, closing balance, and the balance in words.
  - A deleted bill (its ledger group reversed) and the reversal are both left out; they cancel, so the closing balance is still the person's real balance (asserted against `parties.balance`).
  - A balance where the shop owes is shown with "−", never in brackets (the house rule).
- **`GET /exports/stock-cost`**: the phones in hand (the stock screen's own rule, the same set as the stock-worth report) grouped by brand, then by model + memory: quantity, the average of one, the value; a total per brand and a grand total. At cost with `VIEW_COST`, at asking price otherwise ("Stock with Selling Price").
- Both print with the shop's own header and footer (`profile.header_html / footer_html`, ADR-040).
- App: an "Account ledger" card with From / To on the person's page; an "Item-wise stock sheet" card on the stock-worth page.

**Limits**: counted items (accessories) are not on the stock sheet — it lists phones, tablets and watches, like the stock-worth report it sits beside; the ledger has no "company / branch" column (one khata belongs to one shop).

## ADR-102 · 2026-11-18 · Accepted · The impact preview: the server runs the posting and rolls it back
**Context**: the owner's second brief (IMEI-level inventory and full accounting integration) asks, as mandatory, that no return or undo be posted before the user has seen and confirmed its effect on stock, cash, the khata and the accounts — worked out by the backend with the posting's own logic, never by the app — plus IMEI integrity, statuses, concurrency protection and reconciliation tests. Live shops must not be disturbed.

**Audit against the brief** (what the system already is — nothing here was rebuilt):
- **Per-IMEI inventory**: one `devices` row per unit, never duplicated; a return puts the same row back. Every movement is an immutable `device_events` row (purchase, sale, return, …) carrying the document it came from, numbered per device with a unique constraint.
- **Double-entry ledger**: every document posts one balanced `ledger_group`; undo posts a reversing group linked both ways (`reverses_group_id` / `reversed_by_group_id`). Balances are derived; `parties.balance` is a cache of the ledger.
- **Statuses**: in stock, sold, faulty, returned to supplier, on loan, at repair, with a customer for approval, transferred, used for parts — a state machine refuses an invalid move. The brief's "Damaged" and "Under inspection" are both the existing **Faulty** (ADR-101: a damaged return goes there and is cleared after it is checked). A new status was **not** added: it would touch every stock filter, report and transition of a live system for no gain.
- **Wrong kind**: a customer's return can only be made from a sale bill line, so a never-sold phone cannot be "returned by a customer". A sold phone cannot go back to the seller.

**Decision — what was added** (no migration, no change to how anything is posted):
- **`returns/preview.py`**: the preview calls the very function that posts (`sale_return`, `purchase_return`, `void_return`, or undo + re-entry for a correction) with `commit=False`, reads what it changed — the new ledger lines (caught on flush), the phones' statuses, the cash accounts, the khata — and **rolls the transaction back**. It cannot disagree with the posting, and it writes nothing (not a return, a ledger line, an event or a return number; tests assert it).
  - Routes: `POST /returns/sale/preview`, `POST /returns/purchase/preview`, `GET /returns/{id}/void-preview`, `POST /returns/{id}/replace/preview`.
  - Everyone gets the plain impact (phones in / out, cash by account, the khata before → after, the cut). Cost, stock value, sales taken back, cost put back, the profit effect and the journal lines only with `VIEW_COST`.
  - A phone that is not in the shop makes the purchase-return preview answer `ok: false` with where it is (sold: the bill and the customer) instead of an impact.
- **Stale preview**: the preview returns a `token`, a fingerprint of what it looked at (the bill, its lines, the phones' status and last movement, the khata, the amounts). A confirm that carries the token is refused with `preview_stale` when the fingerprint no longer matches; the app shows a fresh preview and asks again. The token is optional, so older clients and the existing API calls work unchanged.
- **Row locks**: returns and undo lock the bill and its phones (`SELECT … FOR UPDATE` on PostgreSQL; SQLite on the one-PC install has a single writer). Two people returning the same phone at once: the second waits and is refused as "already returned". The unique `(device_id, seq)` on events remains the last line of defence for every other pair of postings.
- **App**: `ReturnPreview.tsx` (one component, server figures only) in the customer's return, the return to the seller (a new "check" step) and the undo sheet; "Confirm return" / "Go back / change".
- **Reconciliation tests** (`tests/test_returns_preview.py`): every ledger group balanced; each phone's status equals its last movement; a returned phone is the same row; stock at cost equals the phones in the shop at their bill cost; each khata and the galla equal the sum of their ledger lines; profit after returns, cuts and a supplier's cut; an undone return out of the totals but on record with its reversal linked; undo restores the exact earlier state.

**Not done / limits**: no "Under inspection" status (Faulty is used); the preview is for returns and their undo, not yet for deleting a sale or a purchase (those have the "first do this" check, ADR-100); a sale itself does not take the row lock (it relies on the event constraint).

## ADR-101 · 2026-11-17 · Accepted · Return Sale / Return Purchase audit: condition, confirm, correct, undo
**Context**: the owner sent a ten-phase brief to audit and improve sale returns and purchase returns on a system that live shops already use: correct accounting, a safe undo, editing, the wrong kind of return corrected, an easy form with a confirmation, damaged stock kept apart, twenty test scenarios, and nothing existing disturbed.

**Audit — what the code already did** (each now pinned by a test in `tests/test_returns_audit.py`):
- **Sale return**: debits `sales` (net) and `tax_payable`, debits `inventory` / credits `cogs` at the line's own cost (a phone is specific-item cost; a counted item re-enters its batches at the sold cost), credits the customer's khata with the value, then cash handed back and the shop's cut (`other_income`) are debited from the khata. The purchase and its cost are never touched.
- **Purchase return**: credits `inventory` at the line's cost (a counted item leaves FIFO), debits the supplier's khata; cash moves only for what is really handed back; the seller's cut is a cost. Full and partial (by line).
- **Undo** (ADR-090): reverses the ledger group, puts the phone back (sold again / in stock again), restores the bill; the return stays as Deleted with who and why; a second undo is refused; refused once the phone moved on.
- **Guards**: a line cannot be returned twice; a line of another bill is refused; every read and write is by `shop_id`; undo needs the owner / manager.
- **The brief's example**: 65,000 cost, sold 70,000, 68,000 handed back, 2,000 kept. The brief asks for "net profit 7,000". The books show **2,000 after the return**: the sale is reversed, so its 5,000 margin is reversed with it, and the 2,000 kept is income. The phone is back in stock at 65,000, and **when it is sold again for 70,000 the total is 5,000 + 2,000 = 7,000**. Showing 7,000 while the phone sits unsold in stock would count a profit that has not been earned, so this was not changed; the test asserts both figures.

**What was missing, and the decision** (all additive; migration `e2a4c6b8d0f3` adds three nullable columns to `returns`):
- **Condition**: `item_condition` ok / damaged. A damaged phone returns at its cost and is marked Faulty in the same transaction (no money on that event), so it is not sold as sound stock by mistake; its return can still be undone.
- **When it was undone**: `voided_at` beside the existing who / why.
- **Correcting in one step**: `POST /returns/{id}/replace` undoes the wrong return and enters the right one — a customer's return or a return to the seller — in **one database transaction** (both or neither); the new one carries `replaces_id`. A new return may also name a wrong one already undone (`replaces_id`). `PATCH /returns/{id}` corrects the reason / note only. Owner / manager.
- **Confirm before saving**: the return form shows a summary (phone, IMEI, cost for those who may see it, sold for, handed back, cut, khata, stock change, galla change) with Confirm / Cancel. The undo sheet lists what it puts back.
- **Wrong kind**: after an undo the report offers "Customer's return" / "Return to the seller".
- **No double posting**: a return to the seller now takes an `Idempotency-Key` like a customer's return.

**Not changed, on purpose**: no existing return, ledger entry, cost or stock figure is rewritten; existing API fields and routes are unchanged (new fields are optional); nothing is recalculated.

**Limits**: a line is returned whole (5 covers on one line come back together, not 2 of 5); a return to the seller is corrected through the API or by undo and re-entry — the app's one-step correction form is for customers' returns; the damaged flag applies to phones (counted items go back to stock).

## ADR-100 · 2026-11-17 · Accepted · The delete sheet says what must be undone first
**Context**: shopkeepers want a wrong purchase, return, sale, payment or expense deleted with one tap and a warning, and — when something must be undone first — to be told what ("the phone is at repair"). The owner asked whether deleting should undo everything by itself, and whether the system already does.

**What already happens** (ADR-090): deleting an entry reverses that entry's own effect — stock, galla and the person's khata — and keeps it as Deleted. Things done later as separate entries (a payment against the bill, a loan, a repair, the phone sold on) are never deleted along with it; the delete is refused. The refusal only showed after Confirm, and for a phone it only said "has moved … use a return instead".

**Decision**:
- **Keep that rule.** An entry's own effect is undone automatically; later, separate entries are not cascaded. One tap must never remove things the shopkeeper did not look at.
- **Say it beforehand**: `GET /api/v1/delete-check/{kind}/{id}` (`delcheck/service.py`) returns `{ok, blockers: [{code, to, phone, who, ref, amount}]}`. `DeleteBlockers.tsx` shows them at the top of every bill's delete sheet as "First do this", each with an Open button.
  - Purchase: phone at repair / on loan / with a customer to look at / sold on / reserved / already returned / went out and came back; a later payment; part of an exchange.
  - Sale: a later payment, a return, len-den adjusted against it, installments, an exchange, the phone no longer as sold.
  - Return: the phone moved on (sold again shows the bill).
  - Repair: already given back; a lab charge booked.
  - Payment, len-den, expense, exchange: no rule here; their own delete speaks.
- **Read-only and harmless to shops already running**: no migration, nothing stored, and the delete itself is unchanged — the form stays below the box and the delete's own checks decide. If the check fails or the server is older, the app shows nothing extra. A wrong answer from the check can therefore neither let a bad delete through nor stop a good one.

**Consequences**: the check repeats the delete's rules in words; when a rule changes, both must follow (tests assert that they agree).

## ADR-099 · 2026-11-17 · Accepted · A fault mark, a label or a price change does not stop a wrong entry being deleted
**Context**: a salesman entered an iPhone in the wrong category. The owner tried to delete its purchase and got "Device … has moved since this purchase; use a return instead". The phone had never left the shop: its history only had "Marked faulty" and "Faulty cleared". The check (ADR-090) allowed nothing but a verification after the purchase, so even a printed label or a price change blocked the delete.

**Decision**: one rule, `devices.state.moved_since`, used by the three deletes that had the check — a purchase (`void_purchase`), an old-stock phone (`cancel_opening_stock`) and a sale (`void_invoice`).
- **Not a move**: every status-neutral event (verification, price change, note, barcode, label, lock check, PTA check, reclassification, correction, reserve / unreserve) and a fault marked or cleared — as long as the event posted no money.
- **Still a move**: a loan, approval, repair, transfer, sale, return, used for parts, or any event with a ledger posting.
- A purchase or old-stock phone may be deleted while it is in stock **or marked faulty**, and not while it is reserved for a customer.

**Consequences**: nothing else about deleting changes (later payments, exchanges and installments still block; the entry is kept as Deleted; the ledger is reversed, not edited).

## ADR-098 · 2026-11-17 · Accepted · A special price for one shop, a sale for everyone, and a payment recorded with its package
**Context**: the owner gives some customers a lower fee (a shop gets Pro for 3,000 instead of 5,000). That shop sent 3,000 but its fees page still said 5,000, because a package the shop is not yet on always costs the list price. The owner asked for a way to give one shop a discount for a number of months — the shop still sees 5,000, with a line saying the provider gave it the old price — plus "sale" options, and a way to record a payment himself with the package, modules and months, for customers who just send the money and ask to be activated.

**Decision**:
- **Special price for one shop**: `organisations.fee_deal` (JSON, migration `c6e8a0b2d4f7`, NULL for every existing shop): `{plan, price, months, months_left, note, set_on}`; `months_left` NULL = no end. `PUT / DELETE /admin/shops/{id}/deal`; audited.
  - In the quote the special price covers the months it has left; the rest of the order costs the usual price (a year with 6 special months = 6 × 3,000 + 6 × 5,000). The discount for years still applies on top.
  - Approving a payment uses the months up (`order.apply`); nothing is used up by looking or by a rejected payment.
  - The shop sees the list price crossed out, its own price, how many months remain and the provider's note; the summary has "Your discount".
  - When the months are over the package costs the list price again, and the shop's monthly fee is set to it by the payment that used the last month. Removing the special price puts a shop that was paying it back on the list price.
- **Sale for everyone**: `sale_pct` and `sale_until` in the pricing settings (Website prices). It takes that much off the list price of packages and of modules added to a package. It never applies to a shop's own agreed fee or special price, and the monthly fee stored after a sale order is the list price, so the sale ends when it ends. The landing page is not changed by it.
- **Payment recorded with its package**: `POST /admin/shops/{id}/payments` takes `order` (package, extra modules, months 1–60 — any number, not only whole years); `POST /admin/shops/{id}/quote` shows what it should cost that shop first. It is logged as received with a receipt and applied at once through the same `order.apply`. A payment without `order` still only adds months.
- App: `AdminDealCard.tsx` in the shop sheet (both actions), sale fields in Website prices, the banner and crossed-out prices in `PackagePicker.tsx`.

**Consequences**: the rule "a shop's own package costs its own agreed fee" (ADR-095) now has one exception: a package that has or had a special price goes back to the list price when the special months are over. The quote's `monthly` is the fee the shop is on after the order; `per_month` is what the first month of the order costs.

## ADR-097 · 2026-11-17 · Accepted · Returns report: every phone that came back, with all its details
**Context**: a shopkeeper asked where the returned phones are: how many came back, their figures, whether a return was a loss or a profit, when, who returned it, for how much, what money was given or taken, and whether the customer took another phone. The owner asked for the count on the dashboard, the business overview and the shop audit, with every detail, and for a check of what a return itself is missing.

**What a return already had**: the bill and its lines, the customer (asked for on a walk-in sale), value, cash handed back and from which account, the shop's cut, the rest to the khata, a free-text reason, the staff member, the phone's `sale_returned` event, undo. The list showed only the name, numbers, date and value.

**What was missing, and the decision**:
- **Why it came back** was free text only, so it could not be counted. New nullable `returns.reason_code` (migration `b4d6f8a0c2e5`): changed mind, fault, not as told, price, wants another phone, did not sell, other. Chips in the return form; optional; the note stays. The supplier form's existing three choices send a code too. The code is also on the phone's event.
- **What comes next** had no action. The done screen now offers "Sell another phone to this customer" (the sale form opens on him: `/sale/new?party=`), "Open the phone to write its fault" (when the reason was a fault) and "See all returns".
- Nothing else is stored. "Took another phone", "sold again", "days after the sale", "inside warranty" and the effect on profit are all derived.

**The report** (`returns/report.py`, read-only):
- `GET /api/v1/returns/report?date_from&date_to` (every role; default this month) and `GET /api/v1/shop-audit/returns` (the audit's period). Customers' returns and returns to suppliers are kept apart.
- Per return: number, date, days after the bill, bill, person and phone number, staff member, reason and note, each phone (label, IMEI, sold / bought for, where it is now, sold again: date and price), value, handed back and from which account, cut, what went to the khata, inside warranty, the customer's next bill within 3 days ("took another phone").
- Totals: returns, phones, value, handed back, cut, to khata, took another, sold again, inside warranty, deleted returns, and "of N phones sold, M came back".
- **Effect on profit** (only with `VIEW_COST`, like cost): the sale's profit is gone (`line_total − tax − cost`), the cut is what the shop made instead, so effect = cut − profit taken back. For a return to a supplier the cut is the loss.
- A return undone later (ADR-090) is not counted; the business overview's old return figure counted it and no longer does.

**Where it shows**: More → Returns list (now the report, with its own dates), a "Phones returned (this month)" card on Home (`returns_today` / `returns_month` on the dashboard), a Returns card in Business overview (count, phones, handed back, cut), and a Returns section in Shop Audit.

**Consequences**: "took another phone" is a rule of thumb (a new bill for the same person within 3 days), not a stored link. Existing returns have no reason code and show "Not said".

## ADR-096 · 2026-11-17 · Accepted · Graphs on the home screen and the business overview
**Context**: shopkeepers asked for graphs on the dashboard and in Business overview showing sales, purchases, profit / loss, and what is to get (lene) and to give (dene). The home screen had one 7-day sales bar chart and a money donut; the overview had none.

**Decision**:
- **One read-only series**: `GET /api/v1/reports/trends?days=7|30` (`reports/trends.py`), a row per day:
  - sales = the day's bills less returns (the dashboard's own week figure);
  - purchases = the day's purchase bills less returns;
  - profit = the ledger's net profit of the day, through `shopaudit.finance.pnl` (the profit report's rule);
  - to get / to give = every person's ledger balance at the end of the day, positive ones added as "to get", negative ones as "to give" (`debt_split`'s rule). Today's pair equals the dashboard's.
- The route is basic (not in `ROUTE_MODULES`), so every package gets the graphs. Purchases and profit are returned only with `VIEW_COST`; a salesman gets sales and the khata totals, which the home screen already shows him.
- **`TrendCharts.tsx`** on the home screen (under the existing charts) and at the top of Business overview (above its period picker, because the graphs have their own 7 / 30 days): "Sales and purchases" (two lines), "Profit / loss by day" (bars; a loss is a red bar below the line; tap → that day's hisaab), "To get and to give" (two lines). Each has its figures above it.
- In-house SVG as before (`Lines`, `Bars`); no chart library. `Lines` gained `dash`: the second line of each pair is dashed, because the design tokens for to get / to give are too close for colour-blind readers (checked: ΔE 2.4), so the pair is told apart by more than colour.

**Consequences**: the home screen shows sales twice (the 7-day bars and the line); the bars stay because they open a day's hisaab. Nothing is stored; no migration.

## ADR-095 · 2026-11-17 · Accepted · The shop chooses its package, modules and years when it pays
**Context**: "Pay now" opened a page with only the accounts and an amount. The owner wants the shopkeeper to see the packages, the modules he can take and what each costs, and to choose how long to pay for — 1 month, 1 year, 2 years … 5 years — with a discount that grows 5% with every year (5 years = 25%). The super admin sets the fee of every package, every module and his own extra items.

**Decision**:
- **Prices** live in the existing `platform_settings["pricing"]` (Super admin → Website prices): package prices (already there), `module_prices` (PKR per month for a module added on top of a package; 0 = not sold on its own), the add-ons list (already there — these are the provider's own "custom" items), `discount_per_year` (default 5) and `max_years` (default 5).
- **`plan/order.py`** works out everything on the server: `catalog` (packages, modules, add-ons, durations for this shop) and `quote` (lines, per month, discount, total). The app never sends a total.
  - A shop's **own package costs its own agreed fee** (`organisations.monthly_fee`); every other package costs the list price. So nobody's fee rises by opening the page.
  - Modules already in the package are never charged again; a module priced 0 cannot be bought.
  - The discount is `years × discount_per_year` per cent (capped at 90) on what repeats — package, modules, monthly / yearly add-ons — rounded to whole rupees. One-time add-ons are never discounted. One month has no discount.
- **The order rides on the payment**: `fee_payments.package_order` (JSON snapshot of the quote; migration `f2b4d6a8c0e3`, additive, NULL for every old payment). `POST /api/v1/fees` takes `order`; the months come from it.
- **Nothing changes for the shop until the provider approves.** On approval `order.apply` sets the package, the modules (only when the package or the extras differ), the monthly fee (package + extras) and extends the months. The super admin sees the order on the pending payment, is warned when less than the total was paid, and can use "Months only, package unchanged" (`apply_order: false`).
- A payment that went wholly to unpaid fee (ADR-053) applies no order.
- Routes: `GET /api/v1/fees/catalog`, `POST /api/v1/fees/quote` (owner only; under `/api/v1/fees`, so they work while soft-locked). Months limits rose from 36 to 60.
- App: `PackagePicker.tsx` on the fees page (packages, included modules, add a module, extra services, duration, summary); the amount in "I have paid" is the total plus any unpaid fee.

**Consequences**:
- The landing page still shows the older yearly offer ("a year costs 10 months", about 17% off) while the app gives 5% for one year. The owner must choose one (docs/29 §E).
- A smaller package hides modules; their data is never deleted.
- The one-PC install shows the same chooser from its own settings; its renewal still arrives as a code.

## ADR-094 · 2026-11-17 · Accepted · English money words carry a small Roman Urdu hint
**Context**: shopkeepers using the app in English did not understand the money-direction words — "Gave money", "Took money", "I will get", "I have to give", credit / debit — and the loan (amanat) screen. The owner asked for easier words and a small Roman Urdu hint beside the English, so someone who reads English reads that and everyone else reads the hint.

**Decision**:
- **Only English mode changes.** Urdu and Roman Urdu already use the shopkeeper's own words.
- 78 short labels in `i18n/locales/en.json` now end with a hint in brackets. Examples:
  - "I will get (lene hain)", "I have to give (dene hain)";
  - "To get (lene hain)", "To give (dene hain)", "Still to pay (dene baqi)";
  - "I gave money (de diye)", "I took money (le liye)" — these replace "Gave money (len-den)" / "Took money (len-den)";
  - "Receive (lena)", "Pay (dena)";
  - "Debit" / "Credit" (trial balance only) carry no hint: "naam / jama" was tried and shopkeepers found it confusing (owner 2026-11-17), so a line above the trial balance says in plain words what each side holds (`books.trialHint`, all three languages);
  - "Opening balance (purana hisaab)";
  - loans: "Give a phone to another shop (amanat)", "To which shop (kis dukaan ko)", "Expected back (wapsi kab)", "Device came back (wapas aa gaya)".
- A few labels were also reworded: "Party owes me" → "They owe me", "I owe party" → "I owe them", "To receive" → "To get", and the "(receivable)" / "(payable)" jargon is gone.
- The hint lives in the string itself, so it shows everywhere the label does (buttons, chips, lists, aria labels). `i18n/gloss.ts` lists the hints; `Glossed` (used by `BiLabel`, `BiButton`, `Chip`) draws the bracketed hint a little smaller and lighter.
- **This is an exception to the one-language rule** (owner 2026-10-22), agreed by the owner: English mode may carry a Roman Urdu hint in brackets on money / loan words. Nothing else is stacked, and Urdu script is never mixed into English mode.
- Help texts, the landing page and printed documents are unchanged.

**Consequences**: some English labels are longer; buttons wrap where needed. New money-direction labels in English should follow the same pattern and add their hint to `i18n/gloss.ts`.

## ADR-093 · 2026-11-17 · Accepted · Who a phone was bought from on the tally sheet and price lists
**Context**: shopkeepers asked whether the A4 tally sheet (owner and staff copies) and the A4 stock / price lists can show who each phone was bought from — name and phone number on the owner's, only the name on the staff's — without upsetting the PDF layout.

Before this change:
- the owner's tally had the seller only in Excel;
- the staff tally and the staff price list had no seller at all (ADR-077 / ADR-078);
- the owner's own stock list showed the name when the **Bought from** field was ticked.

**Decision**:
- `list_devices` also returns `source_party_phone`. It is used only by the printed lists and is **not** in `DeviceOut`, so the app's API does not carry it.
- **Tally sheet (PDF)**: the seller sits as a third small line in the Status / Days cell, so no column is added.
  - The name shows on every copy.
  - The phone number shows only when the reader may see costs and the copy is not the staff one.
  - Excel: **Bought from** on every copy, **Seller phone** only on the owner's.
- **Price lists**:
  - the staff list gains **Bought from** (name only);
  - the customer list is unchanged (no seller);
  - the owner's / manager's own list (the screen's fields, with **Bought from** ticked) shows `name · phone` in PDF, Excel and CSV;
  - a salesman's own list shows the name only.
- This replaces the "no seller on the staff copy" part of ADR-077 / ADR-078: a salesman may know who a phone came from, but not the seller's number, the cost or the money.

**Consequences**: no data change and no migration. Rows with a seller are one line taller on the tally sheet. Rendered with a long seller name: nothing leaves the page.

## ADR-092 · 2026-11-16 · Accepted · Faster landing page; website prices editable; landing updated; competitor comparison
**Context**: visitors complained that the website loads slowly. The owner asked for a full study of a competitor's mobile-shop page (pricing and gaps), our prices to be shown "like that", and the landing page to be brought up to date.

**What made the page slow** (measured):
- 100 PNG screenshots, 22 MB, each 200–350 KB.
- The entry bundle was the whole app (1.28 MB), because every route was imported eagerly.
- All three languages' texts were imported up front (about 490 KB compressed), two thirds of it the "?" explanations.
- The server already compresses and caches assets (Caddy: gzip / zstd, immutable).

**Decision**:
- **Images**: `frontend/scripts/landing-webp.py` (Pillow) turns every `public/landing/*.png` into WebP at the size shown — phone shots 540 px wide, laptop shots 1280 px, quality 78 — and removes the PNG.
  - Result: 18.6 MB → 3.5 MB; the largest image is about 57 KB.
  - `og-home.jpg` is kept for link previews.
  - The hero image loads eagerly with high priority; the rest are lazy with width / height set.
  - The demo video is `preload="none"`, and the missing `demo.mp4` source is removed.
  - Two leftover recordings (2.6 MB) are deleted.
  - Run the script after `landing-assets.mjs`.
- **Code split**: `app/pages.ts` re-exports every screen behind the login; `router.tsx` loads it with `React.lazy` as **one** chunk under a `Suspense`. The landing, login and sign-up pages stay in the entry. Entry: 1.28 MB → 449 KB (137 KB gzip). The service worker still precaches every chunk, so the app opens offline as before.
- **Help texts**: moved from `i18n/locales/<lang>.json` to `i18n/help/<lang>.json` (the `help.what / example / language` labels stay). `loadHelp(lang)` imports them when a "?" is first opened. Locale chunks: about 160 KB → about 57 KB gzip each. **New "?" texts now go in `i18n/help/`**; `Help.test` reads those files.
- **First visit** (compressed JS): about 865 KB → about 308 KB.
- **Website prices** (`public/pricing.py`, `platform_settings["pricing"]`): monthly price and one-time setup fee per plan, the yearly offer, trial days and add-ons. `GET / PUT /admin/pricing` (super admin), edited in **Super admin → Website prices**. The defaults are the old numbers (1,500 / 3,000 / 6,000, 10 months, 14 days, no setup fee, no add-ons). A shop's own fee is still `organisations.monthly_fee`.
- **Landing pricing section**: per-month price with "paid for the year"; a setup-fee line; "Everything in <plan>, plus …"; an "In every plan, at no extra charge" block (only claims the code supports); an add-ons table when there are any.
- **Landing content**: nine new entries lead the "new" list (edit / delete, fix a bill, the plain stock list, the phone page with sticker, locked phones, repairs by technician or lab, A4 reports, safer logins, price lists and PTA check). Every screenshot was retaken from the current UI.
- **Comparison**: `docs/37-CLOUDPOS-COMPARISON.md` — their plans and add-ons, ours, feature by feature, 13 gaps in a suggested order, and the decisions left to the owner. The price numbers were not changed.

**Update, same day (owner's decision)**: the monthly prices are 2,000 / 5,000 / 7,500 (first set to 2,500 / 4,000 / 7,000 on 2026-11-16, changed by the owner the next day), with a one-time setup fee of 5,000 / 8,000 / 15,000 and four service add-ons (old-stock entry, shop visit, offline install: 5,000 once each; priority phone support: 1,000 a month). These are the new defaults in `public/pricing.py`; `llms.txt`, `index.html` and the price note were updated to match. This changes what a visitor sees, not what an existing shop pays (`organisations.monthly_fee`).

**Consequences**:
- `llms.txt` and the JSON-LD in `index.html` state prices as text. If the owner changes the prices, those two need the same edit.
- The demo video was not re-recorded (its step timed out); the existing one stays.

## ADR-091 · 2026-11-16 · Accepted · Stock page and a phone's page made plain for shopkeepers
**Context**: shopkeepers found the stock screen and a phone's page (classic view) confusing.
- **Stock screen**: eight rows of controls came before the phones. Filters were hidden, and once on they could not be seen or removed. The search was not at the top, and Reports / Download / Share were buried.
- **Phone page**: the information was split between a dark card and a "Device" section. About 20 equal action buttons stood apart from the information they act on. IMEI 2, RAM and the customer were not at the top, and there was no sticker preview.

They asked for: tick-box filters; a × on the search and on every active filter; the search on top; reports easy to reach; the price visible in every list; the whole phone at the top with icons; each action beside its information; and a sticker preview whose fields can be ticked.

**Decision**:
- **Stock screen** (`StockPage`, `StockFilters`), from the top:
  1. The search, with **×** (`SearchBox` shows × whenever something is typed, on every screen).
  2. The kind tabs.
  3. One bar: **Filters (n)**, **Order**, **Reports**.
  4. The active filters as chips with **×**, plus **Clear all**.
  5. The status cards.
  6. The view switch and **Fields**.
  7. A line with the count, the asking total and the cost total (owner / manager).
- **Filters sheet**: tick boxes for **Status** (in stock / on loan / in repair / faulty / sold), **Brand** (with counts), **Condition** and **PTA**. Several in a group means "any of them"; groups together narrow the list. **More filters** holds price, grade, RAM, age, supplier, shelf, cost and lock unchecked. The apply button shows how many phones match. **Reports** opens Download / Share / Price lists for exactly the list on screen. The asking price shows in every view.
- **Backend**: `GET /devices` and `GET /exports/stock` take comma-separated `statuses`, `brand_ids`, `conditions`, `pta_statuses` and `categories` (each an IN filter; "in stock" includes faulty, ADR-066). The single-value params are unchanged. Brand stays a client-side filter on screen so every brand keeps its count in the sheet; it is sent as `brand_ids` to the download. Kept filters use a new key (`stock.filters.v2`), so the old saved shape is ignored.
- **Phone page, classic view** (`DeviceEasyView`):
  - **One card at the top**: brand mark, model, specs and status; asking price (→ change) and cost (→ change purchase price); then one line per fact with an icon — IMEI, IMEI 2, serial, barcode, memory / RAM, colour, condition / grade / faults, PTA, SIM lock, lock check, ID check, bought from, customer (walk-in too), shelf, warranty, days in the shop. Each line carries its own job (Correct IMEI, Edit details, Mark faulty, PTA Check, Lock check, ID card check, change seller / buyer).
  - **Main jobs** as big buttons: Sell, loan, repair, return, and the repair / approval / faulty "back" jobs.
  - **More actions** (collapsed) holds every other job. It is computed as "everything not already shown on a line", so no job is lost.
  - The old Actions grid and the duplicated "Device" rows are gone. The other four views (smart, tabs, tiles, compact) are unchanged.
  - Action test ids are kept (`fix-imei`, `device-change-paid` …).
- **Sticker preview** (`StickerPreview`): beside the details on a laptop, under them on a phone. Ticking the fields shows the preview at once (`/labels/devices?preview=true`). The preview **records no print**, so it does not write `label_printed` events into the phone's history; a test covers this. **Print** is there, and **Size & copies** opens the usual sticker sheet. The ticks are remembered with the sticker choices.

**Consequences**: no data change. Saved stock filters from before start fresh once. Manual ch. 2 (stock list, a phone's page) is rewritten and its two screenshots are retaken.

## ADR-090 · 2026-11-15 · Accepted · Edit / Delete on every entry, with what a delete does; safe deletes
**Context**: a shopkeeper entered expenses wrongly and could not find a way to delete them. The owner asked for Edit / Delete on every entry (expenses, len-den, purchases, sales — everything), active buttons, and before a delete a warning with an example of its effect.

An audit found:
- **Already editable / deletable, but hidden**: expense edit / delete was there, but only after tapping a row.
- **Detail-only**: people and accessories had Edit / Delete only on their own page.
- **No effect text**: the sale and purchase detail delete sheets, the catalogue and held-sale `window.confirm`, and the lab-trip cancel did not say what would happen.
- **No undo at all**: returns, loans, branch transfers, stock adjustments, cash transfers, day close and bulk imports.
- **Unsafe**: deleting one half of an exchange left the other half and its refund, and a sale or purchase could be voided while a later payment still pointed at it.

**Decision (part 1, this change)**:
- **`DeleteWarning`**: one component, shown in every delete sheet. It has a red **What will happen** box (stock, galla, khata, reports) and an **Example**, in en / ur / roman, keyed by kind under `del.<kind>.effect / .example`. Kinds: sale, purchase, repair, payment, lending, expense, exchange, party, accessory, oldStock, cashAccount, expenseCategory, catalogue, held, labTrip.
- **Where it is shown**: `RemoveSheet` takes `warn`; `BillActions` always shows it; the sale / purchase detail void sheets, len-den cancel and lab-trip cancel show it; catalogue and held-sale deletes use `RemoveSheet` instead of `window.confirm`.
- **Row buttons**:
  - `BillActions` gains the kinds expense, lending and exchange, `onEdit` (opens an edit form in place) and `label` (a full button on detail screens).
  - Expense rows get Edit / Delete.
  - `RowActions` (new) puts Edit (`?edit=1` opens the form) / Delete on people and accessory rows.
  - A phone's page gets **Delete (its purchase bill)** / **Delete (its sale bill)** (`?delete=1` opens that bill's delete).
- **Safe deletes (backend)**:
  - `void_invoice` refuses (`sale_has_later_money`, 409) when money was received against the sale later, or something was returned, exchanged or put on installments on it. The same check (`_later_links`) is now shared with change-customer.
  - `void_purchase` refuses (`purchase_has_later_money`) when a later payment points at it or it is an exchange's trade-in.
  - **Delete exchange** (`POST /exchanges/{id}/void`, VOID): both halves are voided in one transaction, the `exchange_refund` group is reversed and an audit row is written. Sale / purchase detail carry `exchange_id`, and the app offers **Delete this exchange** there.
- Nothing is ever wiped. A delete is a void / reversal kept as Deleted with who, when and why (ledger append-only).

**Part 2 (2026-11-16)**:
- **Edit a payment / len-den**: `PUT /payments/{id} {amount, date?, notes?, due_date?, reason}` (VOID).
  - The old one is voided and a corrected one is posted for the same person, direction and purpose, in one transaction.
  - Bills it paid become unpaid and are allocated again FIFO.
  - The old one keeps "Edited, replaced by …".
  - `PaymentEditSheet` opens from the Payments row's Edit (owner / manager) and from a len-den row's Edit.
- **Undo a return**: `POST /returns/{id}/void` (VOID); additive migration `e4a6c8d0f2b5` adds `returns.status / void_reason / voided_by`, every old return `posted`.
  - A sale return puts the phone back as sold to that customer (event `sold`, document `sale_return_void`) and the items out of stock. A purchase return puts the phone back in stock (event `purchased`, `purchase_return_void`) and the items back at their return cost.
  - The ledger group is reversed, `returned_at` is cleared and the bill's `returned_total` / status go back.
  - It is refused once a phone's last money event is not this return (sold again, bought again, moved on).
  - The Returns list shows Delete with the warning; undone returns show crossed out with Deleted.
  - `ledger/corrections.py` now selects only the return columns it reads, so the old migration that calls it still runs on a fresh database.
- **Undo a stock adjustment**: `POST /accessories/{id}/movements/{mid}/undo` (VOID).
  - The opposite movement (`adjust_undo`, pointing at the original) is written, and the adjustment's posting is reversed.
  - New adjustments post with `document_id` = the movement. Older ones are matched by time and memo.
  - Each adjustment can be undone only once; the item's history row has the button.
- **Undo a cash move** (galla ↔ bank): the transfers list row's Delete → the existing `POST /ledger/groups/{id}/reverse`; the row shows crossed out.

**Part 3 (2026-11-16)**:
- Migration `e4a6c8d0f2b5` is still unreleased, so it also carries `branch_transfers.undone_by` and `installment_plans.cancelled_at / cancel_reason`. All additive.
- **Cancel a loan** (amanat): `POST /loans/{id}/cancel` (VOID). Allowed only while the loan is still out.
  - The phone gets `loan_returned` with `cancelled`, and the loan status becomes `cancelled`.
  - It is listed under Returned with a Deleted chip. No money ever moved.
- **Send a branch transfer back**: `POST /transfers/{id}/undo` (VIEW_COST + VOID, sender's side).
  - A transfer from the receiving branch back to this one, at the same cost, with the same rules (ADR-046: rows never change shop).
  - It is refused when something there was sold or moved on. The original is marked `undone_by`, once.
- **Cancel an installment plan**: `POST /installments/{id}/cancel` (VOID).
  - The plan stops (status `cancelled`; no due dates, no reminders, out of the active views), and the balance stays as normal udhaar.
  - A cancelled plan no longer blocks deleting its sale (`_later_links`).

**Part 4 (2026-11-16)**:
- **Stock list**: ✎ / 🗑 on every phone in all four styles (`DeviceActions`). 🗑 opens the phone with `?delete=1`, and the page offers the delete that fits:
  - an old-stock entry → Remove old stock;
  - a bought phone still in stock → its purchase bill's delete;
  - a sold phone → its sale bill's delete;
  - anything else → it says why not.
- **Edit a sale / purchase bill** (lines, prices / costs, items, discount, payment, customer / dealer): `POST /sales/{id}/replace` and `POST /purchases/{id}/replace` (body = the create body + `reason`).
  - The old bill is voided and the corrected one created in one transaction. The old bill keeps "Edited, replaced by …".
  - The same refusals as a delete apply.
  - The bill's **Edit this bill** button opens the sale / purchase form filled from it (`?replace=<id>`): phones with what went with them, items, discount, paid / udhaar, the person. A reason is asked.
  - The new bill is dated now: a back-dated one would come before the phone's own latest events.
  - A bill made through an exchange is still deleted as one exchange, not edited.

**Consequences**: no data change and no migration. Two deletes that used to leave the books half-undone now explain what to undo first.

## ADR-089 · 2026-11-15 · Accepted · One global row per brand / model / storage / colour / expense category
**Context**: a live shop saw every brand twice in the purchase form ("Apple, Apple") and the stock summary split the same brand (Apple 98 phones + Apple 15). The cause: production runs `uvicorn --workers 2`, and the startup seed (`seed_catalogue`, `seed_categories`) has no lock and the tables had no unique rule. On the first start both workers saw an empty list and each inserted the whole global catalogue. Phones were then bought against whichever copy the shopkeeper tapped. Expense categories were seeded the same way.
**Decision**:
- **Merge, additive migration `c1e3a5b7d9f2`**: for each set of global rows with the same name (brands, storages, colours; models by brand and name; expense categories by key), keep the row with the most phones (or expenses), then a stable order.
  - Phones, models, a shop's spec sheets (merged if both had one) and accessories' "fits" lists, plus expenses, are moved onto the keeper.
  - Only then is the empty duplicate removed. FKs are RESTRICT, so a missed reference fails the migration instead of losing data.
  - No bill, payment, ledger row or device event changes: expense ledger accounts are named by the category key, not its row.
- **Never again**:
  - partial unique indexes on `lower(name)` (models: `brand_id, lower(name)`; expense categories: `key`) for global rows only — a shop's own rows are unaffected;
  - the seed takes a Postgres transaction lock (`pg_advisory_xact_lock`), so workers seed one after another;
  - startup treats a unique-index clash in the seed as "another worker already did it" instead of crashing.
**Consequences**: on deploy the migration folds the duplicates. The shop sees one Apple with all its phones (98 + 15 = 113) and its stock value unchanged. Nothing to do in the app.

## ADR-088 · 2026-11-15 · Accepted · Change own password, password / PIN history, super admin PIN reset, both login ways
**Context**: the owner asked for the super admin to be able to see shop passwords and PINs, for the owner and staff to change their own password and PIN, a history of "which password / PIN was used", and both Password and PIN on the login screen.
**Decision**:
- **Values are never viewable.** Passwords and PINs stay one-way hashes. Nobody can read them, the super admin included, and no history keeps them. Showing them would mean storing them reversibly; one leaked database or admin session would then expose every shop's login (people reuse passwords for WhatsApp, bank apps). The owner accepted this: a forgotten one is replaced, never read.
- **History** (`credential_changes`, additive migration `b8d0f2a4c6e9`): one row per set / changed / removed / reset of a password or PIN. Each row holds whose, `by_kind` (self | owner | super_admin | code), by whom, the IP, the user agent and when.
  - Written best-effort inside a savepoint (`credentials.service.log`), so a history failure never blocks the change itself.
  - Hooks: `set_own_pin`, `update_staff` (owner resets), the forgot-password code reset, the super admin's `set_password` / new `set_pin`.
  - `GET /credentials/history`: the owner sees the whole organisation; anyone else only their own. The super admin is never named to the shop ("software support").
- **Change own password**: `PUT /me/password {current_password, new_password (min 6)}` → 204, and a More tile with a sheet (current, new, confirm). The PIN is still changed / removed from More → Set quick PIN.
- **Super admin**: `POST /admin/shops/{id}/owner-pin {pin, user_id?}` sets a new PIN for the owner (or the user picked for the password reset). `GET /admin/shops/{id}/credential-history` shows the shop's history. Both appear in the shop's sheet (`AdminCredentials.tsx`).
- **Login**: Password / PIN tabs are always shown. The PIN tab no longer needs an earlier login on that phone: it asks for the mobile number when it does not know it.
**Consequences**: nothing changes for existing logins or data. The history starts empty and fills from now on. Shop owners can now audit who changed whose password.

## ADR-087 · 2026-11-15 · Accepted · Repairs: own technician or outside lab, delete, reports; Edit / Delete on more rows
**Context**: the owner asked for several things:
- Edit / Delete on every row;
- every repair (from the Repairs module or a phone's page) to start with a choice: the shop's own technician, or an outside lab (what was sent, the problem, the price, when back, paid, owed);
- delete for a repair sent by mistake;
- full reports for both — every job, customer / shop phones, udhaar, profit / loss, parts, debit / credit, per lab — with download / share, also in the business overview and audit.

Already there: repair jobs, lab trips (`repair_dispatches`, ADR-044), lab stats / detail, and the audit's repairs section.
**Decision**:
- **New repair** (`NewRepairPage`):
  - The first choice is **Who will repair it**: the shop's technician (`GET /repairs/technicians`; optional) or an outside lab (party picker of kind technician, what to do, the agreed price, back by). The lab path creates the job and then the existing lab trip.
  - `?device=` repairs the shop's own phone. A phone's page **Send to repair** now opens this form instead of a bare event.
- **Delete a repair**:
  - `POST /repairs/{id}/cancel {reason}` (owner / manager; new status `cancelled`, closed).
  - It reverses the advance's ledger group, cancels an open lab trip, and brings the shop's own phone back to stock (`repair_returned`).
  - It is refused once delivered, or once a lab charge was booked.
- **Reports** (`repairs/report.py`, the shared A4 page; owner / manager): `GET /repairs/report` and `GET /repairs/labs/report?lab_id` (pdf / xlsx; the default is this month).
  - Shop repairs: figures; every job with its bill, paid, udhaar, parts, lab charge and profit; by status; by technician / lab; who owes; parts used.
  - Labs: per lab and every trip.
  - Deleted repairs are left out.
  - A reports card sits on Repairs (with a period picker); there are downloads on Repair labs and on each lab.
- **Business overview**: a repairs block (taken in, customer / own, given back, open, at a lab, bills, profit), as a card and a report section.
- **Edit / Delete** (`BillActions`, generalised): repairs (rows and the job page) and payments (rows; Edit opens the khata), as well as sales and purchases. Expenses already had cancel.
**Consequences**:
- No migration; `cancelled` is a new value in a string column.
- The audit's repairs section counts every job, including deleted ones. The new reports leave deleted ones out.

## ADR-086 · 2026-11-15 · Accepted · Edit / Delete on every sale and purchase row
**Context**: the owner asked how to delete a purchase or a product, and asked for small Edit and Delete buttons on every sale and purchase row, and Delete in the bill's own view, for bills entered by mistake. The ledger is append-only; void (Cancel this bill) already existed, but only on the bill's page.
**Decision**:
- `BillActions` sits beside each row of the Sales list and the Purchases list (not on deleted bills):
  - **Edit** opens the bill, where its fixes live.
  - **Delete** (owner / manager) asks for a reason and calls the existing `POST /sales|purchases/{id}/void`.
- The words change, the behaviour does not. "Cancel this bill" becomes **Delete this bill**, and status `void` reads **Deleted**. The help explains that the bill stays in the record with who, when and why, and is reversed in stock, khata and galla.
- The backend refusal for a bill whose phone has moved on stays as it was; its message is shown in the sheet.
**Consequences**: no API or data change. A deleted bill is still listed, marked Deleted, without the buttons.

## ADR-085 · 2026-11-15 · Accepted · Locked phones (iCloud / Google FRP): bought for parts or sold as they are
**Context**: shops buy locked phones (mostly iCloud-locked iPhones) for their parts or to sell them on as they are. Their IMEI often cannot be seen. The owner asked for a separate, short purchase form (brand, model, cost, colour, common iPhone details; the rest optional, payment as usual), a separate place in stock, and reports.
**Decision**:
- **Data**: `devices.lock_type` (`icloud` | `google` | `other`; None = a normal phone). Migration `f6b8d0a2c4e7` adds it as a nullable column.
  - Without an IMEI, the unit is identified by its serial, or by a code the shop makes (`LCK` + 12 hex), stored in `imei1` like a Wi-Fi tablet's serial. It gets its own barcode as usual.
- **Buying**: no lock check (`require_lock_check` is skipped for a locked unit) and no PTA; everything else goes through the usual purchase and payment, unchanged.
  - The UI is `LockedLineSheet`, from **+ Locked phone (iCloud / FRP)** in the purchase. It has the lock, brand (Apple first), model, storage, colour, cost and asking price, with IMEI / serial / RAM / shelf under More details.
- **Stock**:
  - `stock-status` counts `locked` separately, and they are not counted as available.
  - `GET /devices?locked=` and the stock export take a `locked` filter.
  - The stock page has a **Locked** card that filters the list; the overview's stock alerts include them.
  - Every paper says the lock (`devices.types.lock_text`): the stock CSV / Excel condition column, the A4 stock list, the tally page and Excel, stickers, and bills.
- **Selling**: a locked unit is sold as it is. It has no "not cleared" lock check, so the ADR-038 rule does not stop it, and the bill names the lock.
- **Used for parts**: new status `used_for_parts` and event `used_for_parts`, reached from in stock or faulty.
  - `POST /devices/{id}/use-for-parts {parts, note}` (owner / manager) posts Dr COGS / Cr Inventory at the unit's cost, so the cost reaches the profit report.
  - The event keeps the parts and the note. It cannot be undone.
- **Lock removed**: `PATCH /devices/{id} {lock_type: null}` makes it a normal phone; Correct IMEI then sets its IMEI.
- **On the phone's page**: `LockedPanel` shows the lock and the two actions. The PTA "Unknown" and "Lock not checked" chips are hidden for a locked unit.
**Consequences**:
- Existing phones are unchanged.
- The parts taken out are recorded on the phone's history; they are not added to a spare-parts stock. That can come later if the shop wants a parts inventory.

## ADR-084 · 2026-11-15 · Accepted · Business overview and shop audit as detailed A4 reports
**Context**: the owner asked for detailed A4 PDFs of the shop audit and the business overview, for the selected filter, to print, keep in a file, or present.
- The audit's printable report already existed, but its header was bare (name only) and wide tables did not wrap.
- Its download on the audit overview covered only two sections.
- The business overview had no report at all.
**Decision**:
- **Shared A4 page**: `exports/a4.py`.
  - `page()` shows the shop's header (name, address, number, NTN, the period, who printed it and when), figure boxes, then sections: a table with notes and a count.
  - Type size and padding shrink as columns grow, and text wraps. Table headers repeat, a row never splits, negatives are red, and a footer line ends the page.
  - `workbook()` produces the Excel: a Summary sheet plus one sheet per section, set to print on A4.
- **Shop audit**: `report.printable` uses this page, so every audit print gets it. The audit overview gets a **Full shop audit report (A4)** card: every section in `detail` mode for the selected period, as PDF or Excel.
- **Business overview**:
  - `GET /reports/overview/export?date_from&date_to&format=pdf|xlsx`. It is `overview(full=True)`, so payments by person, dues and recent activity are not cut to the top 10.
  - The report has: figures; sales / purchases / returns; this month; received from; paid to; who owes; whom the shop owes; models sold (with profit) and bought; stock now; people; module totals; recent activity.
  - It needs `REPORTS_ALL`. Profit appears only with `VIEW_COST`.
  - On the overview screen: Download / Share with the period.
- `DownloadButton` takes `formats`, so a report without a CSV does not offer one.
**Consequences**: no data change. Every audit printout looks different (better) from now on.

## ADR-083 · 2026-11-15 · Accepted · A shop's own name for CP ID phones; a trend icon for profit
**Context**: CP ID phones are no longer allowed in Pakistan, yet shops still hold and trade them. In their reports, shops want their own word or mark instead of "CP ID". The owner also asked for a better profit icon on the home screen.
**Decision**:
- **Storage**: `shops.device_prefs.cpid_label` (≤ 20 characters; empty or "CP ID" means the default). `devices.types.cpid_label(shop)` and `pta_out(value, label)` read it.
- **Where it applies**: the tally sheet (page and Excel), the A4 stock list and price lists (`stock_sheet`), the stock CSV / Excel (the `pta` column; other PTA values stay raw), stickers, and receipt lines.
- **In the app**: `lib/cpid.ts`, run from the Shell, overrides `stock.pta.cpid` / `wa.pta.cpid` in every language from the shop's setting.
- **Settings**: under Device settings, a text box plus marks (★ ◆ ● ▲ ■ ✦ ♦ ✱ C S) and a CP ID reset. Sent together with the other device preferences.
- **Unchanged**: the stored value stays `cpid`. Bulk export / import keep "CP ID" so a backup stays re-importable.
- **Home profit card**: TrendingUp in green, or TrendingDown in red for a loss, instead of the piggy bank.
**Consequences**: no migration. A shop that sets nothing sees "CP ID" as before.

## ADR-082 · 2026-11-15 · Accepted · PTA check: open DIRBS with the IMEI copied, save the answer
**Context**: the owner asked whether PTA's DIRBS check (an IMEI box and "I'm not a robot") can open inside the software.
- It cannot: `dirbs.pta.gov.pk` sends `X-Frame-Options: SAMEORIGIN`, so it may not be framed.
- Its reCAPTCHA works only on PTA's own domain. Getting around it is neither possible nor allowed.
**Decision**:
- **PTA check** (`features/stock/PtaCheck.tsx`), on a phone's page and next to PTA status in the add-phone sheet:
  - copies the IMEI and opens DIRBS in a new tab or the system browser;
  - or opens `sms:8484?body=<IMEI>`;
  - then asks what PTA said: Approved / Non-PTA / Blocked.
- **On a phone in stock**, `POST /devices/{id}/pta-check {result, via}` records a new neutral event `pta_checked` (result, via, the status before). Approved / Non-PTA set `pta_status`; Blocked is recorded only. Any role that can transact may call it.
- **While buying**, the answer sets the sheet's PTA choice. Blocked shows a warning.
- No migration (`device_events.type` is a string). Tests never call PTA (the e2e stubs the site).
**Consequences**: the check stays the shopkeeper's own, on PTA's site. The app makes it two taps and keeps the result on the phone's history.

## ADR-081 · 2026-11-15 · Accepted · Returning a bought phone to its seller, with the money worked out
**Context**: a phone bought from someone may turn out faulty, or the shop may not want to keep it, and it goes back. The owner asked:
- should the bill be cancelled? (No: cancel means the deal never happened.)
- the record must show it was bought, then returned;
- the money must settle, sometimes with a cut. Example: a 50,000 phone with 25,000 paid. On return, the 25,000 paid comes back and the 25,000 owed disappears, so the balance is zero.
`POST /returns/purchase` already returned lines (inventory out, `returned_to_supplier` event, party debited at value, an optional refund). The UI only asked for a refund amount, with no explanation and no cut.
**Decision**:
- **Cut**: `PurchaseReturnIn.cut_amount`, saved as `kept_amount`. The seller takes the goods back for less. The party is debited with value − cut; the cut is debited to COGS ("Cut on return"), so it reaches the profit report. The cut cannot exceed the value, and the refund cannot exceed value − cut.
- **UI**: `PurchaseReturnSheet`, opened from the purchase bill, or from the phone's page as **Return to the seller** (`?return=<device id>` preselects that phone). It has:
  - the reason as Faulty / Don't want / Other, plus a note;
  - the cut;
  - a worked statement: value; still owed on this bill (cancelled first); still owed after; the seller gives back;
  - **Received now** (cash or bank), with the rest shown as staying in the seller's khata;
  - "balance zero" when it is all settled.
- No migration and no change to an existing return; a cut of 0 behaves exactly as before.
**Consequences**: Cancel this bill stays for bills entered by mistake. Returns keep the purchase and the phone's history.

## ADR-080 · 2026-11-15 · Accepted · Login security: approved devices and staff login hours
**Context**: shopkeepers worry that anyone who learns a password, including a salesman, can log in from anywhere and see sensitive data. They want something free (no SMS). The options considered:
- device approval;
- staff login hours;
- Authenticator 2-step for the owner;
- fingerprint only;
- an IP lock, rejected because IPs change in Pakistan;
- SMS OTP, rejected because it is paid.
The owner chose the recommended first set.
**Decision**:
- **Device key**: every request carries `X-Device-Key`, the app's own random key in localStorage (`lib/deviceKey.ts`). The server stores only its SHA-256 (`trusted_devices`).
- **Rules** are in `organisations.login_rules` (JSON, empty = off): `device_approval`, `hours_on`, `hours_from` and `hours_to` (HH:MM, may run past midnight). Both rules are off by default. Neither applies to the owner or the super admin.
- **`security.guard_login`** runs for every new sign-in, inside `auth._tokens(method)`: password, PIN, fingerprint, passkey and reset; not signup or resumed. In order:
  1. Outside the hours: `403 outside_hours`.
  2. With device approval on:
     - no key (an old app): `device_unknown`;
     - an approved device: the login session gets its `device_id` (new nullable column on `login_sessions`) and the login goes ahead;
     - a rejected device: `device_rejected`;
     - otherwise the device is recorded or re-asked as pending: `device_pending`, with a message telling the staff member to ask the owner. The login page shows the server's message.
- **`guard_refresh`** applies the hours when a login is renewed, so an open login stops within the access-token lifetime (30 min).
- **Owner screens**:
  - Routes (`/security`, `MANAGE_STAFF`): rules; devices with approve / reject / revoke; `logout-staff`, which ends every non-owner session.
  - **Take back** ends that device's sessions at once.
  - Switching a staff member off ends all their sessions.
  - UI: More → Login security (`LoginSecurityPage.tsx`) and a home banner "N new phones waiting".
- Migration d4f6a8c0e2b5 (additive): the `trusted_devices` table plus two nullable columns. Nothing is deleted; statuses change.
**Consequences**:
- With device approval on, a cleared browser or a reinstalled app is a new device and needs the owner once more.
- Logins already open when the rule is switched on continue until they end; the owner can end them all with Log out all staff.
- Owner 2-step (Authenticator) is left for later.

## ADR-079 · 2026-11-15 · Accepted · WhatsApp entries: a standard group message, read back into the forms
**Context**: shops post every sale, purchase, payment and len-den in WhatsApp groups with the staff, and one person types them into the software. Each message is written differently, often with a photo of the IMEI or the box. The owner asked for standard templates that are easy for the writers and for the person entering.
**Decision**:
- **One standard message** (`lib/waMessage.ts`): a title line (`*SALE*`, `*PURCHASE*`, `*PAYMENT RECEIVED*`, `*PAYMENT PAID*`, `*LEN DEN*`), then `Key: value` lines. The keys are English so the format stays the same in every language.
- **The reader is forgiving:**
  - Roman Urdu / Urdu keys, any order, and WhatsApp bold;
  - amounts as 1,25,000, 125k or 1.25 lakh; the method after Paid;
  - an IMEI found anywhere, only if the check digit is valid; a mobile number found anywhere;
  - model, storage, RAM, condition and PTA read from the model line;
  - for a purchase, Price counts as the cost; Udhaar gives Paid;
  - lines it cannot read are shown, never guessed.
  It is unit-tested (`waMessage.test.ts`).
- **`/whatsapp`** (More → WhatsApp entries) has two parts:
  - *Write a message*: a few boxes and Scan for the IMEI, which build the standard message. *Send on WhatsApp* opens `wa.me/?text=`; *Copy* and *Copy blank form* copy it.
  - *Enter from a message*: paste the message, or read the IMEI from a photo with `scanPhoto`. The app finds the phone by IMEI and the person by number or name (`/parties/by-phone`, `/parties?q=`), then opens the usual form already filled. The purchase line is matched to the catalogue (brand by name or alias, model by the longest name in the text, storage by name); its sheet opens filled, and the kind comes from the person (dealer → supplier, else walk-in). A payment or len-den opens `PaymentForm` with the person, direction, amount and the len-den flag.
- **Filling the forms**: `seedDrafts(prefix, values)` (`lib/draft.ts`) hands values to the form's `useDraft` keys once. The forms open at step 2 (`?step=2`), so the step-from-URL logic keeps them there. The value is read in the initializer and forgotten in the effect, because React may run the initializer twice.
- **Nothing is saved by this screen.** The person checks the usual form and saves it, with every usual check (verification, lock checks, prices, permissions). There is no backend change and no migration.
**Consequences**: the message format is a convention people can also type by hand. The reader accepts what it can and shows the rest.

## ADR-078 · 2026-11-15 · Accepted · Stock lists on A4, and price lists for staff and customers
**Context**: the stock page's PDF (card / table / grid / list, with the picked fields) was one wide table. The app's PDF is A4 portrait, so with many fields it ran off the page; no PDF printed properly on A4. The owner also wants to send the stock with the asking price: one list for the staff (every detail) and one for customers.
**Decision**:
- `exports/stock_sheet.py` renders `/exports/stock?format=pdf` when the page's fields are given. The layout matches the tally sheet:
  - A4 portrait;
  - a header with the shop, the date and who printed it;
  - figures: phones, brands, models, the total at asking, and the total at cost (only when cost is picked and allowed);
  - By brand / By model tables;
  - every phone grouped brand → model, one row each: # | IMEI / IMEI 2 / serial | every other picked field as "label value", wrapping | asking / cost.
- `copy=staff`: every field and the asking price; no cost, no seller. `copy=customer`: customer fields and the price, in-stock phones only; no IMEI, serial, barcode, cost, seller, days or status. Both keep the page's search, filters and order. They are available as PDF, Excel and CSV (`stock-prices`, `phones-for-sale`) to every role, since neither has a cost.
- The generic report PDF (`_printable`) is always A4 portrait. More columns get a smaller type and wrap, the header repeats, and rows are not split.
- The generic Excel prints on A4 (landscape over 6 columns), one page wide, with the header row on every page.
- UI: a **Price lists** button beside Download on the stock page opens the two copies, each with Print (A4) and Download / Share.
- The app's own A4 PDF (`printPagePdf`) lays the page out 190 mm wide and places it 10 mm from the left and right edges (owner 2026-11-15: "left right space"), so nothing touches the paper's edge; nothing is shrunk.
**Consequences**: no data change. The stock CSV / Excel with the page's fields are unchanged apart from the print setup.

## ADR-077 · 2026-11-14 · Accepted · Stock tally staff copy, given to staff only with the owner's permission
**Context**: the owner wants an A4 tally sheet to hand to the staff with no amount on it: no cost, no asking, no lena / dena. A salesman should download it only after the owner accepts their request. Until now any logged-in user could download the full tally sheet.
**Decision**:
- `GET /exports/stock-tally?staff=true` gives the staff copy (`tally.page / workbook(..., blind=True)` and the csv). It has no cost, asking, stock value, to get / to give, cash or seller. The title is "Stock tally sheet (staff copy)" and the file name is `stock-tally-staff`.
- **Access:**
  - Owner and manager (`REPORTS_ALL`) get either copy.
  - Any other role gets 403 unless the latest request is approved, and then always gets the staff copy.
- New table `staff_access` (migration c8e2a4f6b0d1, additive): shop, user, kind (`stock_tally`), status pending / approved / rejected / revoked, requested / decided at / by. Nothing is ever deleted.
- **Routes** (`/staff-access`):
  - `GET /stock_tally`: the owner gets `requests`, the latest of each staff member that is pending or approved;
  - `POST /stock_tally/request`: asking twice keeps one request;
  - `POST /requests/{id}/approve|reject|revoke`: owner only (`MANAGE_STAFF`); a request already answered gives 409.
  - Approval lasts until the owner takes it back.
- **UI:**
  - The tally card shows the owner / manager the full copy and the Staff copy, plus the requests with Allow / Say no / Take back.
  - Staff see Ask the owner, then the waiting state, then the staff copy only.
  - The owner's home screen shows "N staff asked for the stock tally sheet".
**Consequences**:
- A salesman who downloaded the full sheet (live since ADR-075, the same day) now needs the owner's approval.
- The stock-worth page itself is unchanged for staff (asking-price value, as before).

## ADR-076 · 2026-11-14 · Accepted · Business overview: every figure on one screen
**Context**: the owner asked for one dashboard with the figures they check daily:
- total sale, purchase, credit and debit; phones sold and bought with the paid / udhaar split;
- customers and dealers, total and new; payments received and paid, and from / to whom;
- payment reminders, this month's sales and expenses, customer due;
- top sales with profit, top purchases, stock alerts, recent activity, module counts;
- return amount, udhaar given and collected.

Each card needs "View details". 2–3 shops run live installs, so existing data must not change.
**Decision**:
- `GET /reports/overview?date_from&date_to` (`reports/overview.py`) is read-only and needs owner / manager (`REPORTS_ALL`). It reuses `day_report` (period and month-to-date), `top_sellers` and `stock_status`. It adds:
  - the paid / udhaar split of sale and purchase bills;
  - payments by person;
  - people counts (new = `created_at` in the period);
  - dues from the parties' balance (top 10 each way);
  - returns, module counts, the last 12 audit entries, and phones in stock for more than 60 days.
- Profit is `null` without `VIEW_COST`.
- It is not behind the `reports` module: the same profit is already on the home screen for every plan.
- UI: `/overview` (`OverviewPage.tsx`), with a period picker and 13 cards. Each card links to its screen; each person row links to `/parties/{id}`. It is reached from the home screen and **More**.
**Consequences**:
- No migration, no write, no new setting.
- Received / Paid out and the people lists count `payments` rows plus the money paid on the bill itself (a bill's paid less what later payments put on it; `at_bill`). Walk-in sales are one row with no person.

## ADR-075 · 2026-11-14 · Accepted · A stock tally sheet for A4, and sharper PDFs
**Context**: the shop counts stock by hand and needs a PDF / Excel with every field, a header with the shop and its figures, and counts by brand and model. The stock export's PDF put every field on one line, so it did not fit A4. The app's PDF drew the whole page once and shrank it to the phone's canvas limit, so long reports came out blurred.
**Decision**:
- `GET /exports/stock-tally?format=pdf|xlsx|csv` (`exports/tally.py`), read-only, over the phones the shop holds (in stock, faulty, in repair, approval, on loan).
  - **Print page:** A4 portrait. The header has the shop, address, number, NTN, date and who printed it; 10–13 figure boxes; By brand / By model tables. Then every phone grouped brand → model, two lines a phone so every field fits, with a Found box and a Note column. The table header repeats; rows never split. Then the items with Counted, and signature lines.
  - **Excel:** Summary / Phones / Items sheets. Phones has one column per field, Found, filters and frozen panes, and prints A4 landscape fit to one page wide with the header row repeated.
  - Cost and cash appear only with `VIEW_COST`.
- **App PDF** (`printPagePdf`, A4): page breaks are still found on the shrunk drawing (never through a line). Each page is then drawn again on its own at 2× and added to the PDF, so every page is sharp whatever the length. The thermal receipt path is unchanged. If a page cannot be drawn alone, the old shrunk slice is used.
- UI: a **Stock tally sheet** card (Print (A4), Download / Share) on the stock-worth and stock-count pages.
**Consequences**: every A4 report the app saves as PDF is now sharp, not only the tally.

## ADR-074 · 2026-11-14 · Accepted · Login sessions; the owner sees and ends them when the super admin allows
**Context**: the owner wants to know where the software is logged in, who is active, and with what login time and activity. This is visible to the owner only when the super admin allows it. Asked choices:
- the owner can see **and** log out a device;
- logins are recorded always, and shown only when allowed.
**Decision**:
- **Sessions.** New table `login_sessions` (additive migration `a9c1e3f5b7d9`): user, organisation, method (password / pin / fingerprint / passkey / signup / reset / resumed), IP, user agent, started, last seen, ended, ended by, reason.
  - A sign-in starts a session; access and refresh tokens carry its id (`sid`).
  - The refresh keeps the sid.
  - A token from before (no sid) gets a session at its next refresh (`resumed`), so nobody has to log in again.
  - Starting, touching and ending a session is best-effort: it never blocks a login or a request.
- **Each request.** An ended session's token is refused with `session_ended`, and its refresh too. `last_seen_at` is written at most once a minute per session. `/auth/logout` ends the caller's own session, and the app calls it on logout.
- **Owner page.** `/api/v1/login-activity` lists the sessions (online = used in the last 5 min) and `/{id}/end` ends one. It is owner-only (`Cap.MANAGE_STAFF`).
- **Gate.** The routes sit behind the new module `login_activity`, which is in no plan (`OPT_IN`): the super admin switches it on per shop in the modules card. The More tile shows only then.
- **UI.** More → Login activity: Online now / Logged in / Ended, device text from the user agent, "What they did" → Staff → Activity for that person, **Log out this device**.
- Times are returned with UTC.
**Consequences**:
- The owner's tile appears after their next login once the module is on, because the plan is read at login.
- The IP is the one the server sees (proxy headers on).
- There is no geolocation.

## ADR-073 · 2026-11-14 · Accepted · A purchase price is changed as a typing mistake (cash) or a real change (khata); a wrong len-den is cancelled and re-entered
**Context**:
- **Purchase price typed wrong.** A customer's phone was entered at 40,000 paid 40,000, but 45,000 was really paid. "Change purchase price" (ADR-063) put the 5,000 on the seller's khata, as if the shop still owed it. The reverse happens too: typed 30,000 for a 25,000 phone.
- **Len-den the wrong way.** A len-den was entered as "taken" when the money was "given", and could not be undone.
**Decision**:
- `POST /purchases/cost` takes `mode`:
  - `khata` (the default, as before): the price really changed, and the difference is owed.
  - `paid`: a typing mistake, where the money paid at the purchase was the corrected price.
- In `paid` mode, the same correction group also posts the difference between the khata and the money account: more paid → out of the account the bill was paid from (or the default cash); less → back into it. The seller's khata nets to nothing.
  - `purchases.paid` and the payment detail follow.
  - It is refused when less than the new price was paid at the purchase.
  - It is dated today when that day's cash is closed.
- The sheet asks **Why is it changing?** (Typing mistake / The price really changed) before saving, and shows the effect on the galla or the khata.
- Len-den: each posted entry has **Cancel** (owner / manager) with a reason. It uses the existing payment void, which reverses it; the entry stays in the list crossed out. **Cancel and enter as Gave / Took money** opens the other side with the same amount.
**Consequences**:
- Old API calls without `mode` behave as before.
- The cancelled entry is never deleted.

## ADR-072 · 2026-11-13 · Accepted · A salesman sees today's cash in hand and bank only
**Context**: the owner wants a salesman to see only today's cash in hand and bank money. The salesman should not see the galla / bank totals, other days, or account balances.
**Decision** (roles without `VIEW_COST`: salesman, technician; owner / manager unchanged):
- `/reports/dashboard`:
  - `cash_in_hand` (all accounts' balance) is `null`;
  - new `today_cash` and `today_bank` give today's net movement (in − out since the shop day began) on cash accounts and on bank / wallet / cheque accounts. They are returned for everyone.
- `/reports/day` and `/exports/day` serve today only for these roles, whatever dates are asked.
- `/ledger/accounts` returns names (for picking) with `balance` and `opening_balance` as `null`. The cash book was already manager-only.
- Home: the salesman has no period picker. The cash tile is **Cash in hand today** with **Bank / online today**, linking to today's hisaab, and the donut uses today's cash.
- Hisaab: no period picker for a salesman.
**Consequences**: the owner sees exactly what they saw before.

## ADR-071 · 2026-11-13 · Accepted · CP ID as a PTA status; the purchase's person from everyone; an existing number is offered
**Context**: the owner asked for three things:
- CP ID as a PTA option;
- a way to put the SIM lock on phones already added;
- a fix for "Change dealer / customer" on a purchase. It listed dealers only, so a customer could not be found, and "New person" said the number was already saved without showing whom.
**Decision**:
- **CP ID.** `PtaStatus.CPID = "cpid"`. The column is text, so no migration.
  - It appears in the add / edit form, the ID check, the stock filter, the sticker, the bill and the bulk import ("cpid", "cp").
  - It does not ask for SIM time (only Non-PTA / JV do).
- **SIM lock on old phones.** It is set by **Edit details** on the phone page (ADR-070's field is in the edit form).
- **Purchase's person.** The change sheet's picker lists everyone, with no kind filter, so a dealer bill can move to a customer and the other way.
- **Existing number.** When a new person's number is already saved (`party_phone_exists`), the person form looks it up and shows **Use this person**. This works in every picker.
**Consequences**: the purchase keeps its own kind (dealer / customer) when its person changes; only the person moves.

## ADR-070 · 2026-11-13 · Accepted · A phone's SIM (carrier) lock, for information
**Context**: shopkeepers want to know which phones are locked to a network (US / Japan / UK carrier phones), for both iPhone and Android.
**Decision**:
- Additive migration `e7a9c1d3f5b8` adds `devices.sim_lock` (`unlocked` | `locked`, nullable) and `devices.sim_lock_carrier` (≤ 40, nullable).
- It is set when stock is added (any SIM-taking unit) and in Edit details, with network chips (AT&T, T-Mobile, Verizon, Sprint, Cricket, Docomo, KDDI / au, SoftBank, EE, Vodafone) or free text.
- It shows:
  - in the review before saving;
  - as a chip on the phone's page;
  - as a stock list field;
  - in the Download / Share column "SIM lock".
- It is separate from the lock checks (`lock_checks.carrier`), which stop a sale when not cleared. The SIM lock never stops a sale.
**Consequences**: empty means "not checked"; old phones stay empty until edited.

## ADR-069 · 2026-11-13 · Accepted · The ID check keeps an optional photo of the seller's thumb impression
**Context**: shopkeepers want the seller's thumb on record when buying a used phone, as an option. A real biometric match against NADRA needs a NADRA-licensed scanner and NADRA's BVS service, which a shop app cannot use.
**Decision**:
- Additive migration `d5f7b9c1e3a6` adds `verifications.thumb_path` (nullable).
- The verification form has a **Thumb (optional)** photo tile. The seller presses an inked thumb on paper or in the declaration's box; the shop takes a photo. The file is shop-scoped like the CNIC photos.
- It is not in `REQUIRED_FOR_CLEAR`: it never holds the check back or changes `missing`.
- The printed declaration gets a **Thumb impression** box (34 × 38 mm). It holds the photo when there is one; otherwise it stays empty for an inked thumb on the paper.
**Consequences**:
- A fingerprint scanner could later fill the same `thumb_path` with its image without a schema change.
- Matching or verifying a fingerprint is out of scope.

## ADR-068 · 2026-11-13 · Accepted · A person's phones by brand and model, with group pay / receive
**Context**: on a customer's or dealer's page, the shopkeeper wants to see:
- which brands and models, and how many;
- per phone what is left to give / to get, with totals per model, per brand and in all;
- everything clickable, with pay / receive at each level and a ledger for everything.
**Decision**:
- The existing `/parties/{id}/units` rows gain `brand_id/name` and `model_id/name` (additive).
- `PartyUnits.tsx` shows the grand totals (bought / sold with their agreed sums, still to pay, still to get) and a **By brand and model** view (the default) next to **One list** (the old list, unchanged; the choice is kept per device).
  - Brand → model → phones. Each level shows its count and what is left to give / to get.
  - Pay / Receive on a brand or model sends one payment allocated over its open bills, oldest first, each up to what it has left; a bill shared by two phones is taken once. `PaymentForm` gains `allocations`.
  - Each phone keeps its own Pay / Receive. A phone opens its page (its money ledger `UnitMoney` and history). The person's khata (statement) stays as it is.
- No new money rules, no migration.
**Consequences**: a group payment larger than the open bills leaves the rest on the khata, as an unallocated payment does today.

## ADR-067 · 2026-11-13 · Accepted · What was paid at a purchase can be put right, even after its phones are sold
**Context**: in a live shop a salesman entered purchases as "paid in full in cash" that really came on udhaar. Some of those phones were already sold. The owner needs the dealer's khata to show what is owed and the cash to be right, without disturbing the sales.
**Decision**:
- `GET /purchases/{id}/paid` returns `paid_at_purchase`, `paid_later` (payments allocated to the bill later) and `max_at_purchase`.
- `POST /purchases/{id}/paid {paid_now, payment?, due_date?, reason}`. Owner / manager only (`Cap.VOID`).
- Nothing is erased. One correction group (`purchase_paid_change`) moves the difference:
  - less paid: debit the money account the bill was paid from, credit the seller's khata;
  - more paid: debit the khata, credit the chosen account (cash / online / cheque).
- The group is dated like the purchase; when that day's cash for that account is already closed, it is dated today.
- `purchases.paid` moves by the difference; payments made later stay.
- The bill's payment details follow: removed at 0, amount updated when lowered, added for a non-cash extra.
- An optional new promised date is set.
- Each phone gets a neutral `corrected` event (`field: paid`), and an audit row is written.
- The phones' status, cost and sales are not touched, so it works after a sale.
- Refused for a purchase made by an exchange (its money is the trade-in's) and for a voided one.
- UI: **Change what was paid** on the purchase page (opens with `?paid=1`) and on the phone's page (also a sold phone). The sheet has **Nothing paid (all udhaar)**, **Paid in full** or an amount, how the extra was paid, a promised date, a live effect line and the reason.
- No migration.
**Consequences**: a correction dated today (closed day) shows in today's cash, not the purchase day's. The memo names the purchase.

## ADR-066 · 2026-11-12 · Accepted · A faulty phone says what is wrong, stays in stock and can be sold; a model link filters by id
**Context**: in a live shop:
- "iPhone 17" in the stock summary opened the 8 "iPhone 17 Pro Max" too: the link searched the model's name.
- "Mark faulty" said nothing about the fault.
- A faulty phone left the stock list (only the Faulty card showed it) and could not be sold.
**Decision**:
- **Model link.** The stock summary and the audit's products page open `/stock?model_id=…&model=…`. The stock page filters by `model_id`, shows a "Model: X" chip with **Show all**, and the Download / Share export follows it. No backend change; `list_devices` already took `model_id`.
- **Faults.**
  - Additive migration `c3e5a7b9d1f4` adds `devices.faults` (JSON, nullable).
  - `marked_faulty` with `data.faults` stores the list: trimmed, de-duplicated, 12 at most, 40 chars each. `faulty_cleared` empties it.
  - `types.FAULTS` lists 24 common faults with en / ur names. `/devices/options` returns them plus the shop's own words already used.
  - A faulty phone can be marked again to change its faults (`FAULTY → marked_faulty → FAULTY`).
  - The sheet has the chips, an "Another fault" + box and a note.
- **Faulty is stock and sellable.**
  - New transition `FAULTY → sold`. The sale accepts a faulty unit.
  - `list_devices(status=in_stock, with_faulty=true)` lists in-stock and faulty units. The stock page's default view and the sale's picker use it; plain `status=in_stock` is unchanged for every other caller.
  - Cards, rows, the phone's page and the sale line show a red "Faulty: …" chip.
  - The bill prints "Sold as faulty: …" under the unit.
  - The status cards keep their own counts ("Available to sell" still excludes faulty; "Damaged / faulty" counts them).
**Consequences**:
- A phone marked faulty before this change has no list of faults (shows "Faulty" only) until it is edited.
- The faults stay on a sold phone so its bill keeps saying so.

## ADR-065 · 2026-11-12 · Accepted · A sale asks who is buying; the customer can be changed after the sale
**Context**: a salesman left a sale on "Walk-in customer" by mistake (every sale started as walk-in). The owner wants the customer search in front, walk-in as a deliberate tick, and the customer changeable after the sale, so the phone's history shows who took it.
**Decision**:
- **Sale form.** The customer box ("Who is buying?") shows the search directly, with a "Walk-in customer (no name)" checkbox under it.
  - **Complete sale** stays off until a customer is chosen or walk-in is ticked.
  - Udhaar / installments already required a customer.
  - Frontend only.
- **After the sale.** `POST /sales/{id}/customer {party_id, reason}`, owner / manager only (`Cap.VOID`).
  - Nothing is erased. One correction group (`sale_party_change`), dated like the sale:
    - walk-in → customer: the bill shows in the customer's khata as bought and paid (debit and credit the same party; net nothing). The cash came in at the sale.
    - customer → customer: the bill total and what was paid with it move from the old khata to the new one, as in ADR-056 for purchases.
  - The invoice's `party_id` changes.
  - Each phone gets a `corrected` event (`field: customer`). A still-sold phone's `current_party_id` follows.
  - An audit row is written.
  - Refused (`sale_has_later_money`) once a payment was allocated to the bill later, something was returned, there is an exchange or installment plan on it, or its extra cash went against the old person's udhaar.
- **UI.**
  - The bill page has **Put on a customer** (walk-in) / **Change customer**. It opens itself with `?change=1`.
  - The sold phone's page has **Change customer** (Classic button; beside "Sold to" in Smart / Tabs / Tiles).
- No migration.
**Consequences**:
- Cash sales need one more tap (the walk-in tick); this is intended.
- A bill already sent to FBR keeps its FBR record as sent.
- A walk-in bill put on a customer can then be returned through the normal return flow.

## ADR-064 · 2026-11-10 · Accepted · A person's mobile number is optional; "bought from" reads the bill
**Context**:
- Shopkeepers add many people with no number (walk-in sellers, one-time buyers), but the form required one.
- After "Change dealer / customer" (ADR-056), the stock list's "Bought from" still showed the old person.
**Decision**:
- Migration `b9d1f3a5c7e2` drops NOT NULL on `parties.phone`. Every existing row keeps its number. The unique `(shop_id, phone)` key stays (NULLs never clash), so a number is still unique when given.
- API: `phone` is optional on create and update, and `null` in responses.
- The form shows "Mobile number (optional)".
- Places that send WhatsApp or reminders already skip a person without a number. Printed slips print no number.
- `devices.with_source` and the `supplier_id` stock filter take a purchase bill's person from `purchases.party_id` (current). The `purchased` event still keeps who it was then.
**Consequences**:
- The bulk Excel import still asks for a number, because the number is its match key.
- Search by phone simply does not find people without one.

## ADR-063 · 2026-11-10 · Accepted · A phone's purchase price can be put right while the shop holds it
**Context**: shopkeepers type a wrong purchase price when adding stock. There was no way to correct it after saving.
**Decision**:
- `POST /purchases/cost {device_id, cost, reason}`. Owner / manager only (`Cap.VOID`).
- Allowed only while the phone's latest intake is a purchase bill and the shop still holds it (in stock, faulty, in repair, with a customer on approval, on loan), with no sale since.
- Nothing is erased: one correction group (`purchase_cost_change`), dated like the purchase, moves the difference between Inventory and the seller's party account.
  - Higher price: more to give the seller.
  - Lower price: less, or the seller owes the shop if it was already paid.
  - Cash never moves.
- The purchase line (`unit_cost`, `net_cost`), the bill's `subtotal` / `total` and `devices.cost_price` move by the difference. Lab charges already added to the phone's cost stay.
- A `corrected` device event (`field: cost`, from → to, reason) and an audit row are written.
- Phone page: **Change purchase price** (Classic button; beside the cost in Smart / Tiles). The sheet shows the effect on the seller's khata before saving.
- No migration.
**Consequences**:
- A phone already sold is refused (`cost_after_sale`): its cost is in that sale's profit. The way is a return, then the change.
- Items (accessories) bought on a bill are not covered yet: their cost sits in FIFO batches.

## ADR-062 · 2026-11-10 · Accepted · On udhaar, the part paid now keeps its own way of paying
**Context**: a sale or purchase on udhaar with something paid now always booked that part as cash. Shopkeepers often take or give that part by JazzCash / bank or a cheque and want it recorded.
**Decision**:
- When **Udhaar** is chosen and "Paid now" is more than 0, the form asks how that part was paid. The choices are Cash, Online and Cheque, with the same bank / TID / cheque fields as a normal payment (`PartPay` in `PayPicker.tsx`).
- The bill's `payment` is that part's details (`billPayment`). The API already accepted `payment` with `paid < total`, so the money lands in that account (bank / wallet / cheques) and `payment_details` keeps the reference.
- Frontend only. No API, data or migration change. The default stays Cash, so nothing changes unless it is chosen.
**Consequences**: the receipt and bill detail already show the payment's method, so the part paid now shows its way there too.

## ADR-061 · 2026-11-10 · Accepted · A phone's page has selectable styles over the same actions
**Context**: in shop testing, shopkeepers found the phone page hard to use: details, then actions, then customer, then history. They wanted the actions beside the values and the customer with the phone.
**Decision**:
- The page keeps its data and every action and sheet. `DeviceDetailPage` builds one list of actions (`Act`), the same buttons as before with the same rules.
- New styles in `DeviceLayouts.tsx` show the same facts with each action beside its value:
  - **Smart**: facts with inline actions, the people with what is owed and pay / receive, then history.
  - **Tabs**: Phone / Customer & money / History.
  - **Tiles**: tap a fact to change it.
  - **Compact**: a list with Sell pinned at the bottom.
- **Classic** is the old page, unchanged, and stays the default.
- The choice is per device (`localStorage` `device.style`).
- `UnitMoney` gains `historyOnly`, so the new styles do not show the money cards twice.
- Frontend only: no API, data or rule changes.
**Consequences**: every style has to be kept in step when an action is added to the page (add it to `acts`; unknown ones appear under "More actions" automatically).

## ADR-060 · 2026-11-10 · Accepted · Reserve stock for a customer without posting; a shelf for a phone; SIM time optional
**Context**: after ADR-059 the owner asked for reserve and shelf, and to make the SIM time of a Non-PTA / JV phone optional.
**Decision**:
- **Phone:**
  - New columns: `devices.reserved_party_id / reserved_at / reserved_until / reserved_note / reserved_by`.
  - `POST /devices/{id}/reserve` (in stock only, one hold at a time) and `POST /devices/{id}/release`. Each writes a status-neutral event, `reserved` / `unreserved`.
  - The status stays `in_stock` and nothing is posted.
  - The sale (`check_device_sale`) refuses a reserved unit for anyone else (`reserved_for_other`, walk-in included) and clears the hold when its customer buys it.
  - "Available to sell" excludes reserved units, and the stock screen has a **Reserved** card / filter.
- **Item:**
  - New table `accessory_reservations`, with fields `qty`, `fulfilled_qty` and `status` (open / done / released).
  - Reserving is limited to free pieces (`not_enough_free`).
  - The sale refuses selling pieces held for others unless the shop allows selling into minus (`reserved_stock`), and fills the buyer's own hold oldest first.
  - Release: `POST /accessories/reservations/{id}/release`.
- **Shelf:** `devices.location` (String 60). It is set on purchase, opening stock or edit, searched, filtered (`location`) and shown in the spec line and a "Shelf / place" field.
- **SIM time:** the SIM time of a Non-PTA / JV phone is optional (schema, edit, bulk import, form).
- **Change seller:** the phone page has "Change dealer / customer", which opens its purchase with the ADR-056 change sheet (`?change=1`).
- Migration `a7c9e1b3d5f8` is additive (nullable columns + new table).
**Consequences**:
- A hold does not expire by itself; the owner releases it.
- Reserving takes no advance; an advance is taken as a normal payment.
- A reserved unit can still go out on loan or to repair; the hold stays on it.

## ADR-059 · 2026-11-10 · Accepted · The stock screen's kind tabs, status cards and filters are read-only views over the existing statuses; "reserved" is not added
**Context**: an owner brief asked for the stock screen to show available / reserved / inspection / low / out / value, filters by status, source, age and cost, and filters kept when coming back from an item. The shops are live, so only gaps that are safe to add were in scope.
**Decision**:
- `GET /devices/stock-status`: counts units held by the shop (in stock, faulty, in repair, with a customer for approval, on loan).
  - **Available** uses the sale's own rule: in stock, ID check not pending / flagged, no lock `not_cleared`.
  - **Inspection** is an in-stock unit that the sale would refuse.
  - Items low / out use each item's `reorder_level`.
  - Value at cost (devices' cost + items' qty × avg cost) is for `VIEW_COST` only.
- `GET /devices` takes optional `sellable`, `inspection`, `cost_min / cost_max` (ignored for staff) and `supplier_id`. The search also matches the barcode / maker's code. Each row carries `source_party_id / name` (its latest purchase or branch intake), read in one query.
- The stock export can include a "Bought from" column.
- **Screen**:
  - Kind tabs: phones / tablets / watches filter the list; accessories / spare parts / other open the items screen with `?category=`.
  - Status cards that toggle a filter, and more filters (condition, PTA, age 30 / 60 / 90, bought from, cost range).
  - The kind, card, status, filters and sort are kept in `sessionStorage` for the tab, so returning from a phone restores them; a Shop Audit link starts fresh.
  - The phone page has a "Get / give" link to its open balances.
- Defaults, routes and the existing API fields are unchanged; no migration.
**Not done (would change transaction rules)**: reserving a unit or part of an item's quantity. There is no reservation in the app; the closest existing state is "with customer for approval", shown as its own card. Also not done: branch / shelf filters for phones (phones have no shelf), and a received-date range (age buckets cover it).

## ADR-058 · 2026-11-10 · Accepted · Open balances: one read-only view of lena / dena by phone, customer, dealer and technician
**Context**: an owner brief asked for one screen of what is still owed, both ways, by Mobile / IMEI, customer, dealer and technician, with drill-down and payment straight from a row. The audit found:
- The **Udhaar khata** shows one net balance per person, with no split, no dealer / technician tabs and no IMEI view.
- **Money on this phone** (`/devices/{id}/money`) and **a person's phones** (`/parties/{id}/units`) show one phone or one person at a time.
- Payments posted fine, and `PaymentForm` already took an allocation, but it sent a new Idempotency-Key on every try.
**Decision**:
- `GET /balances?view=imei|customer|dealer|technician&direction=&q=` (owner / manager, `VIEW_COST`), `balances/service.py`. It is read-only: nothing new is stored. Its sources are:
  - sale bills (`total − returned − paid`; below zero a return credit to give);
  - purchase bills (the same, the other way);
  - repair jobs delivered on udhaar;
  - repair-lab charges not paid (`final_cost − paid_now`);
  - a person's payments not on a bill, applied oldest first to their non-bill items (lab charges, return credits / repair jobs).
- What the bills cannot explain becomes one **Other** row per person, so each person's get − give equals their ledger balance and every amount is counted once.
- A phone's key is the single IMEI on the item. A bill with more than one phone goes under **Unallocated by IMEI**, never split.
- The tab follows the person's kinds: technician, then dealer (supplier / shop), then customer.
- The screen is `/balances` (**Udhaar → Get / give**, **More → Open balances**, owner / manager). A row opens its items; **Receive / Make payment** opens `PaymentForm` with the person, the direction, the amount and the bill.
- `PaymentForm`: an `amount` prefill, `noAllocation` (money for a non-bill item is not put on another bill), and one Idempotency-Key per form.
**Consequences**:
- A payment for a lab charge or a return credit is recorded "not on a bill" (allocations only exist for sale / purchase bills); the view applies it oldest first.
- Salesmen keep the khata, not this screen.
- An open amount on a multi-phone bill is not apportioned per phone here; **Money on this phone** still shows its proportional share.

## ADR-057 · 2026-11-10 · Accepted · Exchanges and returns settle like udhaar: the trade-in is put against the new bill, the rest is paid now, partly or later
**Context**: an owner audit brief with tables of exchange and return cases (a phone sold days ago comes back; trade-in at an agreed value or a return; whoever owes pays all, part or nothing now).
- The khata and cash were already right in every case, and the IMEI history kept the first sale.
- The bills were not: the trade-in purchase and the new bill both stayed "open" (e.g. 70,000 to give and 82,000 to get on a 12,000 receivable).
- The screen always paid the shop's whole difference, the exchange had no payment method, no link to the first bill and no Idempotency-Key.
- The return screen could not keep the rest in the khata after a part refund, nor give less credit than was owed.
- The dashboard's "received today" counted `invoice.paid`.
**Decision**:
- **Exchange**:
  - The trade-in value is applied to the new bill (`invoice.paid`) and its own bill (`purchase.paid`) without moving money, like len-den adjusting (ADR-041); a refund also marks the trade-in bill paid.
  - The refund is limited to what the shop owes (`refund_exceeds`).
  - The money paid now or back carries a `payment` method (cash / online / cheque).
  - `exchanges.original_invoice_id` (the bill this shop sold the phone on to this customer, found from its `sold` event), `trade_in_applied` and `refund` (migration `f3a5c7e9b1d4`, additive).
  - The POST takes an Idempotency-Key.
- **Return**:
  - The cut (`kept_amount`) may be larger than what was paid for the returned lines, so the credit can be less than the bill price; nothing may then be handed back and the rest of the old udhaar stays due (`cut_exceeds_value` when the cut is more than the value).
  - The POST takes an Idempotency-Key.
- **Screens**:
  - Exchange: "Shop pays now" (all / part / none), a payment method, "To get from customer / To give to customer / Settled", "First bill".
  - Return: "Credit for what came back", "The rest: customer's khata / shop keeps it", and a card with who owes whom.
  - Both send one Idempotency-Key per form (`useDocMutation(..., { key })`).
- **Receipt**: an exchange bill shows "Old phone taken back · EXC-…", "Paid now", "Paid to customer". Any bill's balance line reads "To get from customer / To give to customer" (ur: گاہک سے لینا / گاہک کو دینا) instead of a signed "Account balance".
- **Dashboard**: `received_today` is the money in cash / bank accounts inside today's sale postings.
**Consequences**:
- Old exchanges keep their open bills; nothing is rewritten.
- A negotiated buyback with no replacement stays a normal "Buy a customer's phone" purchase (already right; the first sale stays in the phone's history).
- The return has no printed slip of its own (unchanged).

## ADR-056 · 2026-11-09 · Accepted · A wrong IMEI or seller is corrected, never erased; stock is checked before it is saved
**Context**: in testing the owner found no way to put right an IMEI typed wrong, or the wrong dealer / customer picked, once the stock was saved, and asked for a final check before saving.
**Decision**:
- `POST /devices/{id}/correct-imei` (owner / manager, `Cap.VOID`, reason required):
  - IMEI 1 / IMEI 2 must be 15 digits, unique in the shop and not equal to each other; IMEI 2 can be removed.
  - The barcode and the history stay.
  - A new status-neutral event `corrected` (`{field, from, to, reason}`) is written per changed number, plus an audit row.
- `POST /purchases/{id}/party` (owner / manager, reason required): a new group `purchase_party_change`, dated like the purchase, moves the bill total and the amount paid with it from the old person's account to the new one's (debit old / credit new for the total, the reverse for the paid part). Cash is untouched.
  - `purchase.party_id` changes.
  - Each phone gets a `corrected` event (`field = seller`) and an audit row is written.
  - Refused when a later payment is allocated to the bill or anything was returned on it (those were made with the old person).
- The Add stock wizard shows every detail once more ("Check before saving"). Save stays disabled until "I have checked" is ticked; Edit on a phone goes back to its sheet.
**Consequences**: older readers ignore the unknown event type. Sales and other documents keep the IMEI as printed at the time.

## ADR-055 · 2026-11-09 · Accepted · An Apple unit's region code and SIM setup are per-unit fields with shop-added values
**Context**: shopkeepers buy and sell iPhones by their region code (the letters after the part number, e.g. MLPF3LL/A → LL/A) and SIM setup (US iPhones from the 14 have no SIM tray: dual eSIM; most others physical + eSIM; China / Hong Kong two physical SIMs). The owner asked for both, with "New" for values not in the list.
**Decision**:
- `devices.region_code` (String 12, kept in capitals) and `devices.sim_type` (String 30: a key `physical_esim | dual_esim | dual_physical | physical`, or the shop's own words). Migration `d7f9b1c3e5a8`, additive and nullable.
- Presets live in `devices/types.py` (`REGION_CODES`, `SIM_TYPES`). Values the shop added are not stored in settings. `GET /devices/options` derives them from what the shop's devices already use, so a new value is offered again from then on.
- The form asks both only for an Apple device (brand Apple, or a model starting iPhone / iPad / Apple watch). The SIM row only shows on a unit that takes a SIM. Neither is required.
- `devices.battery_cycles` (Integer 0–5000, migration `e1a3c5e7f9b2`): an Apple unit's battery cycle count. It is asked next to battery health for a used / open-box Apple unit and is not required.
- They show in the stock line, on the device page and on the price sticker (English short form).
**Consequences**: there is no stock filter by region yet, and the bulk Excel import / export does not carry these two columns yet.

## ADR-054 · 2026-11-09 · Accepted · Deleting a customer moves it to the bin; nothing is erased
**Context**: the owner asked for a "delete shop" option. A shop's bills, khata, ledger and device events are append-only and tied together; erasing them would break the project's rules and could not be undone after a mistake.
**Decision** (owner chose "bin" and "super admin, whole customer"):
- Only the super admin deletes, and only a whole customer (organisation, all its branches), from the shop sheet. The shop's name must be typed again; an optional private reason is kept. The provider's own organisation can never be deleted.
- Delete sets `organisations.is_active = false` with `deleted_at / deleted_by / deleted_reason` (migration `c5e7a9b1d3f6`, additive). No row of the shop is changed or removed. Each delete and restore writes an audit row.
- A deleted customer cannot sign in (`shop_closed`), its tokens stop working on the next request, refresh fails, the super admin cannot open it, it leaves the shop list, the business console figures and the night jobs. It is listed under the **Deleted** filter.
- **Bring it back** clears the fields; the shop works exactly as before.
- The one-PC heartbeat / licence routes do not look at `is_active`, so a PC install keeps working even if its cloud entry is deleted.
**Consequences**: permanent erasure (e.g. a data request) is not built; if needed later it is a separate, deliberate step. A deleted customer's owner phone stays taken, so the same number cannot open a new shop; restore the old one instead.

## ADR-053 · 2026-11-09 · Accepted · A package given on credit is an unpaid fee; payments clear it first
**Context**: some customers ask the provider to extend the package and promise to pay later (agreed by word). The owner wants to do that, with the customer never seeing a credit option, and the fee invoice showing the fee as not paid / part paid.
**Decision**:
- `fee_dues`: one row per extension on credit (invoice `FEE-0001` …, months, amount, period, promised day, the provider's own note). Made only by the super admin (`POST /admin/shops/{id}/credit`); the plan is extended in the same step. Never edited.
- `fee_payments.to_dues`: the part of an approved payment that cleared unpaid fee, set at approval and never changed. By default a payment clears all the unpaid fee it can, then buys months (reported months, or none when it all went to the fee). A renewal code never counts against unpaid fee.
- Paid / left / status per invoice are derived (dues oldest first against the sum of `to_dues`), never stored.
- The shop sees `dues` on its fees page (without the note), the fee invoice (`/plan/fee-invoice`, the provider prints the same page), and `fee_unpaid` in the reminder popup. The word "credit" never reaches the shop.
**Consequences**: the provider's list shows "Owes" and a "Fee unpaid" filter; the plan stage (reminders, lock) still follows only the paid-until date, so a shop with unpaid fee keeps working until its package ends.

## ADR-052 · 2026-11-07 · Accepted · Appearance is per device; the bill QR is a signed link
**Context**: the owner asked for three more designs of the dashboard and side panel, an "Appearance" option where users change theme, design and colours, and a QR on the invoice.
**Decision**:
- Appearance (theme, palette, layout, accent, text size, corners, font) is stored in the browser (`mobileshop.look`, as the theme already was), not on the server: every counter PC / phone can look the way its user likes, and nothing changes for other staff. Accent / corners / font / text size are applied as inline CSS variables on `<html>`; the layout is `data-layout` and the dashboard and side panel render one of four designs (classic, tiles, simple, bold) from the same page list.
- The bill QR holds `<public_base>/b/<invoice-id>.<hmac>` (as the repair status link, ADR in docs/35): nothing stored, cannot be guessed or edited. The page shows the bill and what is left on it, never the customer, the full IMEI, a cost or the khata balance. Without a public address the QR holds the bill number. A shop can switch it off (`print_prefs.qr`).
**Consequences**: a user who changes PCs picks their look again; production needs `PUBLIC_URL` (or an https `WEBAUTHN_ORIGINS`) for the QR to carry a link.

## ADR-051 · 2026-11-07 · Accepted · Extra cash given on a sale can go to the customer's old udhaar
- **Context:** A customer hands over Rs. 5,000 for a Rs. 2,000 bill. Usually the change goes back, but when he owes the shop from before, the shopkeeper wants to keep the extra against that.
- **Decision:**
  - `SaleCreate.khata_adjust` is the part of the cash given above the bill that is not returned.
  - It needs:
    - a chosen customer;
    - a fully paid bill;
    - cash given ≥ paid + adjust;
    - adjust ≤ what the customer owed before the sale (`party_balance`).
  - The sale posts, **in the same transaction**, an ordinary payment in from the customer (`create_payment(..., commit=False)`). It is allocated FIFO to their oldest open bills, the same as taking it on the khata screen.
  - The amount is kept on `invoices.khata_adjusted`. The receipt prints "Cash given", "Taken against old udhaar", and "Change" (= given − paid − adjusted).
  - A sale with no customer is labelled "Walk-in customer" (was "Cash customer") on screen and on the bill.
- **Consequences:** No new ledger type. The khata, statements, cash and reports see a normal payment in. Voiding the sale does not void that payment; void it from the payments list if needed.

