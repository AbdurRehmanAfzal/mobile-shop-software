# The Android app on a real phone — a 20-minute test

Written 2026-11-30 (ADR-153). The Android app is the same software as the website, packed inside
an APK. Everything below was built and checked on a computer's browser; **none of it has been run
on a real Android phone by the developer.** This list is that test. Do it once on one phone after
each release that says "check the app", and send back the numbers of the steps that failed with a
screenshot.

Use a test shop or a shop whose data may get a few extra entries.

## Before you start
1. On the phone open `https://mobileshop.oopsolutions.com/app.apk` in Chrome, download and install
   it (allow "install unknown apps" for Chrome when asked). Installing over an older app keeps the
   login.
2. Open the app. A fresh install (or after logging out) opens on the **login screen**, never on
   the page that advertises the software. Log in. More → the bottom line shows `Version` and 12
   letters and digits. Note it.

## Counter work
3. **Sell**: sell one phone to a customer, part paid. The bill's result screen appears and a small
   "Sale saved" message shows at the bottom for a few seconds.
4. **Receipt, 80 mm**: on that screen press the thermal print. Chrome opens with the receipt and
   its print window. Print it, or choose "Save as PDF". Go back to the app: you are still logged in.
5. **Receipt, A4, share**: Share → the phone's share sheet opens with a PDF → send it to yourself
   on WhatsApp. Open it there: it is readable, in the design chosen in Settings.
6. **Scan the bill's QR** on the printed receipt with another phone's camera: the bill opens online.
7. **Add stock**: add one phone with the camera scan for its IMEI (the camera opens inside the
   app, asks permission the first time). "Stock added" shows.
8. **Sticker**: open that phone → sticker → pick a design → Print. Chrome opens the sticker page.
9. **Take money**: a person → "Money received" → save. "Payment saved" shows.

- [ ] **Menu** (top bar): every page is there, a tap opens it and closes the menu; the language changes from the same menu.

## Reports and files
10. **A PDF report**: Sales → Download → PDF for this month. "Please wait" shows with the step and
    "page 2 of 5", then "Saved on the phone: Documents → MobileShop". Open the phone's Files app → Documents → MobileShop:
    the PDF is there and opens.
11. **Excel and CSV**: the same sheet → Excel, then CSV. Both land in Documents → MobileShop.
12. **Share a report**: the same sheet → Share → PDF → the share sheet opens with the file.
13. **Cash & bank**: open an account's book → the download button → PDF, then CSV, then Print.
    (Before this release the book's CSV and Print did nothing in the app.)
14. **A person's khata**: a person → "Full ledger report" → PDF: a PDF is saved and opens.

## Links that leave the app
15. **WhatsApp**: a person → "WhatsApp khata" → send → WhatsApp opens with the message ready. Come
    back: the app is where you left it.
16. **PTA check**: a phone → PTA check → the PTA site opens in the browser.

## Exchange
17. Start an exchange, choose a phone whose ID check is pending, press "Check now". The check page
    opens. Press the phone's Back button: the exchange is back at the same step, with the customer,
    the old phone and the price still filled in.

## Fingerprint
18. More → the "Fingerprint login" card → set it up on this phone. Log out. Log in with the fingerprint.

## Offline
19. Turn on aeroplane mode. Close the app fully and open it again: it opens, the stock and people
    are there. Make a sale: it is saved with "Saved on this phone. It will be sent when the internet
    is back."
20. Turn the internet back on: within a minute the sale is sent (its bill number appears in Sales).

## The security PIN
21. If a PIN is set: "Locked" shows under the shop's name; tap it, type the PIN: it opens and
    counts down; put the app in the background and bring it back: still open until the time is up.

## The update notice
22. This one needs two releases. With this release installed, wait for the next release, then open
    the app (with internet): a dark card on top says "A new version of the app is ready". "Update"
    opens Chrome and downloads the new APK; install it; the card is gone and More shows a new
    version. "Later" hides the card until the app is opened again.

## What to send back
- The version from step 2, the phone's model and Android version.
- The numbers of the steps that failed, each with a screenshot and one line of what happened.

## Known limits (not failures)
- Printing happens in Chrome, not inside the app: the app cannot talk to a printer (ADR-119).
- The app does not update itself. An app installed before 2026-11-30 has no update notice at all:
  those phones must install the new APK once by hand (step 1).
- There is no iPhone app; an iPhone uses the website in Safari.
