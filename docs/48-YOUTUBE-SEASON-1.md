# 48 · YouTube Season 1 — the scripts

<!-- written by frontend/scripts/episode-script.mjs from frontend/scripts/episodes.mjs; change the episodes there and run it again -->

Owner 2026-12-24: **Roman Urdu on screen, voice only** (no face). The series plan is
`docs/47-YOUTUBE-SERIES-PLAN.md`; the older scripts in `docs/46` are replaced by these episode by episode.

## How an episode is made now

1. **The screen records itself.** From `frontend/`, with the backend and the frontend running on the PC
   (never the live server): `node scripts/episode-videos.mjs` (or `ONLY=1,2`). It makes a demo shop, plays
   every step at 1920×1080 in Roman Urdu with a caption, a pointer and a card per chapter, and writes
   `docs/videos/episodes/ep<nn>/`: the video (no sound), `ep<nn>-cues.md` (the lines below with the real
   times) and `ep<nn>-chapters.txt` (paste into the description).
2. **The voice.** Open the video in CapCut, play it, read each line of the cue sheet when its time comes
   (record the voice in CapCut, or on the phone and drop it in). Slowly; a mistake = say the sentence again
   and cut. The screen waits for each line — if a line runs long, split the clip and stretch it.
3. **Finish.** Thumbnail (47 §8), upload with the title, description, chapters and tags below, pinned comment.
4. **When the app changes**, run the recorder again for that episode — the lines stay, the screen is new.
   A step the recorder could not show is listed at the end of the cue sheet: check it before using the video.

**Every description starts with:**
```
Mobile Shop software — mobile, laptop aur accessories dukaan ke liye. Urdu / Roman Urdu / English.
Free trial: https://mobileshop.oopsolutions.com/welcome?utm_source=youtube
WhatsApp: 0316 4001668
```

Never tap WhatsApp on a demo number; never show a real shop, CNIC or number. The lines say only what the
screen does (no FBR, no offline Android app, no "guarantee").

---

## Episode 1 — Pehla din

- **Title:** Mobile Shop Software in Urdu — Pehla Din: Dukaan Banayein, Stock Dalein, Pehli Sale (Free Trial)
- **Length:** about 4:02 as recorded with these lines (plan: 5–6 min; the voice may run a little longer)
- **Shop:** a new, empty shop — signed up on camera
- **Thumbnail:** "Pehla din software par" · the home screen with today's figures
- **Tags:** mobile shop software, mobile shop software in urdu, mobile shop software pakistan, shop software free trial, IMEI stock software, mobile shop billing software, dukaan software, POS pakistan

**Chapters** (the cue sheet has the real times)
```
0:00 Yeh video kis ke liye hai
0:25 Dukaan banana (free trial)
0:49 Zaban: Urdu, Roman Urdu, English
1:01 Home screen ka taaruf
1:49 Pehla phone stock mein
2:30 Stock ki list
2:52 Pehli sale aur bill
3:44 Aaj ka hisaab
3:53 Aage kya
```

| Time | On screen (caption) | Bolna |
|---|---|---|
| 0:04 | Register aur Excel chhorein — hisaab software par | Assalam-o-Alaikum. Agar aap ki mobile ki dukaan hai aur hisaab abhi register ya Excel mein hai, to yeh video aap ke liye hai. Agle paanch minute mein hum nayi dukaan software par banayenge, ek phone stock mein dalenge, use bechenge aur bill nikalenge. |
| 0:25 | Dukaan ka naam aur apna naam | Website kholein, link description mein hai. Apni dukaan kholne ka button dabayein. Pehle dukaan ka naam, phir apna naam. |
| 0:33 | Shehar, mobile number aur password | Shehar, apna mobile number aur ek password. Yehi number aur password har dafa login mein lagenge. |
| 0:40 | Dukaan tayyar — free trial shuru | Button dabayein, dukaan tayyar. Free trial shuru ho gaya, abhi koi paisa ada nahi karna. |
| 0:49 | Zubaan: Urdu, Roman Urdu ya English | Upar yeh zubaan ka button hai. Urdu, Roman Urdu ya English, jo aap ko aasan lage. Main is series mein Roman Urdu dikhaunga. |
| 1:01 | Aaj ki bikri, munafa, cash — ek nazar mein | Yeh home screen hai. Ek nazar mein: aaj ki bikri, munafa, haath mein kitna cash, kis se lene hain aur kis ko dene hain. Abhi dukaan nayi hai, is liye sab zero hai. |
| 1:15 | Har figure ke saath "?" — matlab aur misaal | Har figure ke saath ek sawaliya nishan hai. Use dabayein to us ka matlab aur ek misaal aati hai. Koi figure minus mein ho to wahan "Yeh kaise bana" bhi aata hai. |
| 1:29 | Do bare kaam: Bechein aur Stock daalein | Baen taraf do bare button hain: Bechein, yani sale, aur Stock daalein, yani maal khareedna. Neeche udhaar, stock, marammat, bill aur kharcha. Har jagah card ya table, aur rang kaam ke hisaab se: sabz paisa aana, laal paisa jana. |
| 1:49 | Purana stock: jo phone pehle se dukaan mein hain | Pehle din, jo phone pehle se dukaan mein pare hain, unhein Purana stock mein daalein. Na dealer, na bill, sirf phone aur us ki qeemat. |
| 1:59 | IMEI likhein ya scan karein | IMEI likhein ya camera se scan karein. Phir brand aur model chunein, list mein pehle se maujood hain. Naya dabba band phone hai, is liye condition Box pack. |
| 2:11 | Khareed ki qeemat aur bechne ki qeemat | Ab do qeematein: yeh phone kitne ka para, aur kitne mein bechna hai. Khareed ki qeemat sirf maalik aur manager ko dikhti hai. |
| 2:21 | Daalein, phir Mehfooz karein | Daalein dabayein. Aur phone hon to isi tarah daalte jayein. Aakhir mein Mehfooz karein. |
| 2:30 | Har phone apne IMEI ke saath | Ab yeh phone stock mein hai. Stock mein har phone apne IMEI, condition aur qeemat ke saath nazar aata hai. |
| 2:38 | Card ya Table — aur tarteeb apni marzi ki | List ko card mein dekhein ya table mein. Tarteeb ka dabba bhi yahin hai: naam, qeemat ya tareekh se. Aap ki pasand yaad rehti hai. |
| 2:52 | Bechein: phone chunein ya IMEI scan karein | Ab bechte hain. Bechein dabayein. Phone ko list se chunein, ya IMEI scan karein. Qeemat khud aa jati hai, chahein to badal dein. |
| 3:02 | Naam ke baghair gahak: Walk-in | Gahak ka naam nahi likhna to Walk-in par tick karein. Naam chunein to sale us ke khate mein bhi likhi jati hai. |
| 3:11 | Gahak ne kitne diye — poore ya kuch | Gahak ne kitne paise diye, woh likhein. Poore diye to poori raqam. Kam diye to baqi khud udhaar mein chali jati hai, alag se kuch nahi likhna. |
| 3:23 | Sale mukammal — ek dafa tasdeeq | Sale mukammal karein dabayein. Software ek dafa sab kuch dikhata hai, theek ho to tasdeeq karein. Bill ban gaya. |
| 3:31 | Bill: 80 mm printer, A4 ya WhatsApp | Bill print karein, chhote 80 mm printer par ya A4 par, ya WhatsApp par gahak ko bhej dein. WhatsApp ka message software khud likhta hai. |
| 3:44 | Aaj kitna becha, kitna munafa, kitna cash | Wapas home par. Aaj ki bikri, munafa aur cash khud update ho gaye. Shaam ko dukaan band karte waqt yahi dekhein. |
| 3:53 | End card: free trial, WhatsApp | Free trial ka link description mein hai. Koi sawal ho to WhatsApp karein, number screen par hai. Agli video: naya stock dealer se, udhaar par, aur barcode sticker. |

---

## Episode 2 — Stock daalna

- **Title:** Mobile Shop Mein Stock Kaise Dalein — Naya Phone, Dealer Se Udhaar, Barcode Sticker (Urdu)
- **Length:** about 2:53 as recorded with these lines (plan: 4–6 min; the voice may run a little longer)
- **Shop:** the demo shop (made by the recorder)
- **Thumbnail:** "Dealer ka udhaar yaad nahi?" · a purchase bill and a sticker
- **Tags:** mobile shop stock software, mobile stock entry, dealer udhaar, IMEI barcode sticker, mobile shop software urdu, purchase bill software, stock management pakistan

**Chapters** (the cue sheet has the real times)
```
0:00 Is video mein
0:21 Khareed shuru: dealer chunein
0:41 Phone ki tafseel
1:18 Paise: kitne diye, kitne udhaar
1:53 Barcode sticker
2:15 Dealer ka khata
2:44 Aage kya
```

| Time | On screen (caption) | Bolna |
|---|---|---|
| 0:04 | Dealer se maal, udhaar par, sticker ke saath | Dealer se maal aaya, kuch paise diye, baqi udhaar. Is video mein dekhenge ke yeh software mein kaise dalta hai, dealer ka udhaar kahan dikhta hai, aur har phone par barcode sticker kaise lagta hai. |
| 0:21 | Stock daalein → Dealer se | Stock daalein dabayein. Pehla sawal: maal dealer se aaya ya kisi gahak ka phone khareed rahe hain? Dealer se chunein. |
| 0:30 | Dealer ka naam dhoondein | Dealer ka naam likh kar chunein. Naya dealer ho to plus se wahin bana lein, alag screen par nahi jana. |
| 0:41 | Phone daalein: IMEI, brand, model | Phone daalein dabayein. IMEI likhein ya scan karein, phir brand aur model. |
| 0:46 | PTA, condition, storage — jo phone par hai | Naya dabba band phone hai to condition box pack. PTA ki haisiyat chunein: approved, non-PTA ya JV. Non-PTA ho to SIM ka waqt bhi poochhta hai. |
| 0:57 | Khareed aur bechne ki qeemat | Kitne ka liya aur kitne mein bechna hai. Ek hi model ke das phone hon to kai phone wala option hai, har ek ka IMEI scan karte jayein. |
| 1:09 | Daalein — phone bill mein aa gaya | Daalein dabayein. Phone bill mein aa gaya. Ghalti ho to usi line par badal lein. |
| 1:18 | Abhi kitne diye — baqi dealer ka udhaar | Ab paise. Poore diye to Cash. Kuch abhi diye aur baqi baad mein, to Udhaar chunein aur likhein abhi kitne diye, maan lein bees hazar. Baqi khud dealer ke khate mein chala jata hai, ke humein itne dene hain. Wapsi ka wada ho to tareekh bhi likh dein. |
| 1:39 | Aakhri nazar, tick, mehfooz | Aakhir mein software har cheez ek dafa phir dikhata hai. Dekh kar tick karein aur mehfooz karein. Is tarah ghalat qeemat jaldi mein save nahi hoti. |
| 1:53 | Har phone ka sticker: naam, qeemat, barcode, IMEI | Ab sticker. Har phone ka apna sticker banta hai: naam, qeemat, barcode aur IMEI. Sticker printer ho to seedha print. Sticker par kya chhapna hai, yeh tick se chunein. |
| 2:05 | Bechte waqt sticker scan — phone khud aa jata hai | Bechte waqt bas sticker scan karein, phone khud sale mein aa jata hai. Typing ki ghalti khatam. |
| 2:15 | Dealer ka page: kitne dene hain | Dealer ka page kholein. Sab se upar likha hai kitne dene hain. Neeche har bill aur har payment tareekh ke saath. |
| 2:24 | Upar ke button: is dealer se stock, len-den, payment | Upar is dealer ke naam ke button hain: is se stock lein, len-den, purana balance. Jab dealer ko paise dein, yahin se payment karein. |
| 2:35 | Stock → dealer war: kis dealer ka kitna maal | Aur Stock mein dealer war screen: kis dealer ka kitna maal dukaan mein para hai, kitna bik gaya, aur kitne ka bill tha. |
| 2:44 | End card: free trial, WhatsApp | Free trial ka link description mein hai. Koi sawal ho to WhatsApp karein, number screen par hai. Agli video: used mobile khareedna, CNIC aur IMEI check ke saath. |

---

## Episode 3 — Used mobile khareedna

- **Title:** Used Mobile Khareedte Waqt Chori Ke Phone Se Kaise Bachein — CNIC, PTA, IMEI Check (Mobile Shop Software)
- **Length:** about 2:57 as recorded with these lines (plan: 4–6 min; the voice may run a little longer)
- **Shop:** the demo shop (made by the recorder)
- **Thumbnail:** "Chori ka phone? Pehle check" · a phone with a green tick, a blank ID card shape
- **Tags:** used mobile shop software, used mobile khareedna, chori ka mobile, PTA check, IMEI check pakistan, CNIC verification, used phone dealer software, mobile dealers pakistan

**Chapters** (the cue sheet has the real times)
```
0:00 Masla: chori ka phone
0:23 Gahak ka phone khareedna
1:04 Shanakhti card ka check
2:02 Phone ki history
2:16 Check baqi ho to sale par kya hota hai
2:48 Aage kya
```

| Time | On screen (caption) | Bolna |
|---|---|---|
| 0:04 | Used phone: sab se bara darr, chori ka maal | Used mobile ke kaam mein sab se bara darr: phone chori ka nikal aaye. Nuqsan bhi aap ka, pareshani bhi aap ki. Is video mein dekhte hain ke khareedne se pehle kya check hota hai aur record kaise rehta hai. |
| 0:23 | Stock daalein → Gahak ka phone khareedein | Stock daalein dabayein aur Gahak ka phone khareedein chunein. Pehle poochhta hai: phone kaun bech raha hai? |
| 0:31 | Bechne wala: naam aur number | Naya bechne wala ho to naya banda banayein: naam aur mobile number. Purana gahak ho to naam se dhoondein. |
| 0:39 | Phone: IMEI, model, condition, qeemat | Ab phone: IMEI, brand, model. Used phone hai to condition used. Battery health aur kharabi bhi yahin likh sakte hain. |
| 0:47 | PTA tax diya hua? Ek tick | Agar phone ka PTA tax pehle se diya hua hai to yeh tick laga dein. Qeemat likh kar phone daalein. |
| 0:56 | Aakhri nazar, tick, mehfooz | Sab kuch ek dafa phir dekh kar tick karein aur mehfooz karein. |
| 1:04 | Mehfooz karte hi: "phone chori ka to nahi?" | Mehfooz karte hi software poochhta hai: phone chori ka to nahi, check karein. Abhi check karein, ya agar banda jaana pehchana hai to wajah likh kar chhor dein. Chhorna bhi record mein rehta hai. |
| 1:18 | Bechne wala chunein, phir us ka CNIC | Abhi check karein dabayein. Bechne wala chunein, phir us ka shanakhti card camera se scan karein ya number likh dein. Yeh record mein rehta hai ke phone kis se liya. |
| 1:31 | PTA / IMEI ka nateeja — jo screen bataye | Phir PTA aur IMEI. Jo nateeja aaye woh yahan likhein: theek, ya shak. Software wahi dikhata hai jo aap ne check kiya, is se zyada ka wada nahi. |
| 1:43 | Bechne wala screen par dastakhat karta hai | Aur sab se aham: bechne wala screen par dastakhat karta hai ke phone us ka apna hai. Yeh declaration CNIC aur IMEI ke saath print hoti hai. Kal koi masla ho to saboot aap ke paas hai. |
| 2:02 | Har phone ka page: kis se liya, kab, kya check hua | Ab is phone ka apna page. Kis se liya, kab liya, kya check hua. Jab bikega to woh bhi yahin likha jayega. IMEI se dhoondein, poori kahani samne. |
| 2:16 | Check baqi? Sale se pehle hi bata deta hai | Agar kisi phone ka check reh gaya ho, to bechte waqt software pehle hi bata deta hai: abhi check karein. Ya maalik ya manager wajah likh kar aage barhe. Is tarah koi phone baghair tasdeeq ke chupke se nahi nikalta. |
| 2:34 | Teen cheezein: CNIC, PTA / IMEI, dastakhat | To teen cheezein: CNIC, PTA aur IMEI ka check, aur dastakhat. Teeno record mein. Software chori ka phone pakarne ki guarantee nahi deta, lekin saboot rakhta hai aur baghair check ke sale rokta hai. |
| 2:48 | End card: free trial, WhatsApp | Free trial ka link description mein hai. Koi sawal ho to WhatsApp karein, number screen par hai. Agli video: mobile bechna aur bill — cash, udhaar, Easypaisa aur WhatsApp. |

---

## Episode 4 — Bechna aur bill

- **Title:** Mobile Bechna Aur Bill — Cash, Udhaar, Easypaisa, WhatsApp Bill, 80mm Printer | Mobile Shop Software Urdu
- **Length:** about 3:03 as recorded with these lines (plan: 4–6 min; the voice may run a little longer)
- **Shop:** the demo shop (made by the recorder)
- **Thumbnail:** "Bill 10 second mein" · a phone and an 80 mm slip
- **Tags:** mobile sale bill software, mobile shop billing urdu, 80mm receipt printer, whatsapp bill, udhaar sale, easypaisa payment, mobile shop software pakistan

**Chapters** (the cue sheet has the real times)
```
0:00 Is video mein
0:18 Gahak chun kar sale
0:42 Paise: cash, Online ya udhaar
1:30 Bill: print, 80 mm aur WhatsApp
2:11 Kharab phone bhi bik sakta hai
2:27 Dealer ko kai phone ek bill mein
2:54 Aage kya
```

| Time | On screen (caption) | Bolna |
|---|---|---|
| 0:04 | Sale: cash, udhaar, Easypaisa — aur bill | Is video mein bechna: gahak ka naam, poore paise ya udhaar, Easypaisa ya bank, bill print ya WhatsApp, aur dealer ko kai phone ek hi bill mein. |
| 0:18 | Phone chunein — qeemat khud aati hai | Bechein dabayein aur phone chunein. Qeemat woh aati hai jo stock daalte waqt likhi thi. Warranty aur dabba, charger kya diya, yeh bhi yahin tick hota hai. |
| 0:29 | Gahak ka naam: sale us ke khate mein | Gahak ka naam chunein. Ab yeh sale us ke khate mein bhi likhi jati hai, aur bill par us ka naam aata hai. |
| 0:42 | Cash, Online (Easypaisa, JazzCash, bank) ya Udhaar | Paise kaise mile? Cash, ya Online, yani Easypaisa, JazzCash ya bank. Online chunein to account bhi chunein, taake galle ka cash alag rahe aur bank ka alag. |
| 0:53 | Udhaar: abhi kitne diye — baqi khate mein | Gahak abhi poore paise nahi de raha? Udhaar chunein aur likhein abhi kitne diye, maan lein bees hazar. Baqi khud us ke khate mein chala jata hai. |
| 1:05 | Udhaar ki had: sale se pehle hi bata deta hai | Bilal ki udhaar ki ek had rakhi hui hai, aur yeh sale us se upar le ja rahi hai. Software sale se pehle hi bata deta hai. Had se upar sirf maalik ya manager ijazat de sakta hai, salesman nahi. |
| 1:22 | Sale mukammal → tasdeeq → bill | Sale mukammal karein, ek nazar dekh kar tasdeeq karein. Bill ban gaya. |
| 1:30 | 80 mm slip ya A4 — dono | Bill chhote 80 mm printer par bhi chhapta hai aur A4 par bhi. Printer ka koi alag program nahi, phone ya computer ki apni print window. |
| 1:41 | WhatsApp: message software khud likhta hai | WhatsApp ka button dabayein. Message software khud likhta hai: phone, IMEI, qeemat, kitne diye, kitne baqi. Gahak ke message mein kabhi aap ki khareed ki qeemat ya munafa nahi jata. Bhejne ka tap aap ka hota hai. |
| 1:57 | Bill ka design Settings mein — ek dafa | Bill ka design Settings mein ek dafa chun lein. Kai design hain, A4 ke bhi aur 80 mm ke bhi, logo aur dukaan ki shartein ke saath. |
| 2:11 | Kharab phone: kharabi bill par likhi jati hai | Agar phone mein koi kharabi hai, to woh bhi bik sakta hai. Bas kharabi sale par aur bill par likhi jati hai: kharab haalat mein becha. Baad mein jhagra nahi. |
| 2:27 | Kai chunein: das phone, ek bill | Dealer das phone le ja raha hai? Kai chunein par tick karein aur phone chunte jayein. Sab ka rate ek hai to ek hi dafa likh dein. Har phone phir bhi apne IMEI ke saath bill par aata hai. |
| 2:44 | Har bill baad mein: Bill screen par | Har bill baad mein Bill ki screen par milta hai. Wahan se baqi paise lein, bill dobara chhapein, ya ghalti ho to theek karein. |
| 2:54 | End card: free trial, WhatsApp | Free trial ka link description mein hai. Koi sawal ho to WhatsApp karein, number screen par hai. Agli video: exchange aur wapsi — purana phone le kar naya dena. |
