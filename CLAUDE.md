# Mobile Shop SaaS — Claude Code Project Context

Bilingual (English + Urdu RTL) mobile-shop management SaaS for Pakistani mobile shops,
with first-class support for **used-mobile** buying/selling, device verification, chain-of-custody
history, repairs, accessories, credit ledgers, FBR tax, reports, staff and multi-tenancy.
Owner / product decision-maker: **Abdur Rehman Afzal**.

## Start-of-session protocol (ALWAYS do this first)
1. Read `docs/06-PROGRESS.md` (what is done / in progress / next).
2. Read the last entry of `docs/09-SESSION-LOG.md` (where the previous session stopped, open questions).
3. Only then read the code you need. Do not re-audit the whole repo each session.
4. If the task touches business rules, read the relevant section of `docs/02-FUNCTIONAL-REQUIREMENTS.md`.
5. The `/kickoff` project skill does steps 1-2 for you (not `/resume`, which is a built-in Claude Code command).

## Owner's pending list
- `docs/29-OWNER-PENDING.md`: server env variables, server commands, manual testing and decisions still open on the owner's side (none done as of 2026-11-01). Keep it current: add every new env key, server command or manual-test step there.

## End-of-session protocol (ALWAYS do this before finishing)
1. Update `docs/06-PROGRESS.md` (tick items, move items between columns).
2. Append an entry to `docs/09-SESSION-LOG.md`: date, what was done, what was verified (tests run), what is next, open questions.
3. If a design decision was made, append an ADR to `docs/10-DECISIONS.md`.
4. Commit (see rules below). The `/handoff` project skill walks through this.

## Shop Audit programme (owner brief 2026-10-30; phases 1–10 delivered 2026-10-31, ADR-032)
- Requirements: `docs/16-SHOP-AUDIT-SPEC.md` (authoritative, verbatim owner brief).
- Living plan, gap analysis, phase checklist and the **exact next task**: `docs/17-SHOP-AUDIT-PLAN.md` — read it before touching `backend/app/modules/shopaudit` or `frontend/src/features/audit`.
- Status rows live in `docs/06-PROGRESS.md` (section "Phase 5 — Shop Audit"); per-session results in `docs/09-SESSION-LOG.md`.
- Sales & purchases by brand & model (ADR-143, `features/audit/TradeUnits.tsx`, `shopaudit/units.py`): the second view of `/audit/sales` (`?view=models`) shows only the server's model totals, picks and each phone's trail; the purchases side and every cost / profit need VIEW_COST; model totals must keep equalling the products audit's.
- Rules for this work: read-only derivation from the ledger / documents / device events, additive migrations only, every figure traceable and drill-down-able, limitations shown (no due dates, no purchase tax, no remittance fees), owner-only security feed, no chart dependency (in-house SVG).

## Bulk Excel import / export (owner 2026-10-31, ADR-034)
- Plan, module verdicts, column specs and status: `docs/18-BULK-EXCEL-PLAN.md` — read it before touching `backend/app/modules/bulk` or `frontend/src/features/more/BulkPage.tsx`.
- Rules: the import only calls the existing services (never writes rows itself), preview before anything is written, all-or-nothing unless "skip rows with errors", samples recognised and skipped, owner + manager only.

## Subscription reminders (owner addendum 3, 2026-10-31, ADR-035)
- Spec `docs/19-SUBSCRIPTION-REMINDERS-SPEC.md`; gap analysis, schedule, assumptions and the owner's placeholders `docs/20-SUBSCRIPTION-REMINDERS-PLAN.md`; the owner's setup checklist `docs/21-OWNER-SETUP-CHECKLIST.md` — read it before touching `backend/app/modules/plan`, `admin/plans.py`, `admin/fees.py` or `frontend/src/components/PlanReminders.tsx`.
- Rules: the server decides the stage and whether the popup shows (server time + clock guard, snooze stored per user); the client only decides where (never on a form page); the popup is the one screen that shows en + ur + roman together; soft-lock never blocks paying, exporting or the backup; nothing is ever deleted.

## Package chooser on the fees page (owner 2026-11-17, ADR-095)
- Read ADR-095 before touching `backend/app/modules/plan/order.py`, `public/pricing.py`, `fees.approve` or `frontend/src/features/more/PackagePicker.tsx`.
- Rules: the total is always the server's quote (never the app's); a shop's own package costs its own agreed fee, other packages the list price; the order is a snapshot on the payment and reaches the shop only when the provider approves; a smaller package hides modules, it never deletes data.

## Returns report (owner 2026-11-17, ADR-097)
- Read ADR-097 before touching `backend/app/modules/returns/report.py`, `ReturnsReport.tsx` or the return form's reason chips.
- Rules: the report is read-only and derived (return documents, bill lines, phones, events) — only `reason_code` is stored; customers' returns and returns to suppliers stay apart; cost and the effect on profit only with `VIEW_COST`; a return undone later is never counted.

## Special price, sale, payment with package (owner 2026-11-17, ADR-098)
- Read ADR-098 before touching `organisations.fee_deal`, `order.deal_for` / `sale_pct` / `set_deal`, or `AdminDealCard.tsx`.
- Rules: the special price covers only the months it has left and is used up only by an approved payment; the shop always sees the list price beside its own; a sale never touches an agreed fee or a special price and is never stored as a shop's monthly fee; the provider's own payment goes through the same quote and `order.apply`.

## Fee payments: any months, correct / undo, the shop's page (owner 2026-12-28, ADR-205)
- Read ADR-205 before touching `admin/fees.py` (`approve`, `void`, `correct`, `edit`, `shop_change`, `summary`), `plan/receipt.py`, `order.MAX_MONTHS`, `FeePayments.tsx`, `ShopConsolePage.tsx` or the `ThanksCard` of `PlanReminders.tsx`.
- Rules: a fee payment is never erased — undo is status `void` with a reason and puts back exactly the plan `approve` kept (`undo`), refused when the end moved since (then only the money); a correction is undo + a new payment in one transaction with its own number; amount, months and order change in place only while it waits; the total is always `order.quote`'s; the invoice is the server's page for every status (brand through `billing.brand`, 80 mm with `THERMAL_INK`); the thank-you's figures are `fees.summary`'s; anything about one shop goes into a tab of `/control/shops/:id`, never back into a popup; `tests/test_fee_crud.py` and `e2e/fee-crud.spec.ts` pin it.

## Demo account, price list, WhatsApp before an ending (owner 2026-12-28, ADR-204)
- Read ADR-204 before touching `admin/demo.py`, `admin/pricelist.py`, `plan/ending_wa.py`, `organisations.demo_call_at`, `DemoCall.tsx`, `PriceListCard.tsx` or `PlanEndingCard.tsx`.
- Rules: a demo call is a note, never a lock or a plan; a password reaches the demo message only in the POST right after the shop was made and is never stored or logged; the price list's figures are `pricing.get` worked as `order` works them, and an offered price is words on that paper only (a shop's price stays `fee_deal`); the message before an ending is `renewal_invoice.message`, once per ending (`job_runs`), from the provider's own outbox, never for a frozen / binned customer, the provider's own shop, a one-PC install or a payment waiting; `tests/test_demo_pricelist.py` and `e2e/demo-pricelist.spec.ts` pin it.

## Repairs in one place (shopkeepers 2026-12-16, ADR-181)
- Read ADR-181 before touching `repairs/hub.py`, `RepairHub.tsx`, `RepairForms.tsx`, `RepairPay.tsx`, `RepairsPages.tsx` or the `repair` allocation in `payments/service.py`.
- Rules: anything about repairs goes into the tab of `/repairs` it belongs to, never a new page or one more block above the tabs; every figure is the server's and Statistics stays the repairs audit's (`RepairFigures`, one component); figures are shown on the screen first, the files only at its foot; repair money is taken and paid with the live `PaymentForm` (`PaySheet`) and every way repair money moves keeps how it was paid; a shop that trades no devices is a repair lab and is never asked about its own stock; `tests/test_repairs_hub.py` and `e2e/repairs-hub.spec.ts` pin it.

## The WhatsApp button and its messages (shopkeepers 2026-12-15, ADR-180)
- Read ADR-180 before touching `modules/share`, `rmsg` in `exports/options.py`, `exports.router._message`, `a4.body_rows`, `lib/wa.ts` or `WaShare.tsx`.
- Rules: a screen never writes a share text of its own — it calls `openWa` / `<WaShare kind id>` and the server writes the message in the asked language (words in `share/words.py`, three languages); a message to a person never holds cost, profit or stock counts and follows the same switches as the screen; a new document that is handed to someone gets its kind in `share/service.py` and its button in the same piece of work; a report made with `_file` / `a4.page` has its message by itself — one whose rows are not a plain list passes `sums` and `own_total`; a report's own total row is never added up again and a deleted entry is never in a total (`tests/test_share_messages.py`); nothing is sent without the user's tap in WhatsApp.

## PTA tax, staff on expenses, staff's own pocket (owner 2026-12-15, ADR-179)
- Read ADR-179 before touching `expenses/staff.py`, `staff_claims`, `expenses.paid_by_party_id`, `parties.user_id`, `devices.pta_tax_paid`, `devices/expenses.py` kinds, `Staff.tsx` or `MyExpensesPage.tsx`.
- Rules: an own-pocket expense never touches a cash account — it credits his khata, and giving it back is an ordinary payment (never a second expense); a claim posts nothing until the owner / manager accepts it, and staff never post one themselves; a staff member is named by a reference (`user:` / `party:`), resolved only by `staff.resolve`; the owner is never "staff"; a category has one list (`expense_categories`) for the shop and for a phone's expense; "PTA tax paid" at purchase is a mark without money, the tax the shop pays is the `pta_tax` expense on the phone and its undo restores the phone's facts; `tests/test_staff_expenses.py` pins the books.

## "Why minus?": a figure explained in plain words (shopkeepers 2026-12-15, ADR-178)
- Read ADR-178 before touching `reports/why.py`, `features/why/WhyFigure.tsx` or the `why.*` texts.
- Rules: the steps of a figure add up to exactly the card's figure (`tests/test_why_figures.py`) — a new way money moves gets its reason in `_reason`; the server sends facts, the sentences are the app's, in words a shopkeeper uses (no accounting terms), in three languages; only profit is ever called a loss; a fix opens the live screen and never changes anything itself, and never suggests typing an amount just to reach zero.

## Every entry can be seen again, corrected and taken back (owner 2026-12-14, ADR-177)
- Read ADR-177 for the audit and what was left as it is. Rules: a new kind of entry ships with its list, its correction and its undo in the same piece of work (an edit where no money moved; undo + re-entry or a dated correction where it did); a day close is a note of the count — recount and reopen never post (`tests/test_crud_gaps.py`); a loan's date and note change only while it is out.

## Deleting an entry (owner 2026-11-17, ADR-090 / ADR-099 / ADR-100)
- Read ADR-099 and ADR-100 before touching a `void_*` / `cancel_*` function, `devices.state.moved_since`, `delcheck/` or `DeleteBlockers.tsx`.
- Rules: a delete undoes only that entry's own effect and keeps it as Deleted; later separate entries are never cascaded — the delete is refused and `delete-check` says what to undo first; the check is read-only and must agree with the delete's own rule (change both together).
- ADR-165 (read it before touching `delcheck/force.py`, `ForceDelete.tsx` or `moved_since`): the owner alone may delete a sale, a purchase or a person *with everything that stands in the way* — it only calls the existing deletes in order, in one transaction (all or none), after a preview that is the same run rolled back, a reason and a tick; nothing is ever erased; what a delete cannot undo stops it. A new kind of entry that can hang on a bill gets its line in `force.py` too. A deleted sale and a cancelled loan are not a move.

## Skipping the ID card check (shopkeepers 2026-11-21, ADR-128)
- Read ADR-128 before touching `verification.service.override / skip_check / skip_pending`, the sale's `override_reason`, `PendingChecksPage.tsx` or the check boxes of `ExchangeWizard.tsx`.
- Rules: a screen that sells a device shows a pending check before the tap, with "Check now" and the skip, and sends `override_reason` — never let the server's refusal be the first the user hears of it; a skip is a bypass in the phone's history and the audit, never a completed check; a flagged phone is never skipped in bulk and needs the owner / manager with a reason; inside another transaction use `skip_check` (no commit), never `override`.

## Returns: accounting and correction (owner 2026-11-17, ADR-101)
- Read ADR-101 before touching `returns/service.py`, `ReturnWizard.tsx` or the return accounting.
- ADR-215: the return asks which cost the phone keeps (`restock`: `old` default, or `after_cut` = bill price less its cut share, only when lower) — the phone still comes back at its bill line cost and the drop is a cost-of-goods line in the same group (undo puts the old cost back); both ways come from `returns.service.restock_costs` in the preview (`cost_ways`) and the posting; `tests/test_return_restock.py` pins it.
- Rules: a returned phone re-enters stock at the cost on its bill line, never at what was handed back; a return reverses the sale's margin and the cut is income (the margin comes back only when the phone is sold again); a damaged return goes to Faulty; correcting a return is undo + re-entry in one transaction (`replace_return`), never an in-place edit of money; `tests/test_returns_audit.py` pins the books — keep it passing. The impact preview (ADR-102, `returns/preview.py`) runs the real posting with `commit=False` and rolls it back — never compute a preview figure in the app or in a second code path.

## Accounts & Reports (owner 2026-11-18, ADR-104)
- Audit and phases: `docs/38-ACCOUNTS-REPORTS-AUDIT.md` — read it before adding any accounts or report feature; build only what its matrix marks missing.
- Rules: one accounting engine (the ledger) — never a second set of balances; a report reads the ledger / documents and is checked in a test against them; no free manual journal entry (docs/38 §4); the general ledger's closing balance must equal the trial balance's line.

## The provider's control room and the landing page's addresses (owner 2026-11-20, ADR-115)
- Read ADR-115 before touching `ControlShell.tsx`, the `/control` routes, `landing/topics.ts`, `frontend/seo-pages.ts`, `index.html`'s head or the `try_files` line of `deploy/Caddyfile`.
- Rules: the provider's screens live under `/control` in their own frame, never inside the shop `Shell` (`/admin` only redirects); the server still decides who the provider is on every request. A kind-of-shop landing address is one entry in `topics.ts` with `landing.topic.<key>.*` in three languages, a line in `sitemap.xml` and `robots.txt` (`seo.test.ts`); its HTML head is written by the build from the app's own strings — never hand-copy a head. When a feature ships that a shopkeeper would search for, add it to the landing page (`NEW`, FAQ), `index.html` (`featureList`, `FAQPage`) and `llms.txt` together.

## A phone bought here comes back in the exchange; Return everywhere (shopkeepers 2026-12-30, ADR-213)
- Read ADR-213 before touching `exchanges.service._take_back`, `exchanges.return_ids`, `purchases.service._give_back`, `returns/candidates.py` (`party_id`, cost / profit), `GiveBack.tsx`, `returnPath` in `PartyUnits.tsx` or the cutting field of `ReturnWizard.tsx`.
- Rules: a phone the shop sold that customer is never bought again in an exchange — it is `sale_return` of its bill line in the exchange's transaction, and what it frees reaches the new bill only through `payments._move`; a dealer's own phone goes back only through `purchase_return`; deleting the exchange undoes the move, the sale, the purchase and the returns together; the screens only list the candidates' facts (cost / profit only with `VIEW_COST`) and every Return button opens the live return form; the cutting is asked and the credit worked out from it; `tests/test_exchange_take_back.py` and `e2e/exchange-take-back.spec.ts` pin it.

## One payment in several ways (shopkeepers 2026-12-29, ADR-211)
- Read ADR-211 before touching `paymode.split` / `save_parts` / `parts_of`, the `parts` of a sale, purchase or payment, `POST /payments/split`, `SplitPay.tsx` or `PayExtra` in `PayPicker.tsx`.
- Rules: the parts add up to exactly what was paid and the server decides (`parts_total`); a sale or purchase stays one document with one posting group, a cash line per part; a khata payment in parts is one payment per part in one transaction; `pay_parts` is read from the ledger group, never stored; a body without `parts` must run exactly as before; `tests/test_split_payment.py` and `e2e/split-payment.spec.ts` pin it.

## A return's preview and the khata in plain steps (owner 2026-12-29, ADR-210)
- Read ADR-210 before touching `ledger/plain.py`, the money facts of `returns/preview.sale`, `MoneyStory` in `ReturnPreview.tsx` or the `pkh.say.*` / `ret.st.*` texts.
- ADR-212: the printed khata (`units/khata.report_html`) prints the same words from `khata.SAY` (keep it equal to `pkh.say.*` en / ur); its money by channel counts a return's money; a phone that came back is Returned and out of the "Sold for" total; `tests/test_khata_report_plain.py` pins it.
- Rules: every figure of the steps is the server's (the preview's rolled-back run), the app only lays them out; a khata line's meaning is facts from the documents (`say`), the words are `pkh.say.<what>` in three languages and the memo stays; a new kind of khata line gets its `what` and its words together.

## What a return left pays the next bill (owner 2026-12-29, ADR-209)
- Read ADR-209 before touching `payments.service._return_credits` / `_move` / `undo_moves` / `_bill_status`, `invoices.moved_in / moved_out`, `SettleReturns.tsx` or `BillMoves.tsx`.
- Rules: adjusting moves only the bills' `paid` — never money, a posting or the khata balance; what a return left is the server's (`paid − left − (handed back + cut)`); both bills keep the note and neither is deleted or corrected while it stands (`_later_links`, delete-check `bill_moved`, `force.py` undoes it first); `tests/test_return_credit_scenario.py` and `e2e/return-settle.spec.ts` pin it.

## CRUD gaps closed, every list a ListView (owner 2026-12-29, ADR-208)
- Read ADR-208 before touching `admin/fees.edit_due / void_due`, `fee_dues.voided_at`, `FeeCreditCard.tsx`, `ModelSpecs.tsx`, `BoxContents.tsx` or `PATCH /expenses/claims/{id}`.
- Rules: a fee due is never deleted — waived with a reason, out of every sum and the shop's pages, never charged again; nothing paid against it is waived and the months come back only while the end is where it left it; a waived late fee stops the fine; a list on a new screen is a `ListView` (ADR-183) with the row's live buttons; `tests/test_fee_due_crud.py` and `e2e/crud-208.spec.ts` pin it.

## Keyword pages: SEO, AEO, GEO (owner 2026-12-29, ADR-207)
- Read `docs/49-SEO-AEO-GEO-PLAN.md` before adding or changing a public page.
- Rules: a new keyword page = an entry in `topics.ts` (and `TOPIC_LANG` if not English) + `landing.topic.<key>.*` in three languages with `q/a`, `q2/a2`, `q3/a3`, `p1–p4`, `nav` + a line in `sitemap.xml`, `robots.txt`, Caddy `@fresh`, `visits.PAGES` and `llms.txt` (`seo.test.ts`); `showLocale` never saves and never overrides the visitor's own choice; no claim that is not built (FBR, rankings, reviews).

## A phone's page and its printed details (shopkeepers 2026-11-20, ADR-114)
- Read ADR-114 before touching `DeviceEasyView.tsx`, `DeviceLayouts.tsx`, `DeviceSheetPreview.tsx` or `devices/sheet.py`.
- Expenses, the unit's ledger and QC (ADR-140, `DeviceLedger.tsx`, `devices/expenses.py`, `units/ledger.py`): money spent on a unit is posted by the server (Dr stock, Cr cash; raises `cost_price`; `cost_added` event) and deleted only with a reason while the unit is the shop's; the ledger and its A4 sheet are the server's and for owner / manager only; QC marks faults through the live faulty events; a purchase return writes off the unit's added cost.
- Rules: the page has three views (Details, 80 mm slip, A4 page) — do not add layout styles; a new fact about a phone is a line of the details table with its action and a "?" (always shown, "—" when empty); the printed details are the server's page (`sheet_html`), read-only, cost lines only with `VIEW_COST`, and the app only previews that page.

## The stock summary by kind (owner 2026-11-22, ADR-131)
- Read ADR-131 before touching `StockSummaryPage.tsx` or `reports.stock_summary`.
- Rules: Stock opens a card per kind the shop trades, a card opens that kind's brands → models → the stock list (`?kind=`); every figure is `reports.stock_summary`'s (`kinds`, `items`, `category`) — the app adds up only the cards for the heading; the keys without `category` must keep saying what they said (the download and the assistant read them); a new kind of stock gets a card here.

## Cash & bank (owner 2026-11-26, ADR-142)
- Read ADR-142 before touching `features/more/CashAccountsPage.tsx` or the `cashx.*` texts.
- Rules: balances and book rows are the server's (`/ledger/accounts`, `/ledger/accounts/{id}/book`, `/cash-days`); the page is the third tab of `/more/cash` (ADR-188); there is no free cash entry — money out by hand is an expense paid from the account, money in is recorded where its bill or person is (docs/38 §4); the book, cash flow and CSV only for owner / manager; a move between accounts stays `/ledger/transfers` with undo by reversal.

## Stock: tabs, stock by dealer, the stock ledger (owner 2026-11-26, ADR-141)
- Read ADR-141 before touching `features/stock/StockHub.tsx` or `backend/app/modules/stockhub`.
- Rules: `StockTabs` sits on every stock screen — a new stock screen gets a tab; `/stock/people` and `/stock/ledger` show only the server's figures (`/stock-hub/parties`, `/ledger`, `/overview`) and a filter asks the server; cost, profit, billed and balances only for owner / manager; the summary's own figures stay `reports.stock_summary`'s (ADR-131), the stock hub's two are shown apart; `stockhub/` is shared with the new product on `staging`.

## The new UI product — PAUSED (owner 2026-11-26)
- The new product (`/new`, built from the owner's mock-ups, ADR-132 / ADR-134) exists only on the `staging` branch and waits; the live software here on `develop` gains its functionality on the old screens first (the old look stays).
- Where it stands, the server pieces that exist only on `staging`, how to take one into `develop` and how to restart: `docs/43-UI-REDESIGN-PLAN.md` §0 **on the `staging` branch** (`git show origin/staging:docs/43-UI-REDESIGN-PLAN.md`).
- Rules: never merge `staging` into `develop` / `main` (it would ship `/new` to the shops); take only the server piece a feature needs (`git checkout origin/staging -- <files>` with its test); release `develop` → `main`, then merge `main` into `staging`.

## A person's page: the full khata (owner 2026-11-26, ADR-136)
- Read ADR-136 before touching `PartyDetailPage.tsx`, `PartyKhataFull.tsx`, `units/khata.py` or the `pkh.*` texts.
- Layout (ADR-138, a shopkeeper's complaint): balance → one profile card (bio + dates) → one actions block → five tabs (Summary, Ledger, Phones, Len-den & old balance, Payments; `?tab=`). A new card goes into the tab it belongs to and a new action into the actions block — never one more block down the page.
- Columns of the statement (ADR-166): the report's tables are column lists in `khata.report_html`; the reader hides a column with its eye (`hide=<table>.<column>`), the server leaves it out of the page, the first column of a table stays, and nothing hidden must keep the page as it was; a new column is one line there and one in `COLS` / `pkh.col.*`.
- Rules: one page for every kind of person (dealer, customer, other shop, repair lab); every figure is the server's (`GET /parties/{id}/khata`, the statement, `khata-report`) — the app only searches and filters; Fix / Edit on a line opens the live correction for that kind and never edits a line in place; cost, paid-out and profit only for owner / manager; `units/khata.py` is shared with the new product on `staging` — change it in one place and carry it over.

## The invoices page: the bills centre (owner 2026-11-26, ADR-137)
- Read ADR-137 before touching `InvoicesPage.tsx`, `InvoiceHub.tsx` or `backend/app/modules/billshub`.
- Rules: every figure is the server's (`GET /bills-hub/bills`) and a filter asks the server — the page adds up nothing; a tap on a bill opens its own page, View is the quick look; correct / delete only hand over to the live screens (never an edit in place, never a delete from a list); settle is the live `PaymentForm` against that bill; cost, purchases, to-pay and profit only for owner / manager; `billshub/` is shared with the new product on `staging` — change it in one place and carry it over.

## Sale & purchase page (owner 2026-11-26, ADR-139)
- Read ADR-139 before touching `features/trade/SalePurchasePage.tsx` or the `stp.*` texts.
- Rules: every figure is the server's (`GET /bills-hub/sales`, `/bills-hub/purchases`) and a filter asks the server; the purchases side and every cost / profit figure only for owner / manager; settle / correct / delete / report are the invoices page's sheets (`InvoiceHub.tsx`) — never a second copy, never an edit in place.

## Privacy & security: the owner's switches per staff member (owner 2026-11-27, ADR-146)
- Read ADR-146 before touching `core/permissions.py` (`caps_of`, `FLAGS`), `core/access.py`, `users.access`, `useCan` / `canDo` in `lib/auth.ts` or the switches on `StaffPage.tsx`. Phases 2–4 (owner PIN, locked areas, Forgot PIN) are in `docs/06-PROGRESS.md` Phase 23.
- Rules: a login without switches must run exactly as before (the gate returns at once; `users.access` NULL = the role); a switch only takes away and never gives a role more; the server decides — ask `ctx.can(Cap.X)` in a handler and `useCan('x')` in the app, never a role comparison for cost, profit, khata, reports or downloads; a new download / print address of a report goes into `access._RULES` (a customer's own slip does not); a new answer with a dealer's balance or a profit total uses `access.party_balance` / `access.no_profit`.

## The whole software's backup (owner 2026-12-06, ADR-172)
- Read ADR-172 before touching `admin/backups.py`, `BackupsCard.tsx`, the `pg_dump` lines of `backend/Dockerfile`, the backups mount in `deploy/docker-compose.yml` or `deploy/backup.sh`.
- Rules: the nightly job (`backup.sh`) is the backup and `pg_dump`'s file the one format — never a second, app-made format without its own tested restore; the app only reads the nightly folder (mounted read-only) and writes its own files under `_provider/backups/`; super admin only, every download audited, only a listed name is sent; the database password never appears on a command line or in an answer; a missing `pg_dump` must never stop the image build or the deploy; "no backup in the last day" is the server's verdict (`stale`), not the app's.

- The server's disk (ADR-182): read it before touching the clean-up in `deploy/deploy.sh`, what `backup.sh` keeps, or the log limits. Only this software's own images are ever removed (other apps share the server — never a general prune); the running release and the one before it stay; photo backups are thinned only after that night's off-server copy succeeded; no memory limit without measured figures (the deploy's log prints them).

## Every list as cards or as a table (shopkeepers 2026-12-16, ADR-183)
- Read ADR-183 before touching `components/ListView.tsx`, `lib/listView.ts`, `StockViews.tsx` or a list screen.
- ADR-203: a list's cards are given as a function of the rows (`{(list) => …}`) so they follow the list's sort; the order is `ListView`'s (one per list, kept on the device, the same for cards and table), never a sorter of a screen's own.
- Rules: a new list is made with `ListView` (its columns, its row's buttons, its cards as `children`) — never a table or a switch of its own; cards stay the default and the choice is one for all lists; the row's buttons are the live ones and nothing is edited in place; the table adds nothing up; a cost / profit column shows only what the server sent (`auto`, or the screen's own cost rule); column names are `lv.c.*` in three languages; `e2e/list-table.spec.ts` pins it.

## A person's own type and the named start buttons (shopkeepers 2026-12-23, ADR-202)
- Read ADR-202 before touching `parties.tags`, `clean_tags`, `GET /parties/tags`, `PartyStarts` in `PartyDetailPage.tsx`, the own-type chips of `PartyForm.tsx` or `party_id` of `OpeningStockIn`.
- Rules: an own type is only a label — every rule, permission and posting keeps reading `kinds`, and one of the five is still asked; the shop's own types are derived from its people, never a table; a job that starts with a person is a button of `PartyStarts`, named for them, that opens the live form with `?party=` and posts nothing itself; old stock from a person is a mark on the unit's first event only — never a bill or a balance (money still owed is that person's Old balance); the by-dealer screen counts it in stock, never in "billed" (`stockhub/` is shared with `staging` — carry it over); `tests/test_party_own_types.py` pins it.

## The fine per day and the invoice's parts (owner 2026-12-21, ADR-201)
- Read ADR-201 before touching `latefee.per_day` / `due_now` / `MAX_DAYS`, `billing.schedule.late_fee_per_day`, `renewal_invoice.warnings` or the `part` of the renewal invoice.
- Rules: the fine per day only raises the one `LATE-…` row of that ending (never a second row, never lower, never while a payment waits, never past `MAX_DAYS`) and 0 keeps everything as it was; an earlier period is "pending" on the invoice only when it is fee unpaid in the books (`fees.dues`) — the invoice never invents a period or an amount; a new thing the shop must not miss is one line of `warnings`, so the page and the WhatsApp words say the same; `tests/test_late_fee.py` and `tests/test_renewal_invoice.py` pin it. A change to `jobs.tick`'s answer or a settings answer is checked with the whole server suite.

## The late fee and the pause notice (owner 2026-12-21, ADR-200)
- Read ADR-200 before touching `plan/latefee.py`, `billing.schedule.late_fee`, `WhyOnTime` / `PayDetails` in `PlanReminders.tsx` or the late lines of `renewal_invoice.py`.
- Rules: the pause is the ADR-035 soft-lock, never a second lock; the late fee is one `fee_dues` row per ending (`LATE-…`, no months) and nothing else — never a figure of its own on a page, never a second charge for the same ending; the shop is told the day and the amount before it is charged; never for a trial, a one-PC install, a payment waiting to be checked, a frozen or binned customer, or an ending before `latefee.FROM`; the amount is the provider's (0 = off); the popup and the lock notice show how to pay through the one `PayDetails` block; `tests/test_late_fee.py` pins it.

## The provider's own profile (owner 2026-12-20, ADR-199)
- Read ADR-199 before touching `admin/profile.py`, `billing.brand`, `renewal_invoice.contact_lines` or `ProfilePage.tsx`.
- Rules: the provider's name, logo, contact lines and services are typed once in the profile and a paper reads them only through `billing.brand` / `contact_lines` / `services_of` — never a literal name, number or address in a page; a line left empty falls back to the built-in one, so a paper is never blank; the logo is a PNG / JPG / WEBP under 600 KB (never SVG) in `_provider/brand/`; super admin only; a new fact about the provider is a field of the profile with its `pprof.*` text in three languages; `tests/test_provider_profile.py` and `e2e/provider-profile.spec.ts` pin it.

## The login card (owner 2026-12-20, ADR-198)
- Read ADR-198 before touching `admin/logincard.py`, `LoginCard.tsx` or `ProviderDoc.tsx`.
- Rules: the card never holds a password, a PIN or a hash — a forgotten password is a new one set by the existing form; it is the server's page and words, super admin only, nothing stored; the printed address is a plain origin (`site_of`), never free text from the request; a new paper the provider sends a shop is made with `ProviderDoc` (language, A4, 80 mm, Share PDF, WhatsApp), never a block of its own; `tests/test_login_card.py` pins it.

## The renewal invoice (owner 2026-12-20, ADR-197)
- Read ADR-197 before touching `plan/renewal_invoice.py`, `RenewalInvoice.tsx` or the `/offline.apk` parts of `deploy.yml`, `deploy/Caddyfile` and `AppLinkCard.tsx`.
- Rules: the invoice is derived and stores nothing — the fee is `order.quote`'s (never a figure of its own), fee still unpaid is its own line; one server page for A4 and 80 mm (the slip ends with `THERMAL_INK`, no filled band), in the shop's language unless another is asked; the provider's name and contact lines come from `billing.brand` only (the profile, ADR-199); the WhatsApp words are the server's (`…/renewal-invoice/message`) and nothing is sent without the provider's tap; super admin only; the offline app's row on the links card stays out of the "all three" message while it is a trial, and its build never stops a deploy; `tests/test_renewal_invoice.py` and `e2e/renewal-invoice.spec.ts` pin it.

## The offline Android app (owner 2026-12-20, ADR-196 — a trial)
- Read ADR-196 before touching `backend/app/android.py`, `backend/requirements-android.txt`, `frontend/android/offline/`, `frontend/android/app/src/offline/`, the `offlineApp` parts of the Gradle files, `lib/localServer.ts`, `OfflineStart.tsx` or `android-offline.yml`.
- Rules: it is a second app (`pk.mobileshop.offline`) and never a mode of the ordinary one — everything of it in the build sits behind `MOBILESHOP_OFFLINE=1` / `VITE_OFFLINE=1`, and without them the ordinary app and the website must build exactly as before; no second accounting engine — the phone runs the ordinary backend (`LOCAL_MODE`, SQLite), so a feature is written once; the server listens on `127.0.0.1` only; a native package's Android version is changed in `requirements-android.txt` (and `fetch_wheels.py` with its sha256) and must pass the workflow's emulator job; a release builds it and serves it at `/offline.apk` for the provider's links card (ADR-197), but it is offered to shops only by the provider's own tap while it is a trial; `tests/test_android_entry.py` pins the server's start.

## Orders, udhaar limit, salary sheet, sub-category, price guide, warranty list (owner 2026-12-19, ADR-192 to ADR-195)
- Read the ADR before touching: `modules/porders`, `OrdersPage.tsx` (ADR-192); `parties.credit_limit`, `limit_check` / `over_limit_ok` in `sales.service.create_sale`, the limit warning of `SaleWizard.tsx` (ADR-193); `modules/staffpay`, `StaffPayPage.tsx`, the `?pay=` start of `ExpensesPage.tsx` (ADR-194); `accessories.subcategory`, `devices/valuation.py`, `BuyGuide.tsx`, `reports/warranty.py`, `WarrantyEndingPage.tsx` (ADR-195).
- Rules: an order to a supplier is a note — it never posts and never makes stock, the purchase bill is always written on the live purchase form; the udhaar limit is checked only where the screen says it before the tap (a new udhaar screen shows the warning first, then passes `limit_check=True`), and only the owner / manager goes above it; the salary sheet is derived (bills, salary / advance expenses, attendance) and stores only the terms — paying stays the salary expense; a sub-category is text on the item, never a table; the price guide and the warranty list read the shop's own books and the guide needs `VIEW_COST`; `tests/test_missing_modules.py` and `e2e/missing-modules.spec.ts` pin it.

## Cash & bank: every line corrected and deleted where it is seen (shopkeepers 2026-12-18, ADR-191)
- Read ADR-191 before touching `features/cash/EntryFix.tsx`, `ledger.service.replace_transfer`, `cashdays.entries.edit_owner_money` or the `?edit=` start of `ExpensesPage.tsx`.
- Rules: a line of money in Cash & bank (the book, a day's entries, the moves) carries `EntryActions` — never its own edit or delete button; it only hands over to the entry's live correction and delete; a correction of money that moved is undo + re-entry in one transaction with a reason, the old entry kept; a new kind of entry that reaches an account's book gets its case in `EntryActions` in the same piece of work; `tests/test_cash_crud.py` and `e2e/cash-crud.spec.ts` pin it.

## A payment's receipt: any time, both papers, the shop's design (shopkeepers 2026-12-18, ADR-190)
- Read ADR-190 before touching `units.service.payment_receipt_html` / `_receipt_pieces`, `P["W"]` / `P["plain"]` in `sales/designs.py` or `PayReceipt.tsx`.
- Rules: wherever a payment or a len-den entry is shown, `PayReceipt` offers its receipt on both papers — never a button of its own that opens one size; the receipt is the server's page and holds only the payment's and the ledger's facts; "classic" must keep printing exactly what it printed; a design never prints a sale's words, terms or checklist on a receipt; a new thing on the receipt is added to `_receipt_pieces` and to the classic page together.

## A faulty phone does what a good one does (shopkeepers 2026-12-18, ADR-189)
- Read ADR-189 before touching `state.back_as` / `BACK_EVENTS` / `ON_SHELF`, the hook in `devices.service.apply_event` or a check that takes only `IN_STOCK`.
- Rules: a job a good phone in stock can do, a faulty one can do too — a new such check takes `ON_SHELF` and its picker asks `with_faulty`; a phone that left the shelf faulty comes back Faulty with its faults, and only `apply_event` decides that; a faulty phone is never offered or sold without its faults being said (the row's chip, the bill's "Sold as faulty", the WhatsApp offer); `tests/test_faulty_like_any.py` and `e2e/faulty-like-any.spec.ts` pin it.

## Cash & bank, day by day (shopkeepers 2026-12-17, ADR-188)
- Read ADR-188 before touching `modules/cashdays`, `features/cash`, the `cd.*` texts, `reports.came_key` / `went_key` or `cash_notebook`.
- Rules: opening + came in − went out = now, each figure shown on its own, never only the minus; every figure is the server's (`/cash-days`) and a deleted entry is neither in nor out; a count and a notebook day post nothing, and notebook days stay out of the sums; old udhaar typed as paid is moved only through `/cash-days/old-dues` (preview = the same run rolled back, the khata unchanged, the cash back); the only money by hand into cash is the opening money and the owner's own (`owner_money`), owner only; `tests/test_cash_days.py` and `e2e/cash-days.spec.ts` pin it.

## Colours by action, the icon standard (shopkeepers 2026-12-17, ADR-187)
- Read ADR-187 before touching `lib/actions.ts`, the ADR-187 block of `index.css`, `ActionColours` on the Appearance page, `WarrantyChip.tsx` or `exports/tones.py`.
- Rules: a screen never picks a colour of its own for an action, an amount or a state — a button takes it from its icon (`actOf`), words use `in / out / get / ok / warn`, a phone's state `stockTone`, a warranty `WarrantyChip`; a plain total, price or count keeps the ink; icons are Lucide outlines, never filled, no `strokeWidth` of their own, one icon per action (stickers `Barcode`, sell `Tag`); a new action or colour is added in `actions.ts` only and must pass `actions.test.ts` (contrast 4.5 in light and dark); printed reports colour through `tones`, 80 mm slips never; `e2e/action-colours.spec.ts` pins it.

## One person's phones on paper (shopkeepers 2026-12-17, ADR-186)
- Read ADR-186 before touching `units/phonecols.py`, the `state` of `khata-report`, `tally.person_page` or `PartyTally.tsx`.
- Rules: a new fact of a phone is added once in `phonecols.py` (and `FACTS` + `pkh.col.*` in three languages), never in one page only; a state filter narrows the phones, never the balance or the entries, and the page says so; the person's sheet uses the bill's price and must agree with the khata; a printed time is `core.clock.now()`, never `datetime.now()`.

## Tables that fit, money buttons at the foot (shopkeepers 2026-12-17, ADR-185)
- Read ADR-185 before touching `Table` in `ListView.tsx`, `fitCols`, `FitTable.tsx`, `MoneyDock.tsx` or `StockTable`.
- Rules: a table never slides sideways and never hides a picked column — what does not fit stands under its row (`Col.main` says what stays beside the name); a ledger drawn by hand goes into `FitTable`; never `overflow-x-auto` around a table or a row of tabs; money buttons that must stay in sight are a `MoneyDock`, never a floating bar over the rows; `e2e/list-table.spec.ts` pins both.

## The phone view (shopkeepers 2026-12-16, ADR-184)
- Read ADR-184 before touching `app/menu.ts`, `PhoneMenu.tsx`, the top bar in `Shell.tsx`, `OtherJobs` on the home screen or the ADR-184 part of `index.css`.
- ADR-206: three views by width only — phone < 768 px, tablet 768–1023 px (the phone's menu and tabs on the whole width, `md:`), computer ≥ 1024 px (`lg:`); a frame or bar as wide as a phone (`max-w-md`) gets `md:max-w-none`; never decide the view from the device's name.
- Rules: a page of the side panel is added in `app/menu.ts` only (the panel and the phone's menu both read it); a row of pills gets the class `pills` (tabs with an icon: `pills pill-tabs`) and never a sideways scroll of its own; phone sizes live in that one media rule (pills 44 px, top buttons 48 px), never per screen; the computer's look stays; `e2e/phone-view.spec.ts` pins the menu, the sizes and the widths (320 / 360 / 390 px, three languages).

## A customer's data: full backup, clear, delete for ever, shops by city (owner 2026-12-06, ADR-171)
- Read ADR-171 before touching `admin/shopdata.py`, the `data_wipes` table, `ShopDataCard.tsx` or the city chips of `AdminPage.tsx`.
- Rules: super admin only and never the provider's own shop; nothing is removed before the full copy lies on the server (`_provider/wipes/`) — the copy, the delete and the `data_wipes` row stand or fall together; a clear keeps the shop, its logins, settings and fee record (`KEPT`), delete for ever is only for a customer in the bin; **a new table is put in `KEPT` or `GLOBAL`, or it is an entry a clear removes** (`tests/test_admin_shopdata.py`); a backup never holds a password / PIN hash, a sign-in key or the FBR token (`SECRET_COLUMNS`, `NO_COPY`); uploaded files are moved, never deleted; the city counts are the server's (`/admin/cities`) and one city is one `city_key`.

## Freezing a customer (owner 2026-12-05, ADR-170)
- Read ADR-170 before touching `admin/freeze.py`, `auth.service.assert_org_open`, `organisations.frozen_*` or `ShopFreezeCard.tsx`.
- Rules: a freeze only stops sign-in and use — it never deletes, hides or changes a customer's rows, and the customer stays in the provider's lists and figures (the bin is the other tool); the one gate is `assert_org_open` (never a second check elsewhere); only the super admin freezes and opens, both audited; the provider's own shop is never frozen; the refusal is `shop_frozen` with a plain message, never a hint about why.

## Expenses: own categories, an expense divided between partners, the figures (shopkeepers 2026-12-09, ADR-173)
- Read ADR-173 before touching `expenses/shares.py`, `expenses/stats.py`, `expense_shares`, `ExpenseStatsPage.tsx`, `SharePicker.tsx` or the filters of `ExpensesPage.tsx`.
- Rules: a division is a mark like ADR-169 — never a posting, and the parts add up to exactly the amount (the server decides, the app's fill-in buttons only help); a partner's part is read only through `shares.parts_of` / `has_partner` (a new place that counts by partner uses them, never `expenses.partner_id` alone); the figures are the server's (`/expenses/stats`), read from the documents, cancelled ones never counted, drawings apart from spending; a filter asks the server; `tests/test_expense_stats.py` pins that the books do not move.

## Partners: who spent, who took (shopkeepers 2026-12-04, ADR-169)
- Read ADR-169 before touching `expenses/partners.py`, `partners_router.py`, `expenses.partner_id`, `PartnersPage.tsx` or the partner picker of `ExpensesPage.tsx`.
- Rules: a partner is only a mark on an expense — never a posting, never a second set of balances; every figure is derived from the expense documents by the server (`/partners/summary`, `/partners/{id}/ledger`); a shop without partners sees nothing about them; "took" is an `owner_drawing` marked with the partner, everything else marked is "spent for the shop"; the owner manages partners, the figures need REPORTS_ALL; a partner with history is archived, never deleted; own-pocket expenses, capital put in and profit sharing are not built (they need postings) — do not fake them with the mark.

## A cost corrected after the sale (owner 2026-12-10, ADR-175)
- Read ADR-175 before touching `sales/costfix.py`, `purchases.service.change_cost`, `devices/opening.change_cost`, `state.is_cost_fix` or the cost sheet of `DeviceDetailPage.tsx`.
- Rules: a cost correction on a sold unit always has both halves in one transaction — where it came in (that module's own `change_cost`) and the sale (`costfix.apply`: stock to cost of goods sold, dated like the sale, the bill line's `cost` and the bill's `cost_total`); nothing the customer was charged ever changes; a deleted sale takes its corrections back (`costfix.undo`); a cost correction is never a "move" for the sale's delete or its delete-check (change both together); a new way a unit's cost can change after a sale goes through `costfix`; `tests/test_cost_after_sale.py` pins the books.

## Old stock: its own list and a corrected cost (shopkeepers 2026-12-04, ADR-168)
- Read ADR-168 before touching `devices/opening.py`, `service.cancel_opening_stock`, `OldStockPage.tsx` or the cost sheet of `DeviceDetailPage.tsx`.
- ADR-174: a screen that searches bills shows `OldStockHits` (the old-stock units matching the same words, apart, opening the unit's page) — a new bill search gets it too; the unit's "Edit details" sheet starts with the cost and its "Correct cost" button, and the cost never becomes a plain field of that form.
- Rules: old stock is never a bill and never counted in purchases (stock against the owner's capital); a wrong cost is a dated correction group plus a `corrected` event, never an edit of the entry, while the shop holds the unit or it is out on a sale (ADR-175); removing an entry reverses its corrections too; the list's figures and filters are the server's (`/devices/opening-stock/entries`) and a row only hands over to the unit's page; cost only with VIEW_COST; `tests/test_old_stock_entries.py` pins the books.

## The eye on the screen (owner 2026-12-03, ADR-167)
- Read ADR-167 before touching `privacy.service.hidden_for` / `SCREEN_AREAS`, `ctx.hidden`, `lib/hide.ts`, `ScreenHide.tsx` or `StockSheetsPage.tsx`.
- Rules: the eye is the PIN lock's mechanism without a PIN — the request says what is hidden (`X-Hide`) and the server leaves it out as it does for a login without it; it only takes away, only on reading, never Settings, and nothing is stored on the server; it is not a lock and the menu must keep saying so; a refused page answers `screen_hidden`, never `locked`; asking prices are masked by the app (`useHide((h) => h.asking)`) on lists and a phone's page, never where a price is being charged; a new stock sheet gets a card on the Sheets tab, and the stock tabs wrap.

## Privacy & security: the owner's security PIN (owner 2026-11-27, ADR-147)
- Read ADR-147 before touching `backend/app/modules/privacy`, `CurrentContext.locked`, `lib/privacy.ts`, `PrivacyLock.tsx` or `PrivacyCard.tsx`.
- Who is under the PIN (ADR-149): the owner's login always, a manager's only when the owner switched "Also lock managers' logins" on (`_governed`), a salesman's or technician's never; a manager may type the PIN but never manages it.
- Settings and Forgot PIN (ADR-148): the `settings` area (Settings + Staff) is the only one that locks changes too (`WRITE_LOCKED`); paying the fee and the plan are never behind the PIN (`ALWAYS_OPEN`); a forgotten PIN goes owner → `pin_resets` → the provider approves in the control room (`PinResets.tsx`) → a one-time code kept only as a hash → the owner sets a new PIN — the provider never sees or sets a PIN, and no external service is needed; the unlocked permission list lives in `usePrivacy.openCaps`, never in the stored login.
- Rules: an area is a set of capabilities (`privacy.service.AREAS`) — the lock takes them away from an owner's GET and the ADR-146 rules do the hiding, never a second check; a shop without a PIN and an area runs as before; writes are never locked; the PIN exists only as its bcrypt hash and is never logged or returned; the unlock token stays in the app's memory (never `localStorage`) and nothing loaded while unlocked is kept on the phone; a place hidden by the lock asks with `useLocked` and shows `Masked`, a place hidden by a staff switch is just absent.

## The sale bill's designs (shopkeepers 2026-11-29, ADR-150)
- Read ADR-150 before touching `sales/designs.py`, the `design` part of `sales.service.receipt_html`, `profile.DESIGNS` / `header_parts` / `footer_parts` or `BillDesignCard.tsx`.
- Sticker designs (ADR-151, `labels/designs.py`, the choice in `LabelSheet.tsx`): the same rule for stickers — a design lays out the parts `labels.service` made, the ticks (`want`) decide what prints, the classic page stays byte for byte, a roll under 22 mm keeps the compact sticker; a new design must pass `e2e/label-designs.spec.ts` (nothing outside the sticker at 60 × 40, 50 × 30, 38 × 25 with every tick on). A QR is always `codes.svg("qr", …)` in a sized box — it scales by its `viewBox`.
- Rules: a design is only a look — `receipt_html` works out every figure and row once and a design lays them out (never a total or a tax line of its own); "classic" must keep printing exactly what it printed; a new thing on the bill is added to the pieces handed over (`P`) so every design shows it; a design prints nothing the bill does not know (no FBR line without an FBR number, no "checked" claim, real QR and bars from `barcodes.codes.svg`); an 80 mm design ends with `THERMAL_INK` and uses rules and boxes, never a filled band; only the two "English + Urdu" designs print two languages.

## The wait screen and the "done" messages (shopkeepers 2026-11-30, ADR-152)
- Read ADR-152 before touching `lib/busy.ts`, `BusyOverlay.tsx`, `lib/toast.ts`, `Toasts.tsx` or the `announce` call in `lib/api.ts`.
- Rules: a new maker of a file or print page runs inside `busy(...)` (never its own spinner); a "done" message comes only from `announce` after the server accepted the write — a screen does not raise one itself; a new write route that is not a finished piece of the user's work (a preview, a check) goes into `SILENT`, one that deserves its own words gets a line in `RULES` with `toast.<key>` in three languages (`toast.test.ts`); the messages never take a tap (`pointer-events: none`) and their words stay out of the page's text (`attr(data-text)`).

## The Android app is the same build (owner 2026-11-30, ADR-153)
- Read ADR-153 before touching the build mark in `vite.config.ts`, `lib/appVersion.ts`, `UpdateNotice.tsx`, `lib/open.ts`, or anything that saves, prints or opens something. The phone test is `docs/44-ANDROID-APP-TEST.md`.
- Rules: a screen never uses a browser-only way on its own — no `a.download`, `window.print()` or `window.open` in a feature file: a file goes through `DownloadButton` / `lib/share.ts`, a print page through `openPrintable`, an outside address through `openExternal`; a form that sends the user to another page and expects them back must keep its state (the app has one window); the build mark is a hash of the sources, so the APK and the site of one commit match — never add a build time or a machine's value to it; when a release changes what the phone test covers, add the step to `docs/44`.

## The three links and the installer (owner 2026-11-30, ADR-154)
- Read ADR-154 before touching `AppLinkCard.tsx`, the `windows` job of `deploy.yml`, `windows.yml` or the `/MobileShop-Setup.exe` part of `deploy/Caddyfile`.
- Rules: the web, Android and Windows links live in that one card — a new way to get the software gets a row there; the APK and the installer are built by the release and a failed build of either never stops the site's deploy; a shop made on a one-PC install gets `LOCAL_TRIAL_DAYS` without grace and then the ordinary soft-lock until a key (ADR-155) — never a second lock, and never an expiry on a database that had none; a call to Claude goes through `ai.service._Guard` so a failure is a plain message, and its cause is never sent to the app.

## A phone or an item instead of money (shopkeepers 2026-12-02, ADR-164)
- Read ADR-164 before touching `GoodsInstead.tsx`, the `goods` tile of `PayPicker`, or the `?party=&onkhata=1` start of the sale / purchase forms and `?party=&device=` of the exchange.
- Rules: goods are never a way of paying — no new payment method or posting; goods taken are a purchase from that person with nothing paid, goods given are a sale to him on udhaar, and the khata joins them (one old phone for one phone is the exchange); the panel only explains and opens the right form on that person; a walk-in has no khata, so a person is asked for; `tests/test_goods_instead.py` pins the books — keep it passing.

## The slip of a return (owner 2026-12-02, ADR-161)
- Read ADR-161 before touching `returns/slip.py`, `GET /returns/{id}/receipt` or `ReturnSlip.tsx`.
- Rules: the slip is the server's page and shows only what the return document and the ledger hold (never a figure of its own); it follows the shop's language, uses `profile.header_html / footer_html / money`, and the 80 mm size ends with `THERMAL_INK`; the amounts of a return to a seller print only with `VIEW_COST`; the app opens it with `openPrintable` — wherever a return is shown, `ReturnSlip` offers both sizes.

## The two return lists (shopkeepers 2026-12-02, ADR-160)
- Read ADR-160 before touching `returns/ledger.py`, `features/more/ReturnsLedger.tsx` or the `retl.*` texts.
- Rules: every figure is the server's (`GET /returns/ledger`) and is the returns report's (`report.report`) narrowed and added up — never a second way to work a return's money out; a filter asks the server and keeps whole returns; the file is the server's (`/returns/ledger/sheet`, through `_file`) and holds what the screen's filters hold; the bought side needs `VIEW_COST`; a person's balance goes through `access.party_balance`.

## Fee receipts and the provider's correction of a login number (owner 2026-12-02, ADR-159)
- Read ADR-159 before touching `plan/receipt.py`, `FeeReceipt.tsx`, `access.set_phone` or the login-number form of `AdminPage.tsx`.
- Rules: the receipt is one server page for the shop and the provider (`?format=a4|thermal`), only for an approved payment, and it works nothing out; the 80 mm branch ends with `THERMAL_INK`; wherever fee payments are listed, an approved one shows `FeeReceipt`; correcting a login number changes only the number, refuses one already in use and is written to the audit log — never a way to see or set a password.

## The Return screen: both kinds behind one door (shopkeepers 2026-12-01, ADR-158)
- Read ADR-158 before touching `features/sale/ReturnHub.tsx`, `returns/candidates.py` or where Home / F9 / More send "Return".
- Rules: the screen only finds the line and shows its bill and the person's khata — it posts nothing and hands over to the live forms (`/return/new?invoice=&line=`, `/purchases/{id}?return=1&line=`), never a second return form or a figure of its own; the list is the server's (`GET /returns/candidates`) and decides nothing (the posting and its preview do); the bought side needs `VIEW_COST`; every old address of the return form keeps working.

## A shopkeeper opens his own shop (owner 2026-11-30, ADR-157)
- Read ADR-157 before touching `auth/selfsignup.py`, `auth.service.signup`, `public/info.self_signup`, `SignupPage.tsx` or the sign-up offers on the landing and login pages.
- Rules: `SELF_SIGNUP` is the only switch that gives a trial — `PUBLIC_SIGNUP` (dev / tests) must keep making shops with no expiry; the trial's days are the provider's (`pricing.trial_days`), never a second number; the site offers sign-up only when `public/info.self_signup` says so; a new way to open a shop goes through `selfsignup.guard` and tells the provider; a one-PC install has its own trial (ADR-155).

## Visits to the public pages (owner 2026-11-30, ADR-156)
- Read ADR-156 before touching `public/visits.py`, `lib/visit.ts`, `POST /public/visit` or the Visitors card of `ProviderPage.tsx`. The marketing plan is `docs/45-MARKETING-PLAN.md`.
- Rules: only a count per day, page and source is kept — never an address, a device, a cookie or an id of a visitor; a new public address goes into `visits.PAGES` and calls `countVisit`; a logged-in user, the Android app and a one-PC install are never counted; the numbers are the server's and for the provider only.

## Report pages: one look, the reader's choices, whole rows (shopkeepers 2026-11-26, ADR-144)
- Read ADR-144 before touching `exports/frame.py`, `exports/options.py`, `exports.router._printable`, `exports/a4.py`, `DownloadButton.tsx` or `lib/share.printPagePdf`.
- Totals and the clock (ADR-145): a report's totals are the server's sum of its own columns (`a4.totals`) on the printed page only — Excel / CSV stay plain data; never total a rate, an age or a running balance. The side panel's quick rows keep the owner's order (`FIRST` in `SidePanel.tsx`) and must fit 1280×720 in all four designs (`appearance.spec.ts`). `LiveClock` is the device's clock, never a bill's time.
- Rules: a new report is made with `_file` or `a4.page` (it then has the look, `rcols` / `rhide` / `rnocost`, PDF / Excel / CSV) and offered with `DownloadButton`; a page with its own style ends its `<style>` with `frame.PRINT_SAFE`; the choices only remove columns the login was given — the report's own VIEW_COST rule stays; the server leaves columns out, the app never edits a report.

## Reports list (owner 2026-11-19, ADR-111)
- Read ADR-111 before touching `frontend/src/features/reports/catalog.ts`, `ReportsHub.tsx` or `ReportsHome.tsx`.
- Rules: `/reports` lists every report (it is not behind the `reports` module; the profit tabs live at `/reports?tab=…` and gate themselves); the list never computes or copies a report — an entry points at the screen where the report lives; **a new report or sheet gets an entry in `catalog.ts`** with its `hub.r.<id>.t / .d` strings in three languages and its module / role rule (`catalog.test.ts`).

## Old dealings and several pieces at once (dealers 2026-11-19, ADR-110)
- Plan: `docs/41-OLD-DEALINGS-AND-BULK-ENTRY-PLAN.md` — read it (and ADR-116 for the step-by-step form) before touching `ledger.post_party_opening_balance` / `old_dealing`, `OldBalance.tsx`, `OldDealingWizard.tsx`, `expandDraft` in `DeviceLineSheet.tsx` or the sale's "pick several" / "one price for all".
- Rules: a dealing from before the software is only a balance on the khata (`opening_balance` against the owner's capital) — never a device, stock, sale or profit, so no IMEI is asked; its total is the server's sum; it is undone by a reversing entry with a reason. The form asks one question at a time and picks brand / model like a purchase, but sends only a name, pieces and a rate — it never makes a device or a catalogue entry. "Several pieces" is an entry aid in the app only: every piece is still its own `devices` row and its own bill line.

## Built-in accessories list and variants (accessories shops 2026-11-20, ADR-118)
- Read ADR-118 before touching `accessories.variant_group / variant`, `service.create_with_variants` / `add_variants`, `accessories/library.py`, `seeds/accessory_library.py` or `ItemVariants.tsx`.
- Selling an item (ADR-176, `SaleItemHits.tsx`): the sale's own search box also finds accessories (under "All" once two letters are typed) and "Accessories" is a pill beside the device kinds; the list is `/accessories?sale_only=true` and a tap goes through the sale's `addItem` — never a second way to price or add an item.
- Buying an item (ADR-121): the purchase's item search shows the shop's items and the built-in list together; the compact `ItemForm` is four numbered steps and hands the pieces and cost to the bill (`Bought`) — inside a purchase an item is always made with zero stock, the bill brings the pieces. The stock screen's `KindTabs` (wrapping, with counts from `stock-status.by_kind`) is shared with the items' screen; keep every kind of stock one tap from the others.
- Purchase phase B (ADR-124): `KindCards` under the item search (search first, cards second — keep both); a line's `discount` comes off that line before the bill's discount is spread, and both together are `purchases.discount` — never a second total; `LineFoot` shows what a line comes to and earns. Freight is `extra_costs` and already lands in the stock cost.
- Easy Mode audit and the phases left: `docs/42-ACCESSORIES-EASY-MODE-AUDIT.md` (ADR-123) — read it before more accessories work; build only what its §5 lists and the owner orders. A shop without phones or laptops has one stock, its items: `/stock` goes there (`StockGate`), and on "All stock" the accessories are part of the list and of its search (`ItemsInStock`); a question with one answer is not asked (the purchase's source cards).
- Details by kind and colour × size (ADR-127): what a new item is asked about its kind is one line of `KIND_DETAILS` in `ItemForm.tsx` (existing fields only, each on the screen once — never a new column for it); colour and size together are a pair per item (`BothPicker`), sent with `variantBody` so `color` and `size` land in their own fields.
- Rules: a variant is an ordinary `accessories` row with its own stock, cost, SKU and barcode — never a quantity inside another item; variants are made only through `service.create` (one transaction, all or none); the built-in list is data in `seeds/accessory_library.py` searched in memory and is read-only (no table, nothing per shop) — a new line is added there; "… for <model>" lines are made from the catalogue's models, never stored.

## What a shop trades — accessories-only / laptop-only shops (owner 2026-11-19, ADR-109)
- Audit of the "Accessories Business Mode" brief, what exists, what is left: `docs/40-ACCESSORIES-MODE-AUDIT.md` — read it before adding an accessories, wholesale or branch feature; build only what its matrix marks missing.
- ADR-122: the provider chooses the lines with three ticks (`TradePicker` in `AdminPage.tsx`) that write those same module keys; a line a shop does not have is shown locked with a WhatsApp request (`NotInPackage.tsx`) — the shop can ask, only the provider switches; `order.apply` keeps a shop set up without accessories that way.
- ADR-162: a shop set up for accessories only (`useTrade().devices` false) is shown nothing about phones — no phone kinds, counts, IMEI words, phone settings or locked "ask for mobiles" chips; a new screen or text about phones asks `useTrade()` and is hidden or worded for items (`goods.*`), and `e2e/accessories-only.spec.ts` must keep passing. Repairs stays its own module, but ADR-163: the tick that leaves a shop with neither Mobiles nor Laptops takes `repairs` out with it (`TradePicker`), and `order.apply` does not bring it back for such a shop; Repairs ticked by hand is kept.
- Rules: what a shop trades is derived from its modules (`admin/modules.lines`, `useTrade` in the app) — mobiles unless `no_mobiles`, plus `laptops`, `accessories`; never add a second business-type setting; `no_mobiles` is opt-in and must stay absent for existing shops; a shop without mobiles adds no phone / tablet / watch (server) but keeps and sells what it has; a package order never removes a provider-set switch (`OPT_IN`).

## One model, one name (a mobile shop 2026-11-21, ADR-125)
- Read ADR-125 before adding a list, count or filter by phone model.
- Rules: a model is its brand and its name whatever the capitals and spaces (`catalogue.service.name_key`); a shop may hold two records of one model, so count and group by brand + `name_key`, filter with `same_model_ids`, and never by the bare `model_id`; the model picker offers one record per name; no record is merged or rewritten.

## Laptops (shopkeepers 2026-11-18, ADR-108)
- Research, plan and what is not built: `docs/39-LAPTOPS-PLAN.md` — read it before touching `devices.category` handling for `laptop`, `seeds/laptops.py`, `types.laptop_line` / `laptops_on`, or the laptop part of `DeviceLineSheet.tsx` / `DeviceSpecs.tsx`.
- Rules: a laptop is a `devices` row with `category = "laptop"` (never a second model); only a shop with the `laptops` module can add one, and a shop without it sees no laptop type, brand or model; identity is the serial number (or the shop's `LAP…` code), never an IMEI; a new laptop detail is a `specs` key, asked as common or under "More details"; the naming line is `laptop_line` on the server and `laptopLine` in the app — change both.

## Mobile numbers of any country (shopkeepers 2026-11-18, ADR-107)
- Read ADR-107 before touching `core/pk.normalise_phone`, `frontend/src/lib/phone.ts` or `PhoneInput`.
- Rules: a Pakistani number is stored as `03XXXXXXXXX` (never changed), any other as `+<code><number>`; every phone field goes through `normalise_phone` on the server and `PhoneInput` in the app; a WhatsApp link is built with `wa_number` / `waNumber`, never with a literal 92; the country table in `phone.ts` and `pk.py` change together (`tests/test_phone_countries.py`).

## The shop's own price code (shopkeepers 2026-11-20, ADR-117)
- Read ADR-117 before touching `labels/pricecode.py`, `labels.service.shop_code`, the `code` / `pcode` sticker ticks or `PriceCodeCard.tsx`.
- Rules: the pattern lives in `shops.price_code` (NULL = the 10-letter code word, as before); a coded price is printed only with `VIEW_COST` and the pattern is never sent to a login without it; the app never encodes a price — the settings page asks `POST /labels/price-code/preview`; a unit sign may equal a digit's sign (the shopkeepers' own pattern does); print a coded price through `shop_code`, never `cost_code` directly.

## Amanat to anyone, sticker ticks, IMEI barcode (shopkeeper 2026-11-18, ADR-106)
- Read ADR-106 before touching `loans.create_loan`, `labels/service.py` (`_fields`, `_device_parts`) or `LabelSheet.tsx`.
- Rules: amanat goes to any person of the shop (no kind check); the sticker's bars are the IMEI when the phone has a real one (15 digits), the shop's own code otherwise or when asked (`bar=code`) — `devices.barcode` itself never changes; a new sticker field must keep old apps printing what they printed (`fv`).

## Printers and the printer guide (owner 2026-11-20, ADR-119)
- Read ADR-119 before touching `PrintersCard.tsx`, `PrinterGuidePage.tsx`, `labels/printer_test.py` or the `printers.*` / `pguide.*` texts.
- Rules: the app never talks to a printer — every print goes through the device's own print window, and no screen may say otherwise; printer choices live on the device (`localStorage`), never on the shop; the test page is the server's and carries no shop data; printer advice is written once, in `pguide.*` in three languages (the guide at `/printer-guide` is public), and must not name a model as tested unless it was.
- An 80 mm slip (ADR-135): a thermal head drops grey and thin text, so every 80 mm print page ends its `<style>` with `profile.THERMAL_INK` (all black, semi-bold at least); A4 pages keep their look (`tests/test_thermal_ink.py`).

## Barcodes, labels, scanning (owner addendum 4, 2026-10-31, ADR-036)
- Spec `docs/22-BARCODES-SPEC.md`; what existed / what was built / assumptions / scanner test `docs/23-BARCODES-PLAN.md` — read it before touching `backend/app/modules/barcodes`, `modules/labels`, `frontend/src/lib/scanner.ts` or `ScanListener.tsx`.
- Rules: a barcode is assigned inside the purchase / item-creation transaction and never changes; each barcode keeps its type; uniqueness spans phones, items, IMEIs and SKUs; screens take scans with `useScan`, the shell handles the rest; labels stay the ADR-024 print page.

## Accessories purchase parameters (owner addendum 5, 2026-10-31, ADR-037)
- Spec `docs/24-ACCESSORIES-SPEC.md`; audit, gap table, migration plan, assumptions `docs/25-ACCESSORIES-PLAN.md` — read it before touching `backend/app/modules/accessories`, the misc lines of `purchases` / `sales`, or `frontend/src/features/accessories`.
- Rules: `qty` is always pieces and `price` is the retail price; every incoming movement opens a batch and every outgoing one empties the oldest first (`stock.py`); valuation / negative stock / units come from `shops.item_prefs`; the minimum price uses the `below_asking` rule, below cost needs the owner; nothing on an item is ever deleted — adjustments need a reason.

## Tablets and smart watches (owner addendum 6, 2026-10-31, ADR-038)
- Spec `docs/26-TABLETS-WATCHES-SPEC.md`; audit, gap table, decision, migration plan, assumptions `docs/27-TABLETS-WATCHES-PLAN.md` — read it before touching `backend/app/modules/devices/types.py`, `DeviceIdentity`, `DeviceLineSheet.tsx`, `DeviceSpecs.tsx` or the stock filters.
- Rules: `devices.category` is the device type (never add a second one); spec-sheet keys live in `types.SPEC_KEYS`; a used tablet / watch is bought only with its lock checks (phones by `device_prefs.require_lock_check`) and a unit with a lock still on is never sold; reclassification writes an event and touches nothing else.

## Provider console (owner 2026-11-01, ADR-039)
- Brief, audit, assumptions `docs/28-PROVIDER-CONSOLE-PLAN.md` — read it before touching `admin/business.py`, `admin/licenses.py`, `ProviderPage.tsx` or the redeem / heartbeat routes.
- Rules: every issued key is stored in `license_keys` (never only the redeemed nonce); figures are derived from `fee_payments` / `organisations`, never stored; activity stamps are best-effort and never block a request.

## Shop business profile (owner 2026-11-01, ADR-040)
- `docs/30-BUSINESS-PROFILE-PLAN.md` — read it before touching `auth/profile.py`, `BusinessProfile.tsx` or a printed document's header.
- Rules: printed documents use `profile.header_html / footer_html / money`; the app writes money only through `formatMoney` / `withCur` (never a literal "Rs."); money stays PKR.

## Len-den — money given / taken with no bill (owner 2026-11-02, ADR-041)
- `docs/32-LENDING-PLAN.md` — read it before touching `payments` (purpose / settle), `shopaudit/lending.py` or `PartyLending.tsx`.
- Rules: len-den is a payment with `purpose = 'lending'` in the person's one khata, posted as ledger type `lending`; it is never allocated when made; open len-den is derived (unallocated lending out − in); adjusting against bills moves no money, only bill paid / status; return dates live on the entry (`due_date`), the person's status is derived (`payments/lending_due.py`), reminders go only to people who owe the shop.

## Repair labs and the repair sticker (owner 2026-11-03, ADR-044)
- `docs/34-REPAIR-LABS-PLAN.md` — read it before touching `repairs/labs.py`, `labels/repair_labels.py`, `shopaudit/repairs.py`, `RepairLabs.tsx` or `RepairSticker.tsx`.
- Rules: a lab is a `technician` party; one `repair_dispatches` row per trip, one open per job; the lab's charge is booked on return (customer phone → cogs, own phone → its cost) and never again at delivery; the sticker never prints the screen lock.

## Branch transfers (owner 2026-11-04, ADR-046)
- `docs/35-COMPETITOR-RESEARCH.md` §5 item 2 — read ADR-046 before touching `backend/app/modules/transfers` or `frontend/src/features/transfers`.
- Rules: a move never changes a device row's `shop_id` — the sender's row gets `transferred_out` (status `transferred`), the receiver's row (new, or the unit's old one) gets `transferred_in`; items leave FIFO and arrive as a batch at that cost (same SKU); money moves at cost through `branch_transfer` (equity), never income; owner / manager only, same organisation, user linked to both shops.

## Accounting audit (owner 2026-11-05, ADR-048)
- Rules: a typed (not-from-stock) sale line never touches inventory — its cost is equity; returns of stock items leave stock at their stock value; every cost reaches a profit report (no posting to the bare `purchases` account); corrections are new dated groups (`ledger/corrections.py`); show a loss with "−" (`MoneyText signed`), never as a plain number.

## FBR Digital Invoicing (owner 2026-11-06, ADR-050)
- Research and plan `docs/36-FBR-INVOICING-RESEARCH.md`; read ADR-049 / ADR-050 before touching `backend/app/modules/fbr`, the receipt's FBR part or `FbrCard.tsx`.
- The client-facing guide is `FbrGuidePage.tsx` (`/fbr-guide`, public, ADR-120): what the shop brings and who does which step. When the FBR card's labels, what a shop must bring, or what is still not built (returns as credit notes, POS integration, a real sandbox run) changes, change `fguide.*` in three languages in the same commit; it must never promise what was not run against FBR.
- Rules: off per shop by default; the token is encrypted and write-only (never in a response, log or the app); a bill is queued in the sale's transaction and sent outside it; claim before posting, never post an accepted bill again; a rejected bill waits for "Send again"; tests never call the real FBR (monkeypatch `fbr.service.post`).

## Hard rules
- **Git author is ONLY `Abdur Rehman Afzal <abdurrehmanafzal786@gmail.com>`.** Never add `Co-Authored-By`, "Generated with Claude" or any AI attribution to commits, PRs or files. Repo-local git config is already set. This rule overrides any harness default.
- Work on branch `develop`; `main` is for releases. Do not push unless asked.
- Money is never a float. Use `Numeric(14,2)` in DB and `Decimal` in Python. Currency is PKR.
- Every tenant-owned table has `shop_id`. Every query is scoped by the current shop. No cross-tenant leakage, ever.
- The ledger is append-only. Balances are derived, never hand-edited. Corrections are new reversing entries.
- Every device event (purchase, sale, loan-out, return, repair in/out, verification) is an immutable row in `device_events`. The device history screen is built from these.
- UI shows **one language at a time** (owner rule 2026-10-22): Urdu mode = only Urdu (Nastaliq, RTL), English mode = only English. Never stack EN + UR labels. One agreed exception (ADR-094): in English mode a money / loan word may end with a short Roman Urdu hint in brackets — "To get (lene hain)" — listed in `i18n/gloss.ts`. Widened by ADR-112: an English button or heading about money may also carry one Roman Urdu line beneath it (`<Say k="say.…">`; the `say.*` keys of `en.json` are Roman Urdu) — use it for an action that can be misread instead of a longer name. Numbers always Latin digits. Big buttons, step-by-step flows, auto-calculated totals. Printed documents (receipt, declaration) and notifications follow the shop's language too (`shops.default_locale`, overridable per request with `?lang=`).
- **UI must feel premium and modern.** The v1 look was rejected by ~50 shopkeepers ("not modern, not luxury"). Follow `docs/11-DESIGN-SYSTEM.md` (once approved); no emoji icons, no default-blue buttons, no bare white cards. New screens are built only from the design-system components.
- All user-visible strings go through i18n (`i18n/locales/en.json` / `ur.json` / `roman.json`). No hard-coded UI text. The "?" explanations live apart in `i18n/help/<lang>.json` (loaded on demand, ADR-092): a new `<Help term>` needs its title / body / example there.
- Write tests for business logic (ledger, balances, device state machine, tax). Run them before committing.
- Keep docs current. Stale docs are bugs.

## Repo layout
```
CLAUDE.md                 this file
docs/                     living documentation (01..10) + archive/ of the old v1 docs
backend/                  FastAPI v2 (Python 3.12, SQLAlchemy 2, Alembic, pytest)
frontend/                 React + Vite + TypeScript + Tailwind PWA (web; Android/iOS via Capacitor later)
legacy/                   v1 prototype (reference only; do not extend). See docs/08-LEGACY-AUDIT.md
.claude/skills/           project skills: kickoff, handoff, pk-mobile-domain
```

## Running (v2)
Backend (Windows):
```
cd backend
py -3.12 -m venv .venv
.venv\Scripts\pip install -e .[dev]
set PYTHONUTF8=1
.venv\Scripts\alembic upgrade head
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```
Frontend: `cd frontend && npm install && npm run dev` (port 5173). Phone on same Wi-Fi: `npm run dev:lan`, open `http://<PC-IP>:5173` (allow Windows Firewall for Node).
Always set `PYTHONUTF8=1` on Windows before running Python; Urdu/emoji output otherwise crashes on cp1252.
Legacy v1: see `docs/08-LEGACY-AUDIT.md` → "How to run".

## Language
The owner writes in Roman Urdu. Reply in Roman Urdu for conversation; keep code, commits and docs in English.
