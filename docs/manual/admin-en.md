# Mobile Shop — Super Admin Manual

## 1. What the super admin does

Mobile Shop is sold to shops as a service. Every shop gets its own private stock, khata, bills and staff. The person at OOP Solutions who runs the business side above all these shops is the **super admin**. Your work is to:

- **Open shops** for new customers, including those who ask on the website, and watch the shops that open their own free trial.
- **Set each shop's plan**: the package, what the shop trades, the monthly fee, a special price and the date it is paid until.
- **Take fees**: approve or reject the payments shops report, record cash you receive by hand, and print a receipt for each.
- **Issue renewal codes (license keys)**, mainly for shops on the one-PC (offline) install.
- **Watch the business** in the business console: income, fees coming and overdue, who uses the app, and where your website's visitors come from.
- **Help shop people**: a forgotten password or security PIN, a wrong login number, a problem inside a shop, a few extra days.
- **Send papers and links**: the renewal invoice, the login card, and the links to the web, Android and Windows versions.
- **Look after the data**: freeze a customer who does not get in touch, back up or clear one customer's data, and keep the backup of the whole software.

All of this happens in the **control room**, which has its own address and frame, apart from the shop screens. No shopkeeper can open it.

> **Important:** A shop that stops paying is only paused: it can still view, pay and back up, and its stock, khata and bills stay exactly as they were until it is renewed. Data is removed only by the two tools of chapter 8, **Clear the entries** and **Delete for ever**, and only after you type the shop's name, write a reason and tick that you understand. Even then the server keeps a full copy first.

### The words used in this manual

| Word | What it means |
|---|---|
| Plan (package) | trial, basic, pro or chain; decides which parts of the app the shop gets |
| Paid until | The last day the shop's fee covers |
| Grace days | Days after "Paid until" when the shop still works fully, with a red reminder |
| Locked | Grace days are over: the shop can only view, pay and back up its data |
| Renewal code / license key | A signed code that adds months to one shop's plan; works without internet, once |
| Magic link | A web link that shows a key to the shopkeeper for 7 days, without a login |
| One-PC install | The Windows version of the app that runs on one shop computer, without your server |
| Control room | Your own screens at your website address followed by /control: shops and plans, Business, My profile |
| Late fee | One extra amount a shop owes when it has not paid by the end of its grace days |
| Frozen | A customer you stopped until it gets in touch: nobody of it can log in, nothing is changed |
| Deleted (the bin) | A customer you closed: it leaves your lists, all its records are kept, it can be brought back |

## 2. Becoming a super admin and opening the screen

### Who is a super admin

A person is a super admin only because their mobile number is on the server's list of super-admin numbers. There is no button in the app for it, so no shop owner or staff member can give himself this power. Once the number is on the list, the person simply logs in with it.

> **Note:** The super-admin numbers and the WhatsApp number that receives your alerts are server settings (SUPERUSER_PHONES and ADMIN_WHATSAPP), set as described in the Operations runbook.

### Opening the control room

1. Log in with your super-admin mobile number and password.
2. Tap **More** at the bottom of the screen.
3. At the very top of More you see a dark banner, **Super admin**, with "Open a new shop" under it. Tap it.

![The More menu: the dark Super admin banner at the very top, above Daily work](shot:admin-more)

You can also type your website address followed by /control in any browser, for example on your own computer. If you are not logged in, the app asks you to log in and then brings you back to the control room. The old address ending in /admin still works and leads to the same place.

The control room opens in its own frame, without the shop's menus around it. The bar at the top shows **Mobile Shop · Control**, your name, the language buttons (اردو, Roman, EN) and **Log out**. Under it are the tabs:

| Tab | What it is for |
|---|---|
| **Shops and plans** | The Super admin page: every customer, fees to check, requests, links and backups (this chapter) |
| **Business** | The business console: income, shops, payments, keys and visitors (chapter 7) |
| **My profile** | Your company's name, logo, contact lines and services, printed on the papers you send shops (chapter 10) |
| **Open the shop app** | Goes back to the ordinary shop screens |

Someone who logs in without a super-admin number and opens this address sees only **Only for the software provider**, with a button back to his shop. The server checks who you are on every request; the frame only keeps the two apart.

### The Super admin page

A line under the title says **Only you (the product owner) see this page**.

![The top of the Super admin page: Open a new shop, the Business console button, the Android app card and the Software fees card with one payment to check](shot:admin-01)

From top to bottom the page has:

| Part | What it is for |
|---|---|
| **Open a new shop** (top right) | Opens a new customer shop (chapter 3) |
| **Business: fees, shops, keys** | Opens the business console, the same as the **Business** tab (chapter 7) |
| **Links to send to a shop** card | The web, Android and Windows links, and the offline Android app on trial (chapter 9) |
| **Backup of the whole software** card | The nightly backups of every shop's data (chapter 11) |
| **Software fees** card | This month's fees and how many payments are waiting, the **Payment accounts**, **Billing settings** and **Website prices** buttons on their own row, then each payment to check (chapters 4 and 5) |
| **Shop requests from the website** | People who asked for a shop on the website (only shown when there are some) |
| **Security PIN resets** | Shop owners who forgot their security PIN (only shown when there are some; chapter 8) |
| **Password requests** | Shop people who tapped "Forgot password?" (only shown when there are some) |
| Search, the filter buttons, **City** and **Customer shops** | Every shop, with its plan, days left and fee; tap one to manage it |

Every heading has a small **?**: tap it for a short explanation with an example.

> **Tip:** Your super-admin login also opens your own demo shop. Set its plan to **Unlimited** so it never gets fee reminders.

## 3. Opening a new shop

Most shops are opened by you. When self sign-up is switched on, a shopkeeper can also open his own shop with a free trial (see "A shop opened by its owner" below). Before you open one yourself, agree the package and price with the shopkeeper (chapter 4) and ask for the shop's name, city, his name, his mobile number (it becomes his login) and the language his staff read best.

### Opening the shop step by step

Example: Bilal Ahmed runs **Star Mobiles** on Hall Road, Lahore. His number is 0321 5550002.

1. On the Super admin page tap **Open a new shop** (top right).
2. Fill **Shop name** (Star Mobiles (Hall Road)), **City** (Lahore), **Owner's name** (Bilal Ahmed) and **Owner's mobile (login)** (321 5550002; the +92 is already there).
3. **Password for the owner**: at least 6 characters, easy to type on a phone, for example ms4821.
4. **Shop language**: **Urdu** or **English**, the language his app, bills and WhatsApp messages start in.
5. **Plan and fee**: tap **trial**, **basic**, **pro** or **chain**.
6. **What does this shop trade?**: tick **Mobiles, tablets and smart watches**, **Laptops** and **Accessories** as he buys and sells (chapter 4). A mobile shop keeps Mobiles ticked; an accessories shop ticks only Accessories.
7. Leave **Follow the plan** ticked unless you agreed special modules (chapter 4).
8. Tap the big **Open a new shop** button. It stays grey until every field above is filled correctly.

![The Open a new shop form: shop name, city, owner's name, owner's mobile, password, shop language and plan](shot:admin-newshop)

### Sending the login

The sheet now says **Shop opened** and shows **Give these login details to the shop owner**: the mobile number and the password, in large digits.

1. Tap **Send on WhatsApp**. WhatsApp opens with a ready message to the owner: the shop name, his login, his password, the website address and the Android app link. Press send.
2. Tap **Open another shop** for the next one, or close the sheet.

> **Important:** A shop you open starts with **no end date** ("Unlimited" in the list). If you promised a trial of some days or a paid month, open the shop from the list right away and set **Paid until** (chapter 4). Otherwise the shop will never get a reminder and will never lock.

### Opening a shop from a website request

The website has an **Open my shop** form: name, shop name, city, mobile number, the plan (**Free trial**, basic, pro or chain) and an optional note. When a visitor taps **Send request**, you get a WhatsApp message and the request appears at the top of the Super admin page under **Shop requests from the website**.

![Shop requests from the website and Password requests, above the search, the filter buttons and the list of customer shops](shot:admin-02)

Each request shows the full shop name and city, then the person's name, his number, the plan he chose and the date. On the line under it are three buttons:

| Button | What it does |
|---|---|
| **Open a new shop** | Opens the new-shop form already filled with his shop name, city, name, number and the plan he chose, plus a ready password. Check it, then tap **Open a new shop**. The request closes by itself. |
| Green WhatsApp circle | Opens a WhatsApp chat with him, to talk about price or ask a question first |
| Tick | Marks the request done without opening a shop (for example a duplicate, or someone who changed his mind) |

Example: Usman from Saddar, Karachi asks for basic. Tap the WhatsApp circle, agree Rs. 2,000 a month, then tap **Open a new shop**, check his filled details, tap the button and **Send on WhatsApp**.

When the visitor came from a link that names its source (chapter 7, Visitors), the request also shows **Came from:** and the source, for example "Came from: facebook".

### A shop opened by its owner (free trial)

When self sign-up is switched on, the website and the login page offer a shopkeeper to open his own shop. He fills his details, and his shop starts at once on the **trial** package for the number of days set in **Website prices → Free trial (days)** (chapter 4), with no grace days after it. When the trial ends he sees the ordinary fee screens and pays like any shop; his first approved payment gives him the usual grace days back.

You get a WhatsApp message for every such shop. In **Customer shops** it carries the chip **Opened by its owner**, with the place he came from (for example "Opened by its owner · tiktok"). You do nothing to open it; call him, help him start, and agree his package.

- One mobile number can open one shop only, so one number gets one trial.
- Self sign-up is a server setting (SELF_SIGNUP), switched on or off as described in the Operations runbook. While it is off, the website offers only the request form above.
- A shop on the one-PC install never uses this; it has its own trial.

### The list of customer shops

Below the requests is a search box, the filter buttons, the city chips and **Customer shops**.

![Customer shops: each row shows the owner, the plan with days left or Unlimited, and the monthly fee or "no fee set"](shot:admin-03)

Each row shows the shop and city, the owner and his number, a chip with the plan and time left (for example "basic · 12 days left", "pro · expired 3 days ago", "trial · Unlimited" or "Locked"), and the monthly fee or "no fee set". Some rows carry one more chip: **Opened by its owner**, **Frozen** (chapter 8) or **Owes Rs. …** (fee still unpaid, chapter 5). The filter buttons, each with its count:

| Button | Shows |
|---|---|
| **All** | Every shop, with the total count |
| **Fees due** | Shops whose plan ends in 7 days or less, or has already ended but is still in its grace days |
| **Locked** | Shops whose grace days are over |
| **Fee unpaid** | Shops that still owe a fee or a late fee (chapter 5) |
| **Frozen** | Customers you froze (chapter 8) |
| **Deleted** | Customers you moved to the bin, and the list of data cleared or deleted for ever (chapter 8) |

**Shops by city.** When your shops are in more than one city, a row of chips under the filters shows **City**, **All cities** and each city with its number of shops, for example "Lahore 12". Tap a city to see only its shops; tap it again, or **All cities**, to see every shop. **More cities** shows the rest when there are many. A city is counted once whatever its capitals and spaces ("lahore" and "Lahore " are one city), and shops in Deleted are not counted.

The search box finds a shop by name. Tap a shop to open its sheet. From top to bottom it has: the freeze card, **Open this shop**, the owner's password, **Change the login number**, **New quick PIN**, the modules, **Plan and fee**, the shop's grace days, **Record a payment**, **Special price for this shop**, **Payment received: package, modules and months**, the **Login card**, the **Renewal invoice**, **Give the package now, fee later**, **Renewal code**, **Add a branch**, **This customer's data** and **Delete this customer**. Each is explained in the chapters below.

### Adding a branch for the same owner

When an owner opens a second shop, do not open a new shop for him. Add a branch instead, so he uses the same login and pays one fee.

1. Tap his shop in **Customer shops**.
2. Scroll to **Add a branch**.
3. **Shop name**: for example Star Mobiles 2 (Hafeez Centre). **City**: Lahore.
4. Tap **Add a branch**.

He now switches between his shops in More → My shops with the same login. Each shop keeps its own stock, khata and bills, while the package and the fee stay one.

## 4. Plans, prices and billing settings

### The four packages

Every shop is on one package. The package decides which parts of the app the shop can use. The basics are always on for every package: stock, sale, purchase, return, udhaar khata, payments, bills, ID check, the day's hisaab, settings and staff.

| Package | Who it is for | Extra parts it switches on |
|---|---|---|
| **trial** | A new shop trying the app | Everything |
| **basic** | A small shop | Accessories and watches, expenses and day close, hold a sale, tax on bills |
| **pro** | A busy shop | Everything in basic, plus repairs, exchange, profit and reports, download and share (PDF / Excel), WhatsApp messages and reminders, installments (qist), staff attendance (hazri), the assistant and photo reading |
| **chain** | An owner with several shops | Everything, including loans to other shops (amanat) |

### The list prices: Website prices

The list prices are yours to set. In the **Software fees** card tap **Website prices**. What you save here shows at once on the website and on every shop's fees page; it never changes the agreed fee of a shop on its own package.

| Field | What it sets |
|---|---|
| **Per month (Rs)** and **Setup, one time (Rs)** | For each of basic, pro and chain. Out of the box: basic Rs. 2,000, pro Rs. 5,000, chain Rs. 7,500 a month. |
| **A year costs (months)** | The website's yearly offer, for example 10: a year costs 10 months |
| **Free trial (days)** | How long a trial a shopkeeper gets when he opens his own shop (chapter 3) |
| **Discount for each year paid ahead (%)** | The discount a shop gets on the fees page for each year it pays at once, for example 5: one year 5% off, five years 25% off |
| **Longest package (years)** | The most years a shop can pay for at once, at most 5 |
| **Sale for everyone (% off · 0 = none)** and **Sale until** | A sale on the list price of every package and module, until the date you choose or until you set it back to 0 |
| **Module added to a package** | The monthly price of one module bought on top of a package; 0 means it is not sold on its own |
| **Add-ons** | Your own extra items (for example a training visit), with their price in three languages, per month, per year or once; **Add an add-on** makes a new one |

Tap **Save**.

> **Note:** The website's yearly offer ("a year costs 10 months") and the fees page's discount per year are two separate settings. Keep them telling the same story, or decide which one you want to offer.

### What the shop chooses when it pays

On its **Software fees** page a shop owner sees the packages, the modules he can add and what each costs, and chooses how long: 1 month, or 1 to 5 years with the yearly discount. The total is always worked out by the server, never by the phone. His own package costs his own agreed fee; another package costs the list price. Nothing changes for the shop until you approve his payment (chapter 5). Choosing a smaller package only hides modules; it never deletes data.

### A special price for one shop

To give one shop a package for less than the list price, open its sheet and scroll to **Special price for this shop**.

1. Tap the package: basic, pro or chain.
2. **Price per month (Rs)**: for example 3000.
3. **For how many months (empty = no end)**: for example 6.
4. **Note for the shop (optional)**: the shop sees this note, for example "Price for our first customers".
5. Tap **Give this price**. A green line says **Saved. The shop now sees this price.**

The shop's fees page now shows the list price crossed out with his own price beside it, how many months are left at that price, and your note. Only an approved payment uses up the special months; looking at the page or a rejected payment uses nothing. When the months are used up, the package costs the list price again. The sheet shows the price and **N months left** (or **no end**); **Remove the special price** ends it at once.

Example: pro is Rs. 5,000. You give Ali Mobiles pro for Rs. 3,000 for 6 months. He sees 5,000 crossed out and 3,000. If he pays for a year, 6 months are at 3,000 and 6 at 5,000, with the yearly discount on top.

> **Note:** A sale for everyone never touches a shop's agreed fee or its special price, and the fee stored after a sale order is the list price, so the sale ends when its date ends.

### Setting a shop's package, fee and paid-until date

Tap a shop in **Customer shops**. Its sheet opens with the owner, the number of users, the plan chip and the **Expires** date. Scroll to **Plan and fee**.

1. Tap the package: **trial**, **basic**, **pro** or **chain**.
2. **Monthly fee (Rs)**: what this shop pays you each month, for example 1500. Leave it empty or 0 for no fee.
3. **Paid until**: the last day the shop's fee covers. Reminders count down to this date.
4. **Note (only you see it)**: your own remark, for example "Pays every 3 months; first month free". The shop never sees it.
5. Tap **Save plan**.

Under the fee fields there are three quick buttons: **+1 month**, **+3 months** and **+12 months**. Each one adds months to the plan and saves at once. The months are added from **Paid until** if that date is still ahead, otherwise from today, so a shop that pays early never loses days.

Example: Star Mobiles is paid until 20 November. Today is 10 November and Bilal asks for 3 more months. Tap **+3 months**: paid until becomes 20 February.

> **Important:** The +1 / +3 / +12 buttons only move the date. They do not record any money. When money has come in, use **Record a payment** (chapter 5) instead: it moves the date and also keeps a receipt.

> **Important:** If you clear the **Paid until** box and tap **Save plan**, the shop gets no end date. It will never get a reminder and never lock. Do this only on purpose.

The button **Unlimited** does the same thing deliberately: it removes the end date. Use it for your own demo shop, a friend's shop or a lifetime deal.

### Two worked examples

**A 14-day trial.** Hamza Iqbal of Hamza Mobile Centre, Multan wants the free trial. Open his shop on **trial**, then in his sheet set **Paid until** to 14 days from today, leave the fee empty and tap **Save plan**. When he chooses basic, tap **basic**, type 1500 in **Monthly fee (Rs)**, **Save plan**, and take his first payment (chapter 5).

**A year paid at once.** Ali Mobiles takes pro for a year and pays Rs. 30,000. Tap **pro**, type 3000 in **Monthly fee (Rs)** and **Save plan**; keep the monthly figure here, because the business console uses it for monthly income. Then **Record a payment** with amount 30000 and months 12.

### How the list shows each shop's state

The plan chip in **Customer shops** and in the shop's sheet is violet while the plan runs (or has no end date), turns amber when 7 days or less are left, and red once the plan has ended or the shop is locked.

![Plan chips: violet for running or unlimited, amber when 7 days or less are left](shot:admin-14)

![Shops with a fee set, such as Reminder Shop on pro with 30 days left at Rs. 2,500 a month, among shops with no fee set](shot:admin-05)

### What a shop trades: three ticks

At the top of **Modules for this shop**, in a box of its own, **What does this shop trade?** has three ticks:

| Tick | The shop sees |
|---|---|
| **Mobiles, tablets and smart watches** | Phones, tablets and watches, IMEI, the phone settings |
| **Laptops** | Laptops, with their serial numbers and specs |
| **Accessories** | Items in pieces: chargers, covers, handsfree and so on |

Any mix is allowed: mobiles only, accessories only, laptops with accessories, or all three. One tick always stays on. What is not ticked cannot be added to stock in that shop and is hidden in its app; where it would have been, the shop sees "not in your package" with a WhatsApp button to ask you for it. Only you switch a line on. Unticking never deletes anything the shop already has: it keeps and can sell it.

**Repairs goes with the devices.** When you untick Mobiles and Laptops is not ticked either, the shop is accessories only and has nothing to repair, so **Repairs** is switched off with it and a line says so. If this accessories shop does take phones for repair, tick **Repairs** in the list below by hand; it stays. When you tick Mobiles or Laptops again, Repairs comes back if the package has it.

After a change a yellow box says **Not saved yet. The shop's app changes only after Save.**, with **Save modules** beside it. Tap it. For an accessories-only shop a green line then says the shop shows nothing about phones once its app is opened again.

> **Tip:** A package the shop buys on its fees page never changes these ticks. An accessories shop that buys pro stays an accessories shop.

### Modules for this shop

A shop may need one part of a higher package. While **Follow the plan** is ticked under **Modules for this shop**, the shop gets its package's parts, and they change by themselves with the package. Untick it and only the parts you tick are on, whatever the package; tick it again to go back.

Example: a basic shop at Rs. 1,500 also wants repairs for Rs. 2,000 a month. Untick **Follow the plan (basic)**, tick **Repairs**, tap **Save modules**, then set **Monthly fee (Rs)** to 2000 and tap **Save plan**.

### Billing settings: where shops pay and when they are reminded

These settings are for all shops at once. On the Super admin page, in the **Software fees** card, tap **Billing settings** (on the button row under the card's title). If the button is red, your real details have not been filled in yet.

![Billing settings: your bank details and support numbers, with the reminder schedule starting below them](shot:admin-billing)

Fill in once:

- **Bank name**, **Account title** (exactly as the bank shows it), **Account number**, **IBAN** (24 characters starting with PK) and **Branch**.
- **Support phone** and **Support WhatsApp**: where shops call for help and send payment screenshots, for example +92 316 4001668.
- **Note (English)**, **Note (Urdu)**, **Note (Roman)**: one short line shown with your payment details, for example "Please write your shop name in the transfer remarks."

While the bank lines still say "PLACEHOLDER", the sheet warns **Placeholders are still in place — fill in your real details.** and shops do not see the bank block at all.

Then the **Reminder schedule (days before expiry)**:

| Field | Default | What it does |
|---|---|---|
| **Yellow bar from** | 7 | Days before the end date when a small yellow bar appears on the shop's screens. No popup yet. |
| **Orange bar + popup from** | 3 | The bar turns orange and a reminder popup shows once a day |
| **Red bar + popup from** | 1 | The bar turns red; the popup comes back after the snooze hours |
| **Grace days after expiry** | 7 | Days after the end date when the shop still works fully, with a red bar and the popup. After them the shop is locked. |
| **Snooze hours** | 4 | When the owner taps "Remind me later" on the red popup, it stays away this many hours |
| **Late fee after the grace days** | 500 | The amount a shop owes once more when its grace days are over and it has not paid. 0 switches it off. |
| **Fine for each late day** | 0 | An amount added to that late fee for every further day it stays unpaid, for 30 days at most. 0 switches it off. |

Tap **Save**. The change applies to every shop at once; no update to the app is needed.

Example with the defaults: a plan ends on 30 November. The yellow bar shows from 23 November, the orange bar and daily popup from 27 November, red on 29 and 30 November. The shop works through its 7 grace days until 7 December and is paused from 8 December, owing its fee and a late fee of Rs. 500.

> **Note:** Only the shop owner sees the popup, in English, Urdu and Roman Urdu together; staff see a short line asking them to tell the owner. It never opens in the middle of a sale, purchase, return or payment.

### The late fee and the pause notice

A shop that has not paid when its grace days end is paused (the "Locked" state). The pause is not a second lock: the shop can still view everything, back up and pay.

**The late fee** is one line of fee due, numbered `LATE-0001`, `LATE-0002` and so on, made once for each time a package ends unpaid. It shows on the shop's fees page, the fee invoice and the renewal invoice as **Late fee**, and in the shop's **Fee not yet paid** list on your side. Because it is fee still to pay, the next payment clears it first, together with any other unpaid fee (chapter 5).

**The fine for each late day** raises that same line; it is never a second charge. It grows by your amount for each day after the grace days, stops while a payment waits for you to check it, stops when the package is renewed, and stops after 30 days.

Example: late fee 500, fine 50. On the first day after the grace days the shop owes its fee and Rs. 550 more; after ten days Rs. 1,000 more; after 30 days the line stays at Rs. 2,000.

A late fee is never charged to:

- a shop on the trial package;
- a one-PC install;
- a shop whose payment is waiting for you to check it;
- a customer you froze or moved to Deleted;
- a package that ended before 21 December 2026, when the rule started (those shops were never told about it).

**The shop is told first.** From the first reminder the popup says the day the software pauses and the late fee starts, and "… more for every day" when there is a fine per day. After it is charged, it says so. The popup and the pause notice show your payment accounts with **Copy** buttons, Call and WhatsApp buttons with your support numbers, and a short line on why a cloud service must be paid on time.

A shop's own grace days (below) move the day its late fee starts with them.

> **Note:** When a shop pays only its ordinary fee after being late, the payment clears the late fee first, so fewer months are left to buy. Tell the owner the full amount before he pays: the renewal invoice (chapter 10) already shows it.

### Payment accounts: your wallets

Easypaisa, JazzCash, SadaPay and other wallets go in a separate list. In the **Software fees** card tap **Payment accounts**.

1. Tap **Add an account**.
2. Fill **Name (e.g. Easypaisa)**, **Account holder** (the name registered on the account), **Number / IBAN** and, if you like, **Note (optional)**, for example "Send the screenshot on WhatsApp after paying."
3. Repeat for each wallet. The bin button removes a row.
4. Tap **Save**.

Every shop sees these accounts on its **Software fees** screen under **Pay into one of these**, each with a **Copy** button; the website shows them too.

### This shop's grace days

A trusted customer can get more grace days than the rest. In his sheet, **This shop's grace days (empty = default)**: type a number, for example 15, and tap **Save**. Leave it empty to use the number in Billing settings.

Example: the default is 7. A dealer who has paid on time for two years gets 15: he is locked only 15 days after his end date.

## 5. Fee payments

A shop's plan can be renewed in three ways. Use whichever fits how the money reached you.

| How the money came | What you do | Where |
|---|---|---|
| The shop paid into your wallet or bank and reported it in the app | Check the screenshot, tap **Received** | Software fees card (this chapter) |
| You received cash or saw a transfer yourself | **Record a payment** | The shop's sheet (this chapter) |
| A one-PC shop with no internet | Record the money, then send a **renewal code** | Chapter 6 |

### What the shop does

The shop owner opens **More → Software fees** (or taps the reminder bar), copies one of your account numbers under **Pay into one of these** and sends the money from his own app. Then, under **I have paid**, he fills **Amount (Rs)**, **Months**, **Paid through**, **Transaction ID / reference**, **Paid on**, adds a screenshot and taps **Send**. His reminder bar turns calm blue ("verification pending"), the popup stops, and the payment shows as **Being checked**. You get a WhatsApp message.

### Checking and approving a payment

On the Super admin page, the **Software fees** card shows a line like "This month Rs. 100,000 · 1 to check", the **Payment accounts** and **Billing settings** buttons, and below them every payment waiting for you. Each one shows the shop's name, how it was paid, the transaction ID, the months, the date and the amount (you can see one at the top of the page in chapter 2).

1. Tap **Screenshot** to see the picture the shop sent. Close it when done.
2. Open your own Easypaisa, JazzCash or bank app and find the same transaction ID and amount.
3. If the money is there, tap **Received · +N month(s)**.

The row disappears at once. The shop's **Paid until** moves forward by the months he reported (from his current end date if still ahead, otherwise from today), the payment gets a receipt number (SUB-0001, SUB-0002 and so on, across all your shops), and the owner gets a WhatsApp message and a one-time "Thank you, renewed until …" in the app. He can print the receipt from **Your payments**.

Example: Ali Mobiles sends Rs. 4,500 on Easypaisa for 3 months of basic. You see Rs. 4,500 with the same ID in your Easypaisa, tap **Received · +3 month(s)**, and his plan runs 3 more months.

**A payment with a package order.** When the owner chose a package on his fees page (chapter 4), the payment shows a box: **Chose:** the package, any extra modules, the months or years and the discount, then **Order total**. If he paid less than that total (with any unpaid fee added), a red line says **Paid less than the order total**. Approving with **Received** gives him the package, the modules and the months, and sets his monthly fee to what he chose. If you want to give only the months and keep his package as it is, tap **Months only, package unchanged** instead.

**A shop that owes earlier fee.** A red line says **This shop still owes … of earlier fee. A payment clears that first; the rest buys months.** A payment that only covers the old fee does not extend the package.

### Rejecting a payment

If the money is not in your account, or the amount is wrong, tap **Reject**. A box asks **Why not? (the shop owner will read this)**; write a clear reason, for example "No Rs. 1,500 with ID 0123 in our Easypaisa. Please check and send again." The owner sees the payment as **Not accepted** with your reason and can report it again. His plan does not change. With an empty reason nothing is rejected.

> **Tip:** The **Received** button always uses the months the shop reported. If he paid Rs. 3,000 but wrote 3 months on basic (Rs. 4,500), reject it with the reason, or approve it and then correct **Paid until** in his sheet so it matches what he paid.

### Recording money you received yourself

When Bilal hands you Rs. 4,500 in cash, or you see his bank transfer without a report in the app:

1. Tap his shop in **Customer shops** and scroll to **Record a payment**.
2. **Amount (Rs)** starts as his monthly fee; change it to 4500. **Months**: 3.
3. **Paid through**: a word for the channel, such as cash, easypaisa, jazzcash or bank.
4. **Paid on**: the day the money was actually handed over or sent. **Transaction ID / reference**: if any.
5. Tap **Record a payment**.

A green line shows the receipt number, for example **Receipt SUB-0007**, with **A4** and **80 mm** buttons beside it to print the receipt (below). The payment is saved as received and his plan is extended by 3 months at once.

### Payment received with its package

For a customer who sends the money and says "activate me on pro with repairs for 3 months", use the card **Payment received: package, modules and months** in his sheet instead of **Record a payment**.

1. Tap the package: basic, pro or chain.
2. Under **Extra modules**, tap any module he wants on top of that package.
3. **Months**: any number from 1 to 60.
4. A grey line **It should be** shows the server's price for this shop, with his special price and any discount already in it. **Amount (Rs)** starts at that figure; change it to what he actually sent.
5. Fill **Paid through**, **Paid on** and **Transaction ID / reference**.
6. Tap **Payment received — activate**.

The payment is saved as received with a receipt, and the shop gets the package, the modules and the months at once. A green line says **Activated. Receipt** and the number, with the receipt's print buttons.

### Fee receipts

Every approved payment has a receipt in two sizes: **A4** for a printer or a PDF, and **80 mm** for a slip printer. On your side the buttons show after **Record a payment**, after **Payment received — activate**, and on every **Received** payment in Business → Payments. The shop prints the same receipt from **Your payments** on its fees page. The receipt only states what was paid; it works nothing out of its own.

> **Tip:** Write the **Paid through** word the same way every time. The business console groups money by it; capitals and spaces do not matter, but "easypaisa" and "EP" count as two channels.

> **Note:** The "This month" figure on the **Software fees** card counts payments by the day you approved them. The business console's **Received this month** counts them by **Paid on**, so a fee paid on 31 October and approved on 1 November is November on the card but October in the console. Use the console for your real monthly income.

All payments from every shop are listed in the business console under **Payments** (chapter 7), newest first, each with its receipt number and status.

![Business → Payments: every fee with the shop, channel, date, months, reference and receipt number](shot:business-payments-2)

### Package now, fee later (on credit)

A customer says: "extend my package, I will send the money on the 15th." Give the months now and keep the fee as unpaid. Only you see this; the shop never sees a credit option, only the fee as **Not paid**, **Part paid** or **Paid**.

1. Open the shop's sheet and scroll to **Give the package now, fee later**.
2. **Months**: for example 2. **Amount (Rs)** fills itself with monthly fee × months (Rs. 3,000); change it if you agreed another amount.
3. **To pay by (optional)**: the day he promised.
4. **Your note (only you see it)**: what was agreed, for example "said he pays after Eid". It never appears on the shop's screens or invoice.
5. Tap **Extend on credit**. The package is extended at once and an invoice number is made (`FEE-0001`, `FEE-0002` …).

Under it, **Fee not yet paid** lists every package given this way for the shop, oldest first: period, months, fee, what was paid, your note, and the chip. **Still to pay** shows the total. **Fee invoice** opens the same invoice the shop sees (to print or save as PDF); **Send on WhatsApp** opens a message to the owner with the total, paid and still to pay.

**When money comes.** Every payment you approve or record clears the unpaid fee first, oldest first; only the rest buys months. A pending payment from such a shop shows "This shop still owes …"; approving a payment that only covers the old fee does not extend the package again. In **Recording money you received yourself**, put **Months** 0 when the money is only for the old fee. Renewal codes never count against unpaid fee.

The shop list shows **Owes Rs. …** on such a shop, and the **Fee unpaid** filter lists them all. A late fee (chapter 4) appears in the same **Fee not yet paid** list, with **Late fee** in place of the months.

**Making an unpaid month show as pending.** The renewal invoice (chapter 10) lists an earlier period as pending only when it is in the books as fee unpaid, that is, when you gave it with **Extend on credit** here. A month given with the **+1 month** button, or by typing a new **Paid until** date, leaves no record of money owed, so no paper can name it. So when a customer asks for a month now and will pay later, always use this card, never the +1 button.

**Example:** Ali Mobiles, Rs. 1,500 a month, asks for 2 months on the 9th and promises the 15th → 2 months, Rs. 3,000, to pay by the 15th. On the 14th he sends Rs. 1,000: approve it; the invoice shows **Part paid**, Rs. 2,000 left, and his package does not move. On the 20th he sends Rs. 3,500: Rs. 2,000 clears the fee (**Paid**) and Rs. 1,500 buys one more month.

## 6. Renewal codes and license keys

A renewal code (also called a license key) is a long signed code that adds months to one shop's plan. The owner pastes it in **More → Software fees → Renewal code** and taps **Renew with code**. It works on the website, the Android app and the one-PC install, without internet, once, and only for the shop it was made for. You need keys mostly for one-PC (offline) shops, which cannot see your approvals on the server.

> **Important:** Making a key records no money. Record the payment first (chapter 5), then make the key.

> **Note:** Keys are signed with a secret that lives only on your server (RENEWAL_PRIVATE_KEY). Each Windows install checks keys with the matching public key. Both are set up as described in the Operations runbook; until then, making a key shows an error.

### Making a key from the shop's sheet

1. Tap the shop in **Customer shops** and scroll to **Renewal code**.
2. Type the **Months** and tap **Renewal code**.
3. A green box says **Code made — send it on WhatsApp**. Tap **Send code on WhatsApp**; the message has the code and the steps for the owner.

### Making a key from the business console

1. Open **Business: fees, shops, keys**, tap the **Keys** tab, then **Make a key**.
2. **For which shop**: search and tap the shop.
3. Tap **1 month**, **3 months**, **6 months** or **12 months**.
4. **Note (optional)**: for example "Paid Rs. 4,500 cash, 3 months".
5. Tap **Make a key**. The app says **Key made — send it** and shows the key's card.

Either way, every key is kept in the Keys list.

![Business → Keys: Make a key, the filters, and a key card with its send buttons](shot:business-keys-1)

### The key card

Each key card shows the shop, the status, the months, the full code, when it was made, how many times it was sent and through what, how many times its link was opened, and your note.

| Status | Meaning |
|---|---|
| **Not used** | Made, waiting for the shop |
| **Used** | The shop renewed with it, on the website / app or on the one-PC install |
| **Cancelled** | You cancelled it, or it was replaced by a renewed key; it no longer works |

The buttons on a key that is **Not used**:

| Button | What it does |
|---|---|
| **Send on WhatsApp** | Opens WhatsApp with the key and its magic link |
| **Send SMS** | Opens your phone's SMS app with the same message |
| **Copy key** | Copies the message, to paste into any app |
| **Copy link** | Copies only the magic link |
| **Renew (new key)** | Makes a new key with the same months and cancels this one |
| **New magic link** | Gives this key a fresh link valid for 7 days; the old link stops working |
| **Cancel key** | Asks **Why cancel this key?**, then stops the key working |

A key that is **Used** has only **Renew (new key)**, which makes a fresh key with the same months and leaves the used one as it is.

![Older keys: a cancelled one shows "Sent 2× (link) · Link opened 2× · Cancelled: renewed"](shot:business-keys-2)

### The magic link

Every message you send from a key card also carries a magic link. The shopkeeper opens it, without any login, and sees **Your renewal key**: his shop, the months, the key, a **Copy key** button and the steps "Open the app → More → Software fees → Renewal code → paste the key → Renew." The link works for 7 days, and each opening is counted on the key card, so you know whether he has looked at it.

### When things go wrong with a key

| Problem | What to do |
|---|---|
| The shopkeeper lost the message | Tap **Send on WhatsApp** again. It is the same key; the card shows Sent 2×. |
| The link has expired | Tap **Send on WhatsApp** again: a fresh 7-day link is made by itself |
| You think someone else has the link | **New magic link**: the old link stops working at once; then send the new one |
| The key went to the wrong number | **Cancel key** with the reason, then make a new one |
| You made the wrong number of months | **Cancel key**, then **Make a key** with the right months |
| A key was used on a one-PC install that is offline, and then you cancelled it | The months already added stay; a key used offline before the cancel cannot be taken back |

### Keys and the one-PC install

The first valid key pasted into a one-PC install links that install to its shop in your records. After that, only keys for that same shop work on it. When the shop PC has internet it checks in with your server, so its last use and its app version show in the business console. That check-in needs one setting on the shop PC (SAAS_URL), set when the install is done, as described in the Operations runbook.

## 7. The business console

Open the business console with the **Business** tab of the control room, or from the Super admin page with the dark button **Business: fees, shops, keys**. The page, **Business**, has four tabs: **Overview**, **Shops**, **Payments** and **Keys**. Every figure is worked out from the payments you approved and the plans you set; nothing is typed by hand.

### Overview: the totals

![Business → Overview: monthly income, money received, pending, coming and overdue fees, use and keys](shot:business-overview-1)

| Tile | What it shows |
|---|---|
| **Monthly income (MRR)** | The monthly fees of all shops on a paid package (basic, pro, chain) whose plan has not ended. Trial, ended and locked shops are not counted. Example: 3 shops at Rs. 1,500 and a 4th locked: Rs. 4,500. |
| **Average per paying shop** | MRR divided by the number of shops on a paid package (shown beside it). Ended and locked shops are in that number, so they pull the average down. |
| **Received this month** | Fees you approved, counted by the day they were paid, from the 1st of this month; **Last month** below it |
| **Received in total** | All approved fees since you started; **Shops** = how many different shops have ever paid |
| **Pending (to check)** | Reported payments you have not approved or rejected yet; tap it to open Payments |
| **Coming in 7 days** | Monthly fees of shops whose plan ends in the next 7 days: the shops to remind now |
| **Coming in 30 days** | The same for the next 30 days, including the 7-day ones |
| **Overdue** | Monthly fees of shops whose end date has passed (grace or locked): money you should already have |
| **Using it now** | Online shops used in the last 10 minutes and one-PC installs that checked in within the hour; **Used today** and **Used this week** below |
| **License keys** | Keys made but not used yet; **Used** and **Cancelled** below; tap it to open Keys |

Further down: **Received by month** (a bar for each of the last 12 months), **By channel** (approved fees per **Paid through** word, for example "Easypaisa 12 · Rs. 30,000"), **By package** (shops and monthly income per package) and **Who is using it** (online and offline shops, and the number of shops in each plan status).

![Overview, lower part: received by month, by channel, by package and who is using it](shot:business-overview-3)

### Visitors to the public pages

The card **Visitors to the public pages** on the Overview tells you which channel brings people to your website and which brings shops. Tap **7 days**, **30 days** or **90 days**. Three tiles show the **Visits**, the shop **Requests** sent from the website, and the **Shops** opened by their owners. Below them, one bar for each source under **Came from** (facebook, tiktok, whatsapp …) with its visits, requests and shops, and **By page**: how often each public page was opened (the landing page, the pages for each kind of shop and the two guides).

To have a post counted under its channel, end the link you post with ?utm_source= and the name, for example your website address followed by /?utm_source=facebook. Without it, a visit is counted by the kind of site it came from, or as "direct".

Example: in 30 days facebook brought 420 visits and 9 requests, tiktok 900 visits and 2 requests. Facebook brings fewer people but more shops.

> **Note:** Only a count per day, page and source is kept. No visitor's address, phone, device or cookie is stored, and one person on two days is two visits. Your own logins, the Android app and one-PC installs are never counted. The figures are a guide.

The plan statuses used everywhere in the console:

| Status | Meaning |
|---|---|
| **Running** | More than 7 days left |
| **Ending soon** | 7 days or less left |
| **Expired (grace)** | Ended, but still working in its grace days |
| **Locked** | Grace days over: view, pay and back up only |
| **No end date** | Unlimited |
| **Trial** | On the trial package |

> **Tip:** A big **No end date** number usually means shops were opened without a **Paid until** date. Go through them in the Super admin list and set the dates you agreed.

### Shops: one line per customer

![Business → Shops: filters for online / offline and plan status, with locked shops first](shot:business-shops-1)

The **Shops** tab lists every customer, locked and ending shops first. Each line shows the monthly fee, the package, the status and days left or over, **Online (website / app)** or **Offline (one-PC install)** (a green dot means in use right now), **Paid in total**, the **Last payment** and its channel, any **Pending** money and **Last used**.

Search finds a shop by name. The first row of buttons filters by where the shop runs; the second (**All**, **Ending soon**, **Expired (grace)**, **Locked**, **Running**) by plan status.

![Shops in their grace days: "Expired (grace) · 2 days over · Paid in total Rs. 0 · Last used never"](shot:business-shops-2)

> **Tip:** "Last used never" next to a new shop means the owner got his login but has not opened the app yet. Call him and help him log in; a shop that never starts will never pay.

### One shop's details

Tap a shop in the **Shops** tab. Its sheet opens.

![One shop in the business console: fee, plan status, paid in total, last used, where it runs, reminder button, payments and keys](shot:admin-shop)

| Part | What it shows or does |
|---|---|
| **Fee** | The monthly fee, with the package below it |
| **Plan status** | Days left, or days over, with the status chip; ∞ means no end date |
| **Paid in total** | All approved fees from this shop; the × figure is how many payments |
| **Last used** | When someone in this shop last used the app (for a one-PC install, when it last checked in) |
| **Version** | Only for a one-PC install: the app version that PC reported, so you know if it needs an update |
| **Where it runs** | Tap **Online (website / app)** or **Offline (one-PC install)**. Set it yourself after installing the Windows version at a shop. |
| **Remind on WhatsApp** | Opens WhatsApp with a ready reminder: the shop's plan, when it ends or that it has ended, the fee, and "More → Software fees to pay" |
| **Open in shops list** | Jumps to this shop's sheet on the Super admin page, to change its plan, take a payment or set a password |
| **Login card** | The shop's login card to print or send (chapter 10) |
| **Renewal invoice** | The bill for the shop's next fee, to print or send (chapter 10); only for a shop whose plan has an end date |
| **Payments** | Every fee this shop reported or you recorded, with channel, date, months, receipt and status |
| **License keys** | This shop's keys, with **Make a key** |

### Payments: every fee in one list

![Business → Payments: channel and status filters, the received total and Download CSV](shot:business-payments-1)

The **Payments** tab lists every fee from every shop, newest first: shop, channel, date paid, months ("1m"), reference, receipt number, amount and status (**Pending**, **Received** or **Rejected**).

- **Search** by shop name, transaction ID or receipt number, for example SUB-0007.
- Filter by channel (**All channels**, then one button per channel) and by status.
- **Received (shown)** adds up only the received payments in the filtered list.
- **Download CSV** saves the filtered list as a spreadsheet file (software-fees.csv) for your accountant.
- A **Received** payment has its receipt number with **A4** and **80 mm** buttons, to print or resend the receipt at any time.

The **Keys** tab is described in chapter 6.

## 8. Helping a shop

### A shop person forgot the password

On the login screen anyone can tap **Forgot password?** and type their mobile number. A **shop owner's** request comes to you, on WhatsApp and under **Password requests** on the Super admin page. A **staff member's** request goes to his own shop owner (who resets it in More → Staff); it also shows in your list with his role, in case the owner asks for help.

Each password request shows the person's full name and shop, his number and the date, with **Set password** and a tick on the line under it (you can see one in chapter 3).

1. In **Password requests**, tap **Set password** on the person's row.
2. The shop's sheet opens with a line **New password for** and the person's name, number and role.
3. Type the new password (at least 6 characters, for example ms5521) and tap **Save**.
4. A green box says **Password changed. Send it to the owner:** with the number and password. Tap **Send on WhatsApp**.

The old password stops working at once and the request closes by itself. **Set the owner's instead** switches from the staff member to the owner. When an owner calls you without using the app, open his shop from **Customer shops** and start at step 3.

> **Important:** Before you change a password, make sure the request is really from that person. Call back on the shop's registered number. Never send a new password to a number other than the one the person logs in with.

The tick on a request row marks it done without changing anything, for example when the person remembered the password.

### A new quick PIN, and the shop's password / PIN history

In the shop's sheet, under the owner's password, **New quick PIN** sets a 4–6 digit PIN for the owner (or for the staff member picked with **Set password**). Type it, tap **Save**, and tell the person the PIN shown in the green box.

**Password / PIN history** under it lists every password or PIN change in that shop: whose, by whom, when and from which device. Your own resets show to the shop as "by software support", without your name.

> **Important:** You cannot see anyone's password or PIN, and neither can the shop. They are stored only as a one-way lock. If a shopkeeper asks "what was my password?", the answer is always a new one.

### A shop owner forgot the security PIN

The security PIN is the owner's own lock on profit, cost, khata, reports, downloads and Settings. When he forgets it, he taps "Forgot the PIN?" in the PIN box, and his request appears on the Super admin page under **Security PIN resets**, with his name, shop, number and the time.

1. Do not approve from the screen alone. Call or WhatsApp the owner on the number you have on record and make sure it is really him asking.
2. Tap **Approve** on his row. A box shows an 8-digit code in large figures, shown only now, with **Works once, for 30 minutes.**
3. Tell him the code yourself, by call or WhatsApp, and tap **I have passed it on**.
4. He types the code and a new PIN of his own in the app. The code then stops working.

If you cannot confirm who is asking, tap **Reject**. You never see or set anyone's PIN; you only allow the owner to set a new one. Every request, approval and rejection is written in that shop's activity log.

Example: the owner of Phone City asks for a reset. You call him on his registered number, he confirms, you tap **Approve** and read him the code 48210377.

### Correcting a login number

When a shop was opened with a wrong mobile number, open its sheet and scroll to **Change the login number**. **Login number now** shows the present one.

1. Type the right number in **New login number**.
2. Tap **Save**.
3. A green box says **Login number changed. The password is the same.** Tap **Send on WhatsApp** to tell him.

Only the number changes: the password, the PIN, the shop and all its data stay as they are. A number that another login already uses is refused. To change a staff member's number, open his password request first (**Set password**), so the sheet is on him; then change the number. Every change is written in the audit log. This is never a way to see or set a password.

Example: the shop was opened with 0300 1234576 instead of 0300 1234567. Type 03001234567 and save; the owner logs in with it and his old password.

### Looking inside a shop

When an owner says "a sale is missing" or "my khata looks wrong", you can see his shop with your own eyes.

1. Tap his shop in **Customer shops**.
2. Tap **Open this shop**.

The app now shows his shop as if you were inside it: his home screen, stock, khata and sales. Your visit is written in that shop's activity log, so the owner can always see that you came in. To go back, tap **More → Super admin**.

> **Important:** Look, do not change. Anything you enter while inside a shop is real and is saved in that shop's books under your name. If something needs correcting, guide the owner to do it, or make the correction only with his permission.

### A shop that is locked

A shop is locked (paused) when its grace days are over and no payment has been approved. It sees a full-screen notice with your payment accounts and their **Copy** buttons, Call and WhatsApp buttons, and why the fee must be paid on time; a late fee is added as described in chapter 4. It can still log in and see everything, pay you from **More → Software fees**, and download all its lists with **Backup my data**. It cannot sell, buy or change anything until it is renewed. Nothing is ever deleted; the day it is renewed, everything works again exactly as before.

To unlock a shop, do one of these on its sheet in **Customer shops**:

| Situation | What to do |
|---|---|
| He paid and reported it | Approve it in the **Software fees** card |
| He paid you in cash or you saw the transfer | **Record a payment** |
| He promises to pay in a few days and you trust him | Raise **This shop's grace days**, for example to 15, and **Save** |
| A one-PC shop with no internet | Record the payment, then send a **Renewal code** |
| Your own or a friend's shop | **Unlimited** |

The shop unlocks as soon as you save; the owner only needs to refresh the app.

> **Note:** Changing the date on the shop's phone or computer does not help a shop avoid the reminders or the lock. The app keeps track of the latest real time it has seen and warns if the clock was set back.

If a shop simply stops paying, you need do nothing: it moves through the reminders, grace days and lock by itself. If the owner comes back months later, record his payment and he carries on with all his old stock and khata.

### Freezing a customer

Some shopkeepers get an account and then do not use it, or do not answer. To stop such an account until the shopkeeper gets in touch, freeze it. This is lighter than deleting: the customer stays in your lists, your figures and the night jobs.

1. Open the shop's sheet. The freeze card is at the top.
2. Tap **Freeze this account**. A box explains that nobody of this shop can sign in until you open it again.
3. **Reason (only you see it)**: for example "Not answering since 2 weeks". It is optional.
4. Tap **Freeze**.

At once the owner and every staff member are logged out and cannot log in; they see: "This account is paused. Please contact the software provider." Nothing of the shop is deleted, hidden or changed, and you can still use **Open this shop** to look inside. The row gets the blue **Frozen** chip, and the **Frozen** filter lists all of them.

To open it again, open the sheet: the card says **This account is frozen**, with **Frozen on** and your reason. If the plan has an end date, leave **Give back the days it stood frozen (move the plan's end date)** ticked to add those days to his plan. Tap **Open the account again**; he can log in at once.

> **Note:** Your own shop can never be frozen, and a customer in Deleted must be brought back first. Freezing sends the shopkeeper no message, and his fee reminders are not paused; tell him yourself. A frozen customer is never charged a late fee.

### Deleting a customer

When a customer closes his shop or leaves for good, you can delete him. Nothing is erased; he only goes to **Deleted**.

1. Open his shop in **Customer shops** and scroll to the end of the sheet, **Delete this customer**.
2. Tap **Delete shop**.
3. Type the shop's name exactly as shown (capital or small letters do not matter), and if you like a **Reason** that only you see.
4. Tap **Delete**.

From that moment the shop and all its branches are closed: the owner and his staff cannot log in (they see "This shop has been closed. Please contact support."), and the shop leaves your list, your business figures and the night messages. His bills, khata, phones and history all stay as they were.

To find him again tap the **Deleted** filter above the shop list. Open his shop and tap **Bring it back**: he can log in at once and carries on exactly as before.

> **Note:** Your own shop can never be deleted. A one-PC shop keeps working on its computer; deleting only hides it from your cloud lists. The owner's mobile number stays with the deleted shop, so if he comes back, bring the old shop back instead of opening a new one.

### A customer's data: full backup, clear, delete for ever

Near the end of every shop's sheet, **This customer's data** shows how many rows it holds ("Entries: … rows · everything: … rows") and offers three things that only you can do.

| Button | What it does |
|---|---|
| **Download the full backup** | Saves every row of this customer in one zip file (JSON, and CSV for Excel). Nothing changes. Passwords, PINs and the FBR token are never in it. |
| **Clear the entries…** | Removes every bill, all stock, the people, the khata and the money entries for good. The shop, its logins, settings, lists of brands and models, cash accounts and fee record stay, so it starts empty with the same login. |
| **Delete for ever…** | Removes the customer completely: every entry, the shop itself and its logins. Only for a customer already in **Deleted**; for any other the card says **To delete a customer for ever, move it to Deleted first.** |

Clear and delete for ever ask more of you before anything happens:

1. A red box says what will go and how many rows; **What goes, table by table** opens the full list. For delete for ever it also says how many approved fee payments go with it and leave your income figures.
2. **Type the shop's name**, exactly as shown (capitals do not matter).
3. **Why? (must be written)**: a reason of at least three letters. The red button stays grey until the name, the reason and the tick are all there.
4. Tick **I understand this cannot be undone from the app**.
5. Tap **Clear the entries** or **Delete for ever**.

Before anything is removed, the server keeps its own full copy of the customer. The answer says **Done: N rows removed. The full copy taken first is kept on the server.**, with **Download that copy**. Every clear and delete for ever stays listed under the **Deleted** filter as **Cleared and deleted for ever**, each line with its date, reason and the copy to download.

Example: a shop tried the software with test bills and now wants a clean start. Tap **Clear the entries…**, type its name, reason "test entries", tick and confirm. Its owner logs in as before to an empty shop.

> **Important:** There is no button that loads a copy back into the software. Putting data back is a developer's job on the server. Your own shop's data can never be cleared or deleted here. Photos and other uploaded files of the shop are moved aside on the server, never deleted.

## 9. Links to send to a shop

The card **Links to send to a shop** on the Super admin page holds every way a shop can get the software. Each row shows its address and three buttons: **Download** (or **Open** for the web), **WhatsApp**, which opens WhatsApp with a ready line and the link, and **Copy**, which says **Link copied**.

| Row | Address | What it is |
|---|---|---|
| **Web** | Your website address | Opens in any browser, on a computer or a phone. Needs internet. |
| **Android app** | Your website address followed by /app.apk | Installs on an Android phone. Needs internet. Always the latest app. |
| **Windows computer, without internet** | Your website address followed by /MobileShop-Setup.exe | The one-PC install: keeps its data on that one PC and is extended with a renewal key (chapter 6) |
| **Android app, without internet (trial)** | Your website address followed by /offline.apk | Works on one Android phone with no internet; the data stays on that phone |

At the foot, **All three on WhatsApp** sends the web, Android and Windows links in one message, and **Share all three** opens your phone's share menu (where there is none, it copies the message). The Android and Windows links always give the newest version, so the same links work for every shop, today and after every update.

If a release could not build the Android or Windows file, its row says **This file was not made by the last release. The link will work after the next release.** The site itself is never held back by it.

**The offline Android app is a trial.** It is a second app, separate from the ordinary Android app, and it is never part of the "all three" message: it goes to a shop only when you tap its own buttons. Test it on a phone of your own before you give it to any shop.

The login message you send when you open a new shop (chapter 3) already includes the web address and the Android link.

> **Tip:** Android may say the app is "from an unknown source" the first time. Tell the owner to tap **Settings**, allow installs from WhatsApp or the browser, and go back. This happens only once.

> **Note:** The web and the ordinary Android app show the same data. The Windows program and the offline Android app keep their own data on that one device.

## 10. Papers you send a shop, and your profile

Two papers can be made for any shop from its sheet (on the Super admin page, and in Business → Shops): the **Renewal invoice** and the **Login card**. Both work the same way:

- The language starts as the shop's own; tap **English**, **اردو** or **Roman Urdu** to change it.
- **A4** opens the page for a printer or a PDF; **80 mm** opens the slip for a thermal printer.
- **Share PDF** makes the PDF and opens your phone's share menu: pick the owner's WhatsApp chat to send the file itself.
- **WhatsApp** opens a chat with the owner with the paper's words ready; you press send. WhatsApp cannot carry a file from a link, which is why the PDF goes through **Share PDF**.

Nothing is stored and nothing is sent until you tap. Your company's name, logo and contact lines on both papers come from **My profile** (below).

### The renewal invoice

The **Renewal invoice** shows what the shop pays to keep its package: the shop, its address, the owner and his number, the package, the days left and the amount, with your name and contact lines, your payment accounts and the address of the shop's fees page. It appears only for a shop whose plan has an end date.

Choose which part to bill:

| Button | What the invoice holds |
|---|---|
| **Pending + current** | The fee of earlier periods still unpaid, each period on its own line with its FEE number and dates, the late fee, and the coming period with its dates |
| **Pending only** | Only the earlier fee still unpaid and the late fee. Refused when there is none. |
| **Current only** | Only the coming period; an earlier unpaid fee is named in a warning, not added |

For the coming period choose **1 month**, **3 months**, **6 months** or **1 year**. The amount is the same one the shop sees on its fees page, so its agreed fee, special price, a running sale and the yearly discount are already in it. A shop on the trial package has chosen no package yet, so it gets each package's monthly price and no total.

Above the lines, and in the WhatsApp words, the invoice warns of what the shop must not miss: an earlier fee is unpaid, the software is paused, the late fee grows by the day, and the last day to pay without the late fee.

> **Important:** An earlier month shows as pending only when you gave it with **Extend on credit** (chapter 5). A month given with **+1 month** left no record of money owed, and the invoice never invents a period or an amount.

Example: Bilal Mobiles on pro has 7 days left and has not paid last month, which you gave with **Extend on credit**. Open his shop, tap **Pending + current** and **1 month**, then **Share PDF** and send it to Bilal. He sees last month's fee and the coming month, each with its dates, and one total.

### The login card

The **Login card** is a visiting-card kind of page for a shopkeeper who changed his phone or laptop: on the front his shop, his name, the number he logs in with, the web address and the Android app's link; on the back your services and contact lines. Send it at any time.

The card never shows a password: nobody can see one. If he forgot it, set a new one in the shop's sheet (chapter 8) and send that.

Example: Bilal bought a new phone and asks how to log in. Open his shop, tap **Share PDF** on the login card and send it to him. He opens the address, types his number and his own password.

### My profile

The **My profile** tab of the control room holds your own details, printed on the renewal invoice and the login card. Tap **Save** at the foot when done.

| Part | What you fill |
|---|---|
| **Company** | The logo, **Company name**, **Tagline**, **Email**, **Phone**, **WhatsApp (if another number)**, **Address** and **Websites, one on each line** |
| **You** | **Your name**, **Your title**, **Your number** and **Your email**: the person a shopkeeper talks to, printed with the contact lines when filled |
| **Services** | What your company offers, one on each line, up to eight, **In English**, **In Urdu** and **In Roman Urdu** |

**The logo**: tap **Upload logo** and pick a PNG, JPG or WEBP picture under 600 KB (not SVG); a large picture is made smaller by itself. Without a logo a drawn mark is printed.

A line you leave empty keeps the built-in one, so a paper never comes out without a name, an email, a number and the websites. Services typed for one language replace the built-in list for that language only.

Example: you type your company's name, its email and three websites. The next invoice you send Bilal Mobiles shows exactly these.

> **Note:** The profile is printed only on the papers you send shops. Your own login name, number and password are changed where they always were.

## 11. Backup of the whole software

The card **Backup of the whole software** on the Super admin page shows the backups of every shop's data together.

- Every night the server makes a database backup of all shops, with the photos and files beside it, and sends a locked copy off the server.
- The card shows **Last database backup:** with the date and how many hours ago.
- If there was no backup in the last day, a red line says so. The nightly job did not run: take one now and have the server checked.
- The newest **Database (all shops)** and **Photos and files** are listed with their date and size and a **Download** button each. **Older backups** opens one line for each earlier night.
- **Back up now and download** takes a fresh database backup and saves it to your device. It is the database only; photos are in the nightly file.

Old files remove themselves: the database is kept 14 nights, photos the last 3 nights, and the locked copy off the server 30 days.

> **Important:** These files hold every shop's data. Keep them somewhere safe and private. Every download is written in the audit log. Putting a backup back is done on the server by a developer, never from this page.

Example: before your server's rent ends, tap **Back up now and download** and keep the file on your computer and in one more safe place.

## 12. Your routine

| When | What to do | Where |
|---|---|---|
| Every day | Check each payment waiting ("N to check") against your wallet or bank app; approve or reject | Super admin → **Software fees** card |
| Every day | Answer **Shop requests from the website**, **Security PIN resets** and **Password requests** | Super admin page, top |
| Every day | Call each shop **Opened by its owner** to help him start | Super admin list |
| Every day | **Record a payment** for any cash or transfer you received by hand | The shop's sheet |
| Every day | Check the **Backup of the whole software** card shows a backup from last night | Super admin page |
| Every week | Send **Remind on WhatsApp** or the **Renewal invoice** to every shop **Ending soon**; call **Expired (grace)** and **Locked** shops | Business → Shops |
| Every week | Call shops with **Last used never**, shops whose keys are still **Not used**, and **Frozen** customers | Business → Shops and Keys; the **Frozen** filter |
| Every month | Compare **Received this month** with your statements; **Download CSV** of received payments for your accountant | Business → Overview and Payments |
| Every month | Look at **Visitors to the public pages** to see which channel brings shops | Business → Overview |
| Every month | Set **Paid until** for shops on **No end date** that should be paying; plan updates for one-PC installs with an old **Version**; download a backup to keep off the server | Super admin list; Business → Shops; the backup card |
| When it changes | New bank account, wallet, support number, reminder timing or late fee | **Billing settings**, **Payment accounts** |
| When it changes | List prices, a sale, the trial days | **Website prices** |
| When it changes | Your company's name, logo, numbers or services | **My profile** |

> **Tip:** Approve payments quickly. A payment waiting for you does not move the shop's **Paid until**, so a shop near the end of its grace days can still be locked while you have not checked it.

## 13. Common questions

### A shop paid but is still locked. Why?

His payment is waiting for you. Look in the **Software fees** card for his payment and tap **Received**. If he paid in cash or you cannot find a report, use **Record a payment** in his sheet. If he is on a one-PC install, record the payment and send him a **Renewal code**.

### I approved a payment by mistake.

The receipt and the history stay, because the money records are never deleted. Open the shop's sheet and set **Paid until** back to the right date, then **Save plan**. Write what happened in **Note (only you see it)**.

### A shop wants to move from basic to pro.

Open its sheet, tap **pro**, change **Monthly fee (Rs)**, and tap **Save plan**. If **Follow the plan** is ticked under **Modules for this shop**, the new parts switch on by themselves. If the shop pays for pro on its own fees page, approving that payment does all of this for you (chapter 5).

### A shop asked for a month now and will pay next week. How do I make sure it shows on the invoice?

Use **Give the package now, fee later** with **Extend on credit** (chapter 5), not the **+1 month** button. Only then is the month in the books as fee unpaid, so the renewal invoice can show it as pending.

### A shopkeeper says he cannot log in and sees "This account is paused".

You froze his account. Talk to him, then open his sheet and tap **Open the account again** (chapter 8).

### A shopkeeper changed his phone and lost his login details.

Send him the **Login card** from his shop's sheet (chapter 10). If he also forgot his password, set a new one first (chapter 8).

### Can I turn the late fee off for everyone?

Yes. In **Billing settings** set **Late fee after the grace days** and **Fine for each late day** to 0 and tap **Save**. A late fee already charged stays as fee unpaid.

### What does "trial · Unlimited" in the list mean?

The shop is on trial and has no end date, so it will never be reminded or locked. Set **Paid until** if the trial should end.

### I made a key with the wrong months.

If it is still **Not used**, tap **Cancel key** with a reason and make a new one. If it has already been **Used**, correct **Paid until** on the shop's sheet instead.

### A one-PC shop shows "Last used never" although it works every day.

The one-PC install reports to you only when that PC has internet and its check-in setting is in place. Check the internet at the shop, and ask whoever installed it to check the setting described in the Operations runbook. The shop's work is not affected either way.

### Can I give someone else at OOP Solutions super-admin access?

Yes, but only through the server: their mobile number is added to the super-admin list, as described in the Operations runbook. Give this only to people you trust with every shop's data and your income figures.
