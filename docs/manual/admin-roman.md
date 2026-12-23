# Mobile Shop — Super Admin ki Guide

## 1. Super admin kya karta hai

Mobile Shop dukaanon ko service ke taur par bechi jati hai. Har dukaan ka apna alag stock, khata, bill aur staff hota hai. OOP Solutions mein jo banda in sab dukaanon ke upar karobar ka kaam chalata hai, woh **super admin** hai. Aap ka kaam hai:

- **Dukaanein kholna** naye customers ke liye, un ki bhi jo website par request karte hain, aur un dukaanon par nazar rakhna jo khud apna muft trial kholti hain.
- **Har dukaan ka plan tay karna**: package, dukaan kya bechti hai, mahana fees, khaas qeemat aur woh tareekh jab tak adaigi ho chuki hai.
- **Fees lena**: dukaanon ki batayi hui adaigiyan qabool ya mustarad karna, haath se mila cash darj karna, aur har aik ki raseed print karna.
- **Renewal codes (license keys) dena**, zyada tar un dukaanon ke liye jo aik computer (offline) wala install chalati hain.
- **Karobar par nazar rakhna** karobar console mein: aamdani, aane wali aur guzri hui fees, kaun app istemal kar raha hai, aur website par log kahan se aate hain.
- **Dukaan walon ki madad**: bhoola hua password ya security PIN, ghalat login number, dukaan ke andar koi masla, kuch extra din.
- **Kaghaz aur links bhejna**: renewal ka bill, login card, aur web, Android aur Windows ke links.
- **Data ki hifazat**: jo customer rabta na kare usay freeze karna, aik customer ke data ka backup lena ya usay saaf karna, aur poore software ka backup rakhna.

Yeh sab **control room** mein hota hai, jis ka apna address aur apna frame hai, dukaan ki screens se alag. Koi dukaandar isay nahi khol sakta.

> **Zaroori:** Jo dukaan fees dena band kar de woh sirf ruk jati hai: woh phir bhi dekh sakti hai, backup le sakti hai aur adaigi kar sakti hai, aur renew hone tak us ka stock, khata aur bill bilkul waise hi rehte hain. Data sirf chapter 8 ke do auzaar hatate hain, **Entries saaf karein** aur **Hamesha ke liye delete karein**, aur woh bhi tab jab aap dukaan ka naam likhein, wajah likhein aur tick lagayein ke aap samajhte hain. Tab bhi server pehle poori copy rakh leta hai.

### Is guide mein istemal honay wale alfaaz

| Lafz | Matlab |
|---|---|
| Plan (package) | trial, basic, pro ya chain; yeh tay karta hai ke dukaan ko app ke kaun se hisse milte hain |
| Adaigi is tareekh tak (Paid until) | Woh aakhri din jis tak dukaan ki fees cover karti hai |
| Riayati din (Grace days) | "Adaigi is tareekh tak" ke baad ke din jin mein dukaan poori chalti hai, surkh yaad dehani ke sath |
| Band (Locked) | Riayati din khatam: dukaan sirf data dekh sakti hai, adaigi kar sakti hai aur backup le sakti hai |
| Renewal code / license key | Dastkhat shuda code jo aik dukaan ke plan mein mahine jorta hai; internet ke baghair, sirf aik baar chalta hai |
| Magic link | Web link jo dukaandar ko 7 din tak key dikhata hai, login ke baghair |
| Aik computer wala install | App ka Windows version jo dukaan ke aik computer par chalta hai, aap ke server ke baghair |
| Control room | Aap ki apni screens, aap ki website ke address ke baad /control: dukaanein aur plan, Karobar, Meri profile |
| Late fee | Aik izafi raqam jo dukaan par tab aati hai jab woh riayati din khatam hone tak adaigi na kare |
| Frozen | Woh customer jise aap ne rok diya jab tak woh rabta na kare: us ka koi banda login nahi kar sakta, kuch badalta nahi |
| Deleted (bin) | Woh customer jise aap ne band kar diya: aap ki list se hat jata hai, saara record rehta hai, wapis laya ja sakta hai |

## 2. Super admin banna aur screen kholna

### Super admin kaun hai

Koi banda sirf is liye super admin hai ke us ka mobile number server ki super-admin numbers wali list mein hai. App mein is ka koi button nahi, is liye koi dukaan ka maalik ya staff khud ko yeh taqat nahi de sakta. Number list mein aa jaye to woh banda bas usi number se login karta hai.

> **Note:** Super-admin numbers aur woh WhatsApp number jis par aap ko alerts aate hain, server ki settings hain (SUPERUSER_PHONES aur ADMIN_WHATSAPP), jo Operations runbook ke mutabiq set hoti hain.

### Control room kholna

1. Apne super-admin mobile number aur password se login karein.
2. Screen ke neeche **Mazeed** dabayein.
3. Mazeed ke bilkul upar aik dark banner nazar aata hai, **Super admin**, jis ke neeche "Nayi dukaan kholein" likha hai. Usay dabayein.

![Mazeed menu: bilkul upar dark Super admin banner, Roz ka kaam se upar](shot:admin-more)

Aap kisi bhi browser mein, maslan apne computer par, apni website ka address aur us ke baad /control bhi likh sakte hain. Agar aap login nahi to app pehle login maangti hai aur phir aap ko wapis control room mein le aati hai. Purana address jo /admin par khatam hota hai abhi bhi chalta hai aur usi jagah le jata hai.

Control room apne alag frame mein khulta hai, dukaan ke menus ke baghair. Upar wali patti mein **Mobile Shop · Control**, aap ka naam, zubaan ke buttons (اردو, Roman, EN) aur **Log out** hai. Us ke neeche tabs hain:

| Tab | Kis kaam ka hai |
|---|---|
| **Dukaanein aur plan** | Super admin page: har customer, check karne wali fees, requests, links aur backups (yahi chapter) |
| **Karobar** | Karobar console: aamdani, dukaanein, adaigiyan, keys aur visitors (chapter 7) |
| **Meri profile** | Aap ki company ka naam, logo, rabte ki lines aur services, jo dukaanon ko bheje gaye kaghazon par chhapti hain (chapter 10) |
| **Dukaan ki app kholein** | Wapis aam dukaan ki screens par le jata hai |

Jo banda super-admin number ke baghair login kar ke yeh address khole usay sirf **Sirf software provider ke liye** nazar aata hai, aur apni dukaan par wapis jaane ka button. Server har request par check karta hai ke aap kaun hain; frame sirf dono ko alag rakhta hai.

### Super admin page

Title ke neeche aik line likhi hai **Yeh page sirf aap (product ke maalik) ko nazar aata hai**.

![Super admin page ka upar wala hissa: Nayi dukaan kholein, Karobar console ka button, Android app card aur Software fees card jis mein aik adaigi check karni hai](shot:admin-01)

Upar se neeche tak page mein yeh hai:

| Hissa | Kis kaam ka hai |
|---|---|
| **Nayi dukaan kholein** (upar daayein) | Naye customer ki dukaan kholta hai (chapter 3) |
| **Karobar: fees, dukaanein, keys** | Karobar console kholta hai, **Karobar** tab jaisa (chapter 7) |
| **Dukaan ko bhejne ke link** card | Web, Android aur Windows ke links, aur trial wali offline Android app (chapter 9) |
| **Poore software ka backup** card | Har dukaan ke data ke raat wale backups (chapter 11) |
| **Software fees** card | Is mahine ki fees aur kitni adaigiyan intezar mein hain, **Adaigi ke accounts**, **Billing settings** aur **Website ki qeematein** ke buttons apni alag line mein, phir har adaigi jo check karni hai (chapter 4 aur 5) |
| **Website se dukaan ki requests** | Jin logon ne website par dukaan maangi (sirf tab nazar aata hai jab koi ho) |
| **Security PIN reset** | Dukaan ke maalik jo apna security PIN bhool gaye (sirf tab nazar aata hai jab koi ho; chapter 8) |
| **Password ki requests** | Dukaan ke log jinhon ne "Password bhool gaye?" dabaya (sirf tab nazar aata hai jab koi ho) |
| Search, filter buttons, **Sheher** aur **Customers ki dukaanein** | Har dukaan, us ke plan, baqi din aur fees ke sath; kisi ko daba kar usay manage karein |

Har heading ke sath aik chhota **?** hai: daba kar misaal ke sath chhoti si wazahat parhein.

> **Mashwara:** Aap ka super-admin login aap ki apni demo dukaan bhi kholta hai. Us ka plan **Unlimited** kar dein taake usay kabhi fees ki yaad dehani na aaye.

## 3. Nayi dukaan kholna

Zyada tar dukaanein aap kholte hain. Jab self sign-up on ho to dukaandar muft trial ke sath apni dukaan khud bhi khol sakta hai (neeche "Maalik ki khud kholi hui dukaan" dekhein). Khud dukaan kholne se pehle dukaandar se package aur qeemat tay kar lein (chapter 4) aur us se dukaan ka naam, shehar, us ka naam, us ka mobile number (yahi us ka login banta hai) aur woh zubaan poochein jo us ka staff sab se achhi parhta hai.

### Dukaan kholna qadam ba qadam

Misaal: Bilal Ahmed Hall Road, Lahore par **Star Mobiles** chalata hai. Us ka number 0321 5550002 hai.

1. Super admin page par **Nayi dukaan kholein** (upar daayein) dabayein.
2. **Dukaan ka naam** (Star Mobiles (Hall Road)), **Shehar** (Lahore), **Maalik ka naam** (Bilal Ahmed) aur **Maalik ka mobile (login)** (321 5550002; +92 pehle se laga hai) bharein.
3. **Maalik ka password**: kam az kam 6 huroof, phone par likhna aasan ho, maslan ms4821.
4. **Dukaan ki zubaan**: **Urdu** ya **English**, woh zubaan jis mein us ki app, bill aur WhatsApp paighaam shuru honge.
5. **Plan aur fees**: **trial**, **basic**, **pro** ya **chain** dabayein.
6. **Yeh dukaan kya bechti hai?**: jo woh khareedta aur bechta hai us par tick lagayein: **Mobile, tablet aur smart watch**, **Laptop** aur **Accessories** (chapter 4). Mobile ki dukaan Mobile par tick rakhe; accessories ki dukaan sirf Accessories par.
7. **Plan ke mutabiq** par tick rehne dein jab tak aap ne khaas modules tay na kiye hon (chapter 4).
8. Bara **Nayi dukaan kholein** button dabayein. Jab tak upar ke sab khane theek na bharein, yeh grey rehta hai.

![Nayi dukaan kholein form: dukaan ka naam, shehar, maalik ka naam, maalik ka mobile, password, dukaan ki zubaan aur plan](shot:admin-newshop)

### Login bhejna

Ab sheet par **Dukaan khul gayi** likha aata hai aur **Yeh login tafseel dukaan ke maalik ko dein** nazar aata hai: mobile number aur password, bare numbers mein.

1. **WhatsApp par bhejein** dabayein. WhatsApp maalik ke liye tayyar paighaam ke sath khulta hai: dukaan ka naam, us ka login, password, website ka address aur Android app ka link. Send dabayein.
2. Agli dukaan ke liye **Ek aur dukaan kholein** dabayein, ya sheet band kar dein.

> **Zaroori:** Jo dukaan aap kholte hain woh **koi aakhri tareekh nahi** ke sath shuru hoti hai (list mein "Unlimited"). Agar aap ne kuch din ka trial ya aik paid mahina wada kiya hai to foran list se dukaan khol kar **Adaigi is tareekh tak** set karein (chapter 4). Warna dukaan ko kabhi yaad dehani nahi aayegi aur woh kabhi band nahi hogi.

### Website ki request se dukaan kholna

Website par **Meri dukaan kholein** form hai: naam, dukaan ka naam, shehar, mobile number, plan (**Muft trial**, basic, pro ya chain) aur aik optional note. Jab koi visitor **Request bhejein** dabata hai to aap ko WhatsApp paighaam aata hai aur request Super admin page par **Website se dukaan ki requests** ke neeche nazar aati hai.

![Website se dukaan ki requests aur Password ki requests, search, filter buttons aur customers ki dukaanon ki list se upar](shot:admin-02)

Har request mein poora dukaan ka naam aur shehar hota hai, phir banday ka naam, us ka number, us ka chuna hua plan aur tareekh. Us ke neeche wali line mein teen buttons hain:

| Button | Kya karta hai |
|---|---|
| **Nayi dukaan kholein** | Nayi dukaan ka form kholta hai jis mein us ki dukaan ka naam, shehar, naam, number aur chuna hua plan pehle se bhara hota hai, sath tayyar password bhi. Check karein, phir **Nayi dukaan kholein** dabayein. Request khud band ho jati hai. |
| Hara WhatsApp gol button | Us ke sath WhatsApp chat kholta hai, taake pehle qeemat ki baat ya koi sawal kar sakein |
| Tick | Dukaan khole baghair request ko mukammal mark karta hai (maslan dobara aayi request, ya kisi ne iraada badal liya) |

Misaal: Saddar, Karachi se Usman basic maangta hai. WhatsApp gol button dabayein, Rs. 2,000 mahana tay karein, phir **Nayi dukaan kholein** dabayein, us ki bhari hui tafseel check karein, button dabayein aur **WhatsApp par bhejein**.

Jab visitor kisi aise link se aaya ho jis mein us ka zariya likha ho (chapter 7, Visitors), to request par **Kahan se aayi:** aur zariya bhi likha aata hai, maslan "Kahan se aayi: facebook".

### Maalik ki khud kholi hui dukaan (muft trial)

Jab self sign-up on ho to website aur login page dukaandar ko apni dukaan khud kholne ki peshkash karte hain. Woh apni tafseel bharta hai, aur us ki dukaan foran **trial** package par khul jati hai, utne din ke liye jitne **Website ki qeematein → Muft trial (din)** mein likhe hain (chapter 4), aur us ke baad koi riayati din nahi. Trial khatam hone par usay aam fees wali screens nazar aati hain aur woh baqi dukaanon ki tarah adaigi karta hai; us ki pehli qabool shuda adaigi usay aam riayati din wapis de deti hai.

Aisi har dukaan par aap ko WhatsApp paighaam aata hai. **Customers ki dukaanein** mein us par **Maalik ne khud kholi** chip hoti hai, us jagah ke sath jahan se woh aaya (maslan "Maalik ne khud kholi · tiktok"). Isay kholne ke liye aap ko kuch nahi karna; usay call karein, shuru karne mein madad karein, aur us ka package tay karein.

- Aik mobile number sirf aik dukaan khol sakta hai, is liye aik number ko aik hi trial milta hai.
- Self sign-up server ki setting hai (SELF_SIGNUP), jo Operations runbook ke mutabiq on ya off hoti hai. Jab tak off hai, website sirf upar wala request form dikhati hai.
- Aik computer wala install isay kabhi istemal nahi karta; us ka apna trial hai.

### Customers ki dukaanon ki list

Requests ke neeche aik search box, filter buttons, sheher ki chips aur **Customers ki dukaanein** hain.

![Customers ki dukaanein: har line mein maalik, plan ke sath baqi din ya Unlimited, aur mahana fees ya "fees tay nahi"](shot:admin-03)

Har line mein dukaan aur shehar, maalik aur us ka number, plan aur baqi waqt ki chip (maslan "basic · 12 din baqi", "pro · 3 din pehle khatam", "trial · Unlimited" ya "Band"), aur mahana fees ya "fees tay nahi" hoti hai. Kuch lines par aik aur chip hoti hai: **Maalik ne khud kholi**, **Frozen** (chapter 8) ya **Baqi Rs. …** (fee abhi ada nahi hui, chapter 5). Filter buttons, har aik apni ginti ke sath:

| Button | Kya dikhata hai |
|---|---|
| **Sab** | Har dukaan, kul ginti ke sath |
| **Fees baqi** | Woh dukaanein jin ka plan 7 din ya kam mein khatam hota hai, ya khatam ho chuka hai magar abhi riayati dinon mein hai |
| **Band** | Woh dukaanein jin ke riayati din khatam ho gaye |
| **Fee baqi** | Woh dukaanein jin par abhi koi fee ya late fee baqi hai (chapter 5) |
| **Frozen** | Woh customers jinhein aap ne freeze kiya (chapter 8) |
| **Deleted** | Woh customers jo aap ne bin mein daale, aur saaf ya hamesha ke liye delete kiye gaye data ki list (chapter 8) |

**Sheher ke hisaab se dukaanein.** Jab aap ki dukaanein aik se zyada sheheron mein hon to filters ke neeche chips ki aik line **Sheher**, **Tamam sheher** aur har sheher apni dukaanon ki ginti ke sath dikhati hai, maslan "Lahore 12". Kisi sheher ko dabayein to sirf us ki dukaanein nazar aati hain; dobara dabayein, ya **Tamam sheher**, to sab dukaanein. Zyada sheher hon to **Aur sheher** baqi dikhata hai. Aik sheher aik hi baar gina jata hai chahe bare chhote huroof ya space jaise bhi hon ("lahore" aur "Lahore " aik hi sheher hain), aur Deleted wali dukaanein nahi gini jatin.

Search box naam se dukaan dhoondta hai. Kisi dukaan ko daba kar us ki sheet kholein. Upar se neeche us mein yeh hai: freeze card, **Ye dukaan kholein**, maalik ka password, **Login number badlein**, **Naya quick PIN**, modules, **Plan aur fees**, dukaan ke riayati din, **Adaigi darj karein**, **Is dukaan ke liye khaas qeemat**, **Payment aa gayi: package, modules aur mahine**, **Login card**, **Renewal ka bill**, **Package abhi, fee baad mein**, **Renewal code**, **Branch shamil karein**, **Is customer ka data** aur **Yeh customer delete karein**. Har aik ki wazahat agle chapters mein hai.

### Usi maalik ke liye branch shamil karna

Jab koi maalik doosri dukaan kholta hai to us ke liye nayi dukaan na kholein. Branch shamil karein, taake woh usi login se chalaye aur aik hi fees de.

1. **Customers ki dukaanein** mein us ki dukaan dabayein.
2. **Branch shamil karein** tak scroll karein.
3. **Dukaan ka naam**: maslan Star Mobiles 2 (Hafeez Centre). **Shehar**: Lahore.
4. **Branch shamil karein** dabayein.

Ab woh usi login se Mazeed → Meri dukaanein mein apni dukaanon ke darmiyan badal sakta hai. Har dukaan ka apna stock, khata aur bill rehta hai, jab ke package aur fees aik hi rehti hai.

## 4. Plan, qeematein aur billing settings

### Chaar packages

Har dukaan aik package par hoti hai. Package tay karta hai ke dukaan app ke kaun se hisse istemal kar sakti hai. Buniyadi cheezein har package mein hamesha on hain: stock, sale, kharidari, wapsi, udhaar khata, adaigiyan, bill, ID check, din ka hisaab, settings aur staff.

| Package | Kis ke liye | Kaun se extra hisse on karta hai |
|---|---|---|
| **trial** | Nayi dukaan jo app aazma rahi hai | Sab kuch |
| **basic** | Chhoti dukaan | Accessories aur watches, kharche aur din band karna, sale hold karna, bill par tax |
| **pro** | Masroof dukaan | Basic ka sab kuch, plus repair, exchange, munafa aur reports, download aur share (PDF / Excel), WhatsApp paighaam aur yaad dehani, qist, staff ki hazri, assistant aur photo se parhna |
| **chain** | Kayi dukaanon wala maalik | Sab kuch, doosri dukaanon ko amanat samet |

### List qeematein: Website ki qeematein

List qeematein aap khud tay karte hain. **Software fees** card mein **Website ki qeematein** dabayein. Jo aap yahan save karein woh foran website par aur har dukaan ke fees page par nazar aata hai; jo dukaan apne package par hai us ki tay shuda fee is se kabhi nahi badalti.

| Khana | Kya tay karta hai |
|---|---|
| **Fi mahina (Rs)** aur **Setup, ek dafa (Rs)** | basic, pro aur chain har aik ke liye. Shuru mein: basic Rs. 2,000, pro Rs. 5,000, chain Rs. 7,500 mahana. |
| **Saal kitne mahinon ka** | Website ki saalana peshkash, maslan 10: aik saal 10 mahinon ki qeemat mein |
| **Muft trial (din)** | Jab dukaandar khud dukaan kholta hai to usay kitne din ka trial milta hai (chapter 3) |
| **Pehle se ada kiye gaye har saal par riayat (%)** | Fees page par har saal ikatha dene par riayat, maslan 5: aik saal 5% kam, paanch saal 25% kam |
| **Sab se lamba package (saal)** | Dukaan zyada se zyada kitne saal ikatthe de sakti hai, had 5 |
| **Sab ke liye sale (% riayat · 0 = nahi)** aur **Sale kab tak** | Har package aur module ki list qeemat par sale, aap ki chuni tareekh tak ya jab tak aap 0 na kar dein |
| **Package mein shamil kiya gaya module** | Package ke upar khareede gaye aik module ki mahana qeemat; 0 ka matlab yeh alag nahi bikta |
| **Add-ons** | Aap ki apni izafi cheezein (maslan training visit), teen zubaanon mein naam aur qeemat, mahana, saalana ya ek dafa; **Add-on shamil karein** naya banata hai |

**Mehfooz karein** dabayein.

> **Note:** Website ki saalana peshkash ("saal 10 mahinon ka") aur fees page ki har saal wali riayat do alag settings hain. Dono ko aik hi baat kehne dein, ya tay karein ke aap kaun si peshkash dena chahte hain.

### Adaigi karte waqt dukaan kya chunti hai

Apne **Software fees** page par dukaan ka maalik packages, jo modules woh jor sakta hai aur har aik ki qeemat dekhta hai, aur muddat chunta hai: 1 mahina, ya 1 se 5 saal saalana riayat ke sath. Total hamesha server nikalta hai, phone kabhi nahi. Us ka apna package us ki apni tay shuda fee par hai; doosra package list qeemat par. Jab tak aap us ki adaigi qabool na karein, dukaan mein kuch nahi badalta (chapter 5). Chhota package chunne se sirf modules chhupte hain; data kabhi delete nahi hota.

### Aik dukaan ke liye khaas qeemat

Kisi aik dukaan ko list qeemat se kam par package dene ke liye us ki sheet kholein aur **Is dukaan ke liye khaas qeemat** tak scroll karein.

1. Package dabayein: basic, pro ya chain.
2. **Mahana qeemat (Rs)**: maslan 3000.
3. **Kitne mahinon ke liye (khali = koi had nahi)**: maslan 6.
4. **Dukaan ke liye note (ikhtiyari)**: yeh note dukaan dekhti hai, maslan "Pehle customers ke liye qeemat".
5. **Yeh qeemat dein** dabayein. Hari line kehti hai **Mehfooz ho gaya. Dukaan ko ab yeh qeemat nazar aati hai.**

Ab dukaan ke fees page par list qeemat kati hui aur us ke sath us ki apni qeemat, is qeemat par kitne mahine baqi hain, aur aap ka note nazar aata hai. Khaas mahine sirf qabool shuda adaigi se istemal hote hain; page dekhne ya mustarad adaigi se kuch kam nahi hota. Mahine khatam hone par package phir list qeemat par ho jata hai. Sheet par qeemat aur **N mahine baqi** (ya **koi had nahi**) nazar aata hai; **Khaas qeemat hatayein** isay foran khatam kar deta hai.

Misaal: pro Rs. 5,000 hai. Aap Ali Mobiles ko 6 mahine ke liye pro Rs. 3,000 mein dete hain. Usay 5,000 kata hua aur 3,000 nazar aata hai. Agar woh aik saal ki adaigi kare to 6 mahine 3,000 par aur 6 mahine 5,000 par, upar se saalana riayat.

> **Note:** Sab ke liye sale kabhi kisi dukaan ki tay shuda fee ya khaas qeemat ko nahi chhuti, aur sale wale order ke baad mahana fee list qeemat hi save hoti hai, is liye sale apni tareekh par khatam ho jati hai.

### Dukaan ka package, fees aur adaigi ki tareekh set karna

**Customers ki dukaanein** mein koi dukaan dabayein. Us ki sheet maalik, users ki ginti, plan chip aur **Khatam** tareekh ke sath khulti hai. **Plan aur fees** tak scroll karein.

1. Package dabayein: **trial**, **basic**, **pro** ya **chain**.
2. **Mahana fees (Rs)**: yeh dukaan aap ko har mahine kitna deti hai, maslan 1500. Fees na ho to khali ya 0 chhor dein.
3. **Adaigi is tareekh tak**: woh aakhri din jis tak dukaan ki fees cover karti hai. Yaad dehaniyan isi tareekh tak ginti karti hain.
4. **Note (sirf aap dekhte hain)**: aap ka apna note, maslan "Har 3 mahine baad deta hai; pehla mahina muft". Dukaan yeh kabhi nahi dekhti.
5. **Plan save karein** dabayein.

Fees ke khanon ke neeche teen jaldi wale buttons hain: **+1 mahina**, **+3 mahine** aur **+12 mahine**. Har aik plan mein mahine jor kar foran save karta hai. Mahine **Adaigi is tareekh tak** se jurte hain agar woh tareekh abhi aage hai, warna aaj se, is liye jaldi adaigi karne wali dukaan ka koi din zaya nahi hota.

Misaal: Star Mobiles ki adaigi 20 November tak hai. Aaj 10 November hai aur Bilal 3 mahine aur maangta hai. **+3 mahine** dabayein: adaigi 20 February tak ho jati hai.

> **Zaroori:** +1 / +3 / +12 buttons sirf tareekh aage karte hain. Yeh koi raqam darj nahi karte. Jab paisa aa gaya ho to is ki jagah **Adaigi darj karein** (chapter 5) istemal karein: yeh tareekh bhi aage karta hai aur raseed bhi rakhta hai.

> **Zaroori:** Agar aap **Adaigi is tareekh tak** ka khana khali kar ke **Plan save karein** dabayein to dukaan ki koi aakhri tareekh nahi rehti. Usay kabhi yaad dehani nahi aayegi aur woh kabhi band nahi hogi. Yeh sirf jaan boojh kar karein.

**Unlimited** button yahi kaam jaan boojh kar karta hai: aakhri tareekh hata deta hai. Isay apni demo dukaan, kisi dost ki dukaan ya umar bhar ke deal ke liye istemal karein.

### Do misaalein

**14 din ka trial.** Hamza Mobile Centre, Multan ke Hamza Iqbal muft trial chahte hain. Un ki dukaan **trial** par kholein, phir un ki sheet mein **Adaigi is tareekh tak** aaj se 14 din aage rakhein, fees khali chhorein aur **Plan save karein** dabayein. Jab woh basic chunein to **basic** dabayein, **Mahana fees (Rs)** mein 1500 likhein, **Plan save karein**, aur un ki pehli adaigi lein (chapter 5).

**Poora saal ikatha.** Ali Mobiles aik saal ke liye pro leti hai aur Rs. 30,000 deti hai. **pro** dabayein, **Mahana fees (Rs)** mein 3000 likhein aur **Plan save karein**; yahan mahana raqam hi rakhein, kyunke karobar console mahana aamdani ke liye isi ko istemal karta hai. Phir **Adaigi darj karein** raqam 30000 aur mahine 12 ke sath.

### List har dukaan ki haalat kaise dikhati hai

**Customers ki dukaanein** aur dukaan ki sheet mein plan chip jab tak plan chal raha ho (ya koi aakhri tareekh na ho) violet hoti hai, 7 din ya kam reh jayein to amber (narangi peeli), aur plan khatam ya dukaan band ho jaye to surkh.

![Plan chips: chalte ya unlimited plan ke liye violet, 7 din ya kam bachein to amber](shot:admin-14)

![Fees wali dukaanein, maslan Reminder Shop pro par 30 din baqi aur Rs. 2,500 mahana, baghair fees wali dukaanon ke darmiyan](shot:admin-05)

### Dukaan kya bechti hai: teen tick

**Is dukaan ke modules** ke upar, apne alag dabbe mein, **Yeh dukaan kya bechti hai?** ke teen tick hain:

| Tick | Dukaan ko kya nazar aata hai |
|---|---|
| **Mobile, tablet aur smart watch** | Phone, tablet aur watch, IMEI, phone ki settings |
| **Laptop** | Laptop, un ke serial number aur specs ke sath |
| **Accessories** | Pieces wala saman: charger, cover, handsfree waghera |

Koi bhi milap chalta hai: sirf mobile, sirf accessories, laptop ke sath accessories, ya teeno. Aik tick hamesha laga rehta hai. Jis par tick nahi woh us dukaan ke stock mein nahi aa sakta aur us ki app mein chhup jata hai; us ki jagah dukaan ko "package mein shamil nahi" aur aap se maangne ke liye WhatsApp button nazar aata hai. Line sirf aap on karte hain. Tick hatane se dukaan ke paas pehle se mojood kuch bhi delete nahi hota: woh usay rakhti hai aur bech sakti hai.

**Repairs device ke sath chalta hai.** Jab aap Mobile se tick hatayein aur Laptop par bhi tick na ho, to dukaan sirf accessories ki hai aur us ke paas marammat ko kuch nahi, is liye **Repairs** bhi sath band ho jata hai aur aik line yeh batati hai. Agar yeh accessories ki dukaan phir bhi phone marammat ke liye leti hai to neeche list mein **Repairs** par khud tick lagayein; woh rehta hai. Mobile ya Laptop par dobara tick lagayein to package mein ho to Repairs wapis aa jata hai.

Tabdeeli ke baad aik peela dabba kehta hai **Abhi mehfooz nahi. Dukaan ki app Save ke baad hi badlegi.**, sath **Modules save karein**. Usay dabayein. Sirf accessories wali dukaan ke liye phir aik hari line batati hai ke app dobara kholne par dukaan mein phone ki koi cheez nazar nahi aayegi.

> **Mashwara:** Jo package dukaan apne fees page par khareedti hai woh in tick ko kabhi nahi badalta. Accessories ki dukaan pro khareede to bhi accessories ki dukaan hi rehti hai.

### Is dukaan ke modules

Kisi dukaan ko oonche package ka sirf aik hissa chahiye ho sakta hai. Jab tak **Is dukaan ke modules** ke neeche **Plan ke mutabiq** par tick hai, dukaan ko us ke package ke hisse milte hain, aur package badalne par khud badal jate hain. Tick hata dein to sirf woh hisse on hote hain jin par aap tick karein, package jo bhi ho; wapas jaane ke liye dobara tick karein.

Misaal: Rs. 1,500 wali basic dukaan Rs. 2,000 mahana mein repair bhi chahti hai. **Plan ke mutabiq (basic)** se tick hatayein, **Marammat** par tick lagayein, **Modules save karein** dabayein, phir **Mahana fees (Rs)** 2000 karein aur **Plan save karein** dabayein.

### Billing settings: dukaanein kahan adaigi karein aur unhein kab yaad dilaya jaye

Yeh settings sab dukaanon ke liye aik sath hain. Super admin page par, **Software fees** card mein, **Billing settings** dabayein (card ke title ke neeche buttons wali line mein). Agar button surkh hai to aap ki asli tafseel abhi nahi bhari gayi.

![Billing settings: aap ki bank tafseel aur support numbers, aur un ke neeche yaad dehani ka schedule shuru hota hai](shot:admin-billing)

Aik baar bharein:

- **Bank ka naam**, **Account title** (bilkul waisa jaisa bank dikhata hai), **Account number**, **IBAN** (24 huroof, PK se shuru) aur **Branch**.
- **Support phone** aur **Support WhatsApp**: jahan dukaanein madad ke liye call karti hain aur adaigi ke screenshot bhejti hain, maslan +92 316 4001668.
- **Note (English)**, **Note (Urdu)**, **Note (Roman)**: aik chhoti line jo aap ki adaigi ki tafseel ke sath nazar aati hai, maslan "Transfer ke remarks mein apni dukaan ka naam likhein."

Jab tak bank wali lines mein "PLACEHOLDER" likha hai, sheet khabardar karti hai **Abhi sample tafseel lagi hai — apni asli tafseel bharein.** aur dukaanon ko bank wala hissa bilkul nazar nahi aata.

Phir **Yaad dehani ka schedule (miyad se pehle din)**:

| Khana | Default | Kya karta hai |
|---|---|---|
| **Peeli patti kab se** | 7 | Aakhri tareekh se kitne din pehle dukaan ki screens par chhoti peeli patti aati hai. Abhi popup nahi. |
| **Orange patti + popup kab se** | 3 | Patti orange ho jati hai aur yaad dehani ka popup din mein aik baar aata hai |
| **Surkh patti + popup kab se** | 1 | Patti surkh ho jati hai; snooze ghanton ke baad popup wapas aata hai |
| **Miyad ke baad riayati din** | 7 | Aakhri tareekh ke baad ke din jin mein dukaan poori chalti hai, surkh patti aur popup ke sath. Un ke baad dukaan band ho jati hai. |
| **Snooze ghante** | 4 | Jab maalik surkh popup par "Baad mein yaad dilayen" dabata hai to itne ghante popup nahi aata |
| **Mohlat ke baad late fee** | 500 | Woh raqam jo dukaan par aik baar aur aati hai jab us ke riayati din khatam hon aur adaigi na hui ho. 0 isay band kar deta hai. |
| **Har late din ka jurmana** | 0 | Woh raqam jo us late fee mein har us din jurti hai jab tak fee ada na ho, zyada se zyada 30 din. 0 isay band kar deta hai. |

**Mehfooz karein** dabayein. Tabdeeli har dukaan par aik sath lagti hai; app update karne ki zaroorat nahi.

Default ke sath misaal: plan 30 November ko khatam hota hai. Peeli patti 23 November se, orange patti aur rozana popup 27 November se, 29 aur 30 November ko surkh. Dukaan apne 7 riayati din 7 December tak chalti hai aur 8 December se ruk jati hai, apni fee aur Rs. 500 late fee ke sath.

> **Note:** Popup sirf dukaan ka maalik dekhta hai, English, Urdu aur Roman Urdu teeno aik sath; staff ko aik chhoti line nazar aati hai ke maalik ko batayein. Yeh kabhi sale, kharidari, wapsi ya adaigi ke beech mein nahi khulta.

### Late fee aur rukne ka notice

Jo dukaan riayati din khatam hone tak adaigi na kare woh ruk jati hai ("Band" haalat). Yeh koi doosra taala nahi: dukaan phir bhi sab kuch dekh sakti hai, backup le sakti hai aur adaigi kar sakti hai.

**Late fee** baqi fee ki aik line hai, number `LATE-0001`, `LATE-0002` waghera, jo har us baar aik dafa banti hai jab package baghair adaigi ke khatam ho. Yeh dukaan ke fees page, fee ke bill aur renewal ke bill par **Late fee** ke naam se nazar aati hai, aur aap ki taraf dukaan ki **Fee jo abhi ada nahi hui** list mein. Kyunke yeh baqi fee hai, agli adaigi pehle isay poora karti hai, baqi kisi bhi baqi fee ke sath (chapter 5).

**Har late din ka jurmana** usi line ko barhata hai; yeh kabhi doosri fee nahi. Riayati dinon ke baad har din aap ki raqam se barhta hai, jab koi adaigi aap ke check karne ka intezar kar rahi ho to rukta hai, package renew hone par rukta hai, aur 30 din ke baad rukta hai.

Misaal: late fee 500, jurmana 50. Riayati dinon ke baad pehle din dukaan par apni fee aur Rs. 550 aur; das din baad Rs. 1,000 aur; 30 din baad line Rs. 2,000 par ruk jati hai.

Late fee kabhi nahi lagti:

- trial package wali dukaan par;
- aik computer wale install par;
- us dukaan par jis ki adaigi aap ke check karne ka intezar kar rahi ho;
- us customer par jise aap ne freeze kiya ya Deleted mein dala;
- us package par jo 21 December 2026 se pehle khatam hua, jab yeh qaida shuru hua (un dukaanon ko is ka nahi bataya gaya tha).

**Dukaan ko pehle bataya jata hai.** Pehli yaad dehani se popup batata hai ke software kis din rukega aur late fee kab shuru hogi, aur agar har din ka jurmana ho to "aur har din …". Lagne ke baad bhi batata hai. Popup aur rukne ka notice aap ke adaigi ke accounts **Copy** buttons ke sath, aap ke support numbers ke Call aur WhatsApp buttons, aur aik chhoti line dikhate hain ke cloud service ki fee waqt par kyun deni chahiye.

Dukaan ke apne riayati din (neeche) us ki late fee shuru hone ka din bhi sath aage kar dete hain.

> **Note:** Der se aane wali dukaan sirf apni aam fee de to adaigi pehle late fee poori karti hai, is liye mahine kam milte hain. Adaigi se pehle maalik ko poori raqam bata dein: renewal ka bill (chapter 10) yeh pehle se dikhata hai.

### Adaigi ke accounts: aap ke wallets

Easypaisa, JazzCash, SadaPay aur doosre wallets alag list mein jate hain. **Software fees** card mein **Adaigi ke accounts** dabayein.

1. **Account shamil karein** dabayein.
2. **Naam (maslan Easypaisa)**, **Account holder** (account par registered naam), **Number / IBAN** aur chahein to **Note (optional)** bharein, maslan "Adaigi ke baad screenshot WhatsApp par bhejein."
3. Har wallet ke liye dohrayein. Kachre ka dabba wala button line hata deta hai.
4. **Mehfooz karein** dabayein.

Har dukaan yeh accounts apni **Software fees** screen par **In mein se kisi account mein bhejein** ke neeche dekhti hai, har aik ke sath **Copy** button; website par bhi yeh nazar aate hain.

### Is dukaan ke riayati din

Bharosemand customer ko baqiyon se zyada riayati din mil sakte hain. Us ki sheet mein **Is dukaan ke riayati din (khali = default)**: koi number likhein, maslan 15, aur **Mehfooz karein** dabayein. Billing settings wala number istemal karne ke liye khali chhor dein.

Misaal: default 7 hai. Jis dealer ne do saal waqt par adaigi ki usay 15 milte hain: woh apni aakhri tareekh ke 15 din baad hi band hota hai.

## 5. Fees ki adaigiyan

Dukaan ka plan teen tareeqon se renew ho sakta hai. Jis tareeqe se paisa aap tak pohncha, wahi istemal karein.

| Paisa kaise aaya | Aap kya karein | Kahan |
|---|---|---|
| Dukaan ne aap ke wallet ya bank mein bheja aur app mein bataya | Screenshot check karein, **Wasool** dabayein | Software fees card (yahi chapter) |
| Aap ko cash mila ya aap ne transfer khud dekha | **Adaigi darj karein** | Dukaan ki sheet (yahi chapter) |
| Aik computer wali dukaan jahan internet nahi | Raqam darj karein, phir **renewal code** bhejein | Chapter 6 |

### Dukaan kya karti hai

Dukaan ka maalik **Mazeed → Software fees** kholta hai (ya yaad dehani ki patti dabata hai), **In mein se kisi account mein bhejein** ke neeche se aap ka koi account number copy karta hai aur apni app se paisa bhejta hai. Phir **Main ne ada kar di** ke neeche **Raqam (Rs)**, **Mahine**, **Kis se bheji**, **Transaction ID / hawala**, **Adaigi ki tareekh** bharta hai, screenshot lagata hai aur **Bhejein** dabata hai. Us ki yaad dehani ki patti halki neeli ho jati hai ("verification pending"), popup ruk jata hai, aur adaigi **Check ho rahi hai** dikhati hai. Aap ko WhatsApp paighaam aata hai.

### Adaigi check aur qabool karna

Super admin page par **Software fees** card mein aik line hoti hai jaise "Is mahine Rs. 100,000 · 1 check karni hain", **Adaigi ke accounts** aur **Billing settings** ke buttons, aur un ke neeche har woh adaigi jo aap ka intezar kar rahi hai. Har aik mein dukaan ka naam, adaigi ka zariya, transaction ID, mahine, tareekh aur raqam hoti hai (chapter 2 mein page ke upar aik nazar aati hai).

1. Dukaan ki bheji hui tasveer dekhne ke liye **Screenshot** dabayein. Dekh kar band kar dein.
2. Apni Easypaisa, JazzCash ya bank app kholein aur wahi transaction ID aur raqam dhoondein.
3. Agar paisa aa gaya hai to **Wasool · +N mahine** dabayein.

Line foran ghayab ho jati hai. Dukaan ki **Adaigi is tareekh tak** us ke bataye hue mahinon jitni aage chali jati hai (agar us ki maujooda aakhri tareekh abhi aage hai to wahan se, warna aaj se), adaigi ko raseed number milta hai (SUB-0001, SUB-0002 waghera, aap ki sab dukaanon mein aik hi silsila), aur maalik ko WhatsApp paighaam aur app mein aik baar "Shukriya, renew ho gaya …" milta hai. Woh **Aap ki adaigiyan** se raseed print kar sakta hai.

Misaal: Ali Mobiles basic ke 3 mahine ke liye Easypaisa par Rs. 4,500 bhejti hai. Aap apne Easypaisa mein usi ID ke sath Rs. 4,500 dekhte hain, **Wasool · +3 mahine** dabate hain, aur us ka plan 3 mahine aur chalta hai.

**Package order wali adaigi.** Jab maalik ne apne fees page par package chuna ho (chapter 4), to adaigi par aik dabba hota hai: **Chuna:** package, koi izafi modules, mahine ya saal aur riayat, phir **Order ka total**. Agar us ne us total se kam diya (baqi fee mila kar), to surkh line kehti hai **Order ke total se kam ada kiya**. **Wasool** se qabool karne par usay package, modules aur mahine mil jate hain, aur us ki mahana fee us ke chune hue ke mutabiq ho jati hai. Agar aap sirf mahine dena chahte hain aur package waisa hi rakhna, to is ki jagah **Sirf mahine, package wahi** dabayein.

**Jis dukaan par pichli fee baqi hai.** Surkh line kehti hai **Is dukaan ne pichli fee ke … abhi dene hain. Payment pehle yeh poora karti hai, baqi se mahine barhte hain.** Jo adaigi sirf purani fee poori kare us se package nahi barhta.

### Adaigi mustarad karna

Agar paisa aap ke account mein nahi, ya raqam ghalat hai, to **Mustarad** dabayein. Aik box poochta hai **Kyun nahi? (dukaandar ye parhe ga)**; saaf wajah likhein, maslan "Hamare Easypaisa mein ID 0123 ke sath Rs. 1,500 nahi aaye. Check kar ke dobara bhejein." Maalik ko adaigi **Qabool nahi hui** aap ki wajah ke sath nazar aati hai aur woh dobara bata sakta hai. Us ka plan nahi badalta. Wajah khali ho to kuch mustarad nahi hota.

> **Mashwara:** **Wasool** button hamesha wahi mahine lagata hai jo dukaan ne bataye. Agar us ne Rs. 3,000 diye magar basic par 3 mahine likhe (Rs. 4,500), to wajah likh kar mustarad karein, ya qabool kar ke us ki sheet mein **Adaigi is tareekh tak** theek kar dein taake jitna diya utna hi mile.

### Khud mili raqam darj karna

Jab Bilal aap ko Rs. 4,500 cash deta hai, ya aap us ka bank transfer dekhte hain magar app mein koi report nahi:

1. **Customers ki dukaanein** mein us ki dukaan dabayein aur **Adaigi darj karein** tak scroll karein.
2. **Raqam (Rs)** us ki mahana fees se shuru hoti hai; isay 4500 karein. **Mahine**: 3.
3. **Kis zariye ada kiya**: zariye ka aik lafz, jaise cash, easypaisa, jazzcash ya bank.
4. **Adaigi ki tareekh**: woh din jab paisa asal mein diya ya bheja gaya. **Transaction ID / hawala**: agar ho.
5. **Adaigi darj karein** dabayein.

Aik hari line raseed number dikhati hai, maslan **Raseed SUB-0007**, sath **A4** aur **80 mm** ke buttons raseed print karne ke liye (neeche). Adaigi wasool shuda save hoti hai aur us ka plan foran 3 mahine barh jata hai.

### Package ke sath aayi adaigi

Jo customer paise bhej kar kahe "mujhe 3 mahine ke liye repair ke sath pro par activate kar dein", us ke liye **Adaigi darj karein** ki jagah us ki sheet mein **Payment aa gayi: package, modules aur mahine** card istemal karein.

1. Package dabayein: basic, pro ya chain.
2. **Izafi modules** ke neeche woh module dabayein jo woh us package ke upar chahta hai.
3. **Mahine**: 1 se 60 tak koi bhi number.
4. Aik grey line **Banti raqam** is dukaan ke liye server ki qeemat dikhati hai, us ki khaas qeemat aur riayat pehle se shamil. **Raqam (Rs)** isi se shuru hoti hai; isay utna karein jitna us ne asal mein bheja.
5. **Kis se bheji**, **Adaigi ki tareekh** aur **Transaction ID / hawala** bharein.
6. **Payment aa gayi — activate karein** dabayein.

Adaigi raseed ke sath wasool shuda save hoti hai, aur dukaan ko package, modules aur mahine foran mil jate hain. Hari line **Activate ho gaya. Raseed** aur number dikhati hai, raseed ke print buttons ke sath.

### Fees ki raseedein

Har qabool shuda adaigi ki raseed do size mein hai: **A4** printer ya PDF ke liye, aur **80 mm** slip printer ke liye. Aap ki taraf buttons **Adaigi darj karein** ke baad, **Payment aa gayi — activate karein** ke baad, aur Karobar → Adaigiyan mein har **Wasool** adaigi par nazar aate hain. Dukaan wahi raseed apne fees page ki **Aap ki adaigiyan** se print karti hai. Raseed sirf batati hai ke kya ada hua; khud kuch hisaab nahi lagati.

> **Mashwara:** **Kis zariye ada kiya** ka lafz har baar aik hi tarah likhein. Karobar console paise isi se group karta hai; bare chhote huroof aur space se farq nahi parta, magar "easypaisa" aur "EP" do alag zariye ginay jate hain.

> **Note:** **Software fees** card par "Is mahine" wali raqam adaigiyan us din se ginti hai jis din aap ne qabool kin. Karobar console ka **Is mahine wasool** inhein **Adaigi ki tareekh** se ginta hai, is liye 31 October ko di gayi aur 1 November ko qabool hui fees card par November mein aur console mein October mein hai. Apni asal mahana aamdani ke liye console dekhein.

Har dukaan ki sab adaigiyan karobar console mein **Adaigiyan** ke neeche hain (chapter 7), nayi sab se upar, har aik apne raseed number aur haalat ke sath.

![Karobar → Adaigiyan: har fees dukaan, zariye, tareekh, mahine, hawale aur raseed number ke sath](shot:business-payments-2)

### Package abhi, fee baad mein (udhaar par)

Gahak kehta hai: "mera package barha dein, paise 15 ko bhej doon ga." Mahine abhi de dein aur fee baqi rakhein. Yeh sirf aap dekhte hain; dukaan ko udhaar ka koi option nazar nahi aata, sirf fee **Ada nahi hui**, **Kuch ada hui** ya **Ada ho gayi**.

1. Dukaan ki sheet kholein aur **Package abhi, fee baad mein** tak scroll karein.
2. **Mahine**: maslan 2. **Raqam (Rs)** khud mahana fee × mahine se bhar jati hai (Rs. 3,000); koi aur raqam tay hui ho to badal dein.
3. **Ada karne ki tareekh (marzi)**: jis din ka us ne waada kiya.
4. **Aap ka note (sirf aap dekhenge)**: kya tay hua, maslan "Eid ke baad dega". Yeh dukaan ki screen ya bill par kabhi nahi aata.
5. **Udhaar par package barhayein** dabayein. Package foran barh jata hai aur bill number banta hai (`FEE-0001`, `FEE-0002` …).

Neeche **Fee jo abhi ada nahi hui** mein is dukaan ke aise sab package hain, purane pehle: muddat, mahine, fee, kitna ada hua, aap ka note aur chip. **Abhi deni hai** kul raqam dikhata hai. **Fee ka bill** wahi bill kholta hai jo dukaan dekhti hai (print ya PDF); **WhatsApp par bhejein** maalik ko kul, ada aur baqi ke saath message kholta hai.

**Jab paise aayein.** Har payment jo aap qabool ya darj karte hain pehle baqi fee poori karti hai, purani pehle; sirf baqi raqam se mahine barhte hain. Aisi dukaan ki pending payment par "Is dukaan ne pichli fee ke … abhi dene hain" likha aata hai; jo payment sirf purani fee poori kare us se package dobara nahi barhta. **Khud mili raqam darj karna** mein jab paise sirf purani fee ke hon to **Mahine** 0 likhein. Renewal code kabhi baqi fee mein nahi ginta.

Dukaanon ki list mein aisi dukaan par **Baqi Rs. …** likha aata hai, aur **Fee baqi** filter sab dikhata hai. Late fee (chapter 4) bhi isi **Fee jo abhi ada nahi hui** list mein aati hai, mahinon ki jagah **Late fee** likha hota hai.

**Ada na hua mahina pichla baqi kaise dikhe.** Renewal ka bill (chapter 10) pichli muddat ko baqi tab hi dikhata hai jab woh hisaab mein ada na hui fee ke taur par darj ho, yaani jab aap ne usay yahan **Udhaar par package barhayein** se diya ho. **+1 mahina** button se, ya **Adaigi is tareekh tak** mein nayi tareekh likh kar diya gaya mahina koi baqi raqam ka record nahi chhorta, is liye koi kaghaz usay nahi dikha sakta. Is liye jab customer abhi mahina maange aur baad mein de, hamesha yahi card istemal karein, +1 button kabhi nahi.

**Misaal:** Ali Mobiles, Rs. 1,500 mahana, 9 tareekh ko 2 mahine maangta hai aur 15 ka waada karta hai → 2 mahine, Rs. 3,000, 15 tareekh. 14 ko Rs. 1,000 bhejta hai: qabool karein; bill **Kuch ada hui**, Rs. 2,000 baqi, aur package nahi hilta. 20 ko Rs. 3,500 bhejta hai: Rs. 2,000 fee poori (**Ada ho gayi**) aur Rs. 1,500 se ek mahina aur.

## 6. Renewal codes aur license keys

Renewal code (jise license key bhi kehte hain) aik lamba dastkhat shuda code hai jo aik dukaan ke plan mein mahine jorta hai. Maalik isay **Mazeed → Software fees → Renewal code** mein paste kar ke **Code se renew karein** dabata hai. Yeh website, Android app aur aik computer wale install par chalta hai, internet ke baghair, sirf aik baar, aur sirf usi dukaan ke liye jis ke liye banaya gaya. Keys zyada tar aik computer (offline) wali dukaanon ke liye chahiye hoti hain, jo server par aap ki manzoori nahi dekh saktin.

> **Zaroori:** Key banane se koi raqam darj nahi hoti. Pehle adaigi darj karein (chapter 5), phir key banayein.

> **Note:** Keys aik secret se sign hoti hain jo sirf aap ke server par hai (RENEWAL_PRIVATE_KEY). Har Windows install keys ko us ki milti julti public key se check karta hai. Dono Operations runbook ke mutabiq set hoti hain; tab tak key banane par error aata hai.

### Dukaan ki sheet se key banana

1. **Customers ki dukaanein** mein dukaan dabayein aur **Renewal code** tak scroll karein.
2. **Mahine** likhein aur **Renewal code** dabayein.
3. Aik hara box kehta hai **Code ban gaya — WhatsApp par bhejein**. **Code WhatsApp par bhejein** dabayein; paighaam mein code aur maalik ke liye tareeqa hota hai.

### Karobar console se key banana

1. **Karobar: fees, dukaanein, keys** kholein, **Keys** tab dabayein, phir **Key banayein**.
2. **Kis dukaan ke liye**: dukaan dhoond kar dabayein.
3. **1 mahina**, **3 mahine**, **6 mahine** ya **12 mahine** dabayein.
4. **Note (optional)**: maslan "Rs. 4,500 cash diye, 3 mahine".
5. **Key banayein** dabayein. App kehti hai **Key ban gayi — bhejein** aur key ka card dikhati hai.

Dono tareeqon se har key Keys list mein rakhi jati hai.

![Karobar → Keys: Key banayein, filters, aur aik key card apne bhejne wale buttons ke sath](shot:business-keys-1)

### Key ka card

Har key card mein dukaan, haalat, mahine, poora code, kab bani, kitni baar aur kis zariye bheji gayi, us ka link kitni baar khula, aur aap ka note hota hai.

| Haalat | Matlab |
|---|---|
| **Istemal nahi hui** | Ban gayi, dukaan ka intezar hai |
| **Istemal ho gayi** | Dukaan ne is se renew kar liya, website / app par ya aik computer par |
| **Mansookh** | Aap ne mansookh ki, ya nayi key ne is ki jagah le li; ab yeh nahi chalti |

**Istemal nahi hui** wali key ke buttons:

| Button | Kya karta hai |
|---|---|
| **WhatsApp par bhejein** | Key aur us ke magic link ke sath WhatsApp kholta hai |
| **SMS bhejein** | Wahi paighaam aap ke phone ki SMS app mein kholta hai |
| **Key copy karein** | Paighaam copy karta hai, kisi bhi app mein paste karne ke liye |
| **Link copy karein** | Sirf magic link copy karta hai |
| **Nayi key banayein** | Utne hi mahinon ki nayi key banata hai aur yeh wali mansookh karta hai |
| **Naya link** | Is key ko 7 din ka taza link deta hai; purana link chalna band ho jata hai |
| **Key mansookh karein** | Poochta hai **Ye key kyun mansookh kar rahe hain?**, phir key ko band kar deta hai |

**Istemal ho gayi** wali key par sirf **Nayi key banayein** hota hai, jo utne hi mahinon ki taza key banata hai aur istemal shuda key ko waise hi rehne deta hai.

![Purani keys: mansookh wali par likha hai "2 baar bheji (link) · Link 2 baar khula · Mansookh: renewed"](shot:business-keys-2)

### Magic link

Key card se bheje gaye har paighaam mein aik magic link bhi hota hai. Dukaandar isay kisi login ke baghair kholta hai aur **Aap ki renewal key** dekhta hai: us ki dukaan, mahine, key, **Key copy karein** button aur tareeqa "App kholein → Mazeed → Software fees → Renewal code → key paste karein → Renew." Link 7 din chalta hai, aur har dafa khulna key card par gina jata hai, taake aap ko pata ho ke us ne dekha ya nahi.

### Jab key mein masla ho

| Masla | Kya karein |
|---|---|
| Dukaandar se paighaam gum ho gaya | **WhatsApp par bhejein** dobara dabayein. Key wahi hai; card par 2 baar bheji likha aata hai. |
| Link ki miyad khatam ho gayi | **WhatsApp par bhejein** dobara dabayein: 7 din ka taza link khud ban jata hai |
| Aap ko lagta hai link kisi aur ke paas hai | **Naya link**: purana link foran band ho jata hai; phir naya bhejein |
| Key ghalat number par chali gayi | Wajah ke sath **Key mansookh karein**, phir nayi banayein |
| Aap ne ghalat mahine daal diye | **Key mansookh karein**, phir sahi mahinon ke sath **Key banayein** |
| Key aik offline computer par istemal ho chuki thi aur phir aap ne mansookh ki | Jo mahine jur chuke woh rehte hain; mansookhi se pehle offline istemal hui key wapas nahi li ja sakti |

### Keys aur aik computer wala install

Aik computer wale install mein paste ki gayi pehli sahi key us install ko aap ke record mein us ki dukaan se jor deti hai. Us ke baad us par sirf usi dukaan ki keys chalti hain. Jab dukaan ke computer par internet hota hai to woh aap ke server se rabta karta hai, is liye us ka aakhri istemal aur app ka version karobar console mein nazar aata hai. Is rabte ke liye dukaan ke computer par aik setting (SAAS_URL) chahiye, jo install karte waqt Operations runbook ke mutabiq lagti hai.

## 7. Karobar console

Karobar console control room ke **Karobar** tab se kholein, ya Super admin page se dark button **Karobar: fees, dukaanein, keys** ke zariye. Page, **Karobar**, mein chaar tabs hain: **Khulasa**, **Dukaanein**, **Adaigiyan** aur **Keys**. Har raqam aap ki qabool ki hui adaigiyon aur set kiye hue plans se nikalti hai; haath se kuch nahi likha jata.

### Khulasa: totals

![Karobar → Khulasa: mahana aamdani, wasool raqam, pending, aane wali aur guzri hui fees, istemal aur keys](shot:business-overview-1)

| Tile | Kya dikhata hai |
|---|---|
| **Mahana aamdani (MRR)** | Paid package (basic, pro, chain) wali un sab dukaanon ki mahana fees jin ka plan khatam nahi hua. Trial, khatam aur band dukaanein nahi gini jatin. Misaal: Rs. 1,500 wali 3 dukaanein aur chauthi band: Rs. 4,500. |
| **Fi dukaan ausat** | MRR ko paid package wali dukaanon ki ginti (sath likhi hai) se taqseem. Khatam aur band dukaanein us ginti mein hain, is liye ausat ko neeche le aati hain. |
| **Is mahine wasool** | Aap ki qabool ki hui fees, adaigi ke din ke hisaab se, is mahine ki 1 tareekh se; neeche **Pichla mahina** |
| **Kul wasool** | Shuru se ab tak qabool ki hui sab fees; **Dukaanein** = kitni alag dukaanon ne kabhi adaigi ki |
| **Pending (check karein)** | Batayi hui adaigiyan jo aap ne abhi qabool ya mustarad nahi kin; daba kar Adaigiyan kholein |
| **7 din mein aani hai** | Un dukaanon ki mahana fees jin ka plan agle 7 din mein khatam hota hai: jinhein abhi yaad dilana hai |
| **30 din mein aani hai** | Yahi agle 30 din ke liye, 7 din wali samet |
| **Tareekh guzar gayi** | Un dukaanon ki mahana fees jin ki aakhri tareekh guzar chuki (riayati ya band): woh paisa jo aap ko mil jana chahiye tha |
| **Abhi istemal mein** | Pichle 10 minute mein istemal hui online dukaanein aur pichle ghante mein rabta karne wale aik computer wale install; neeche **Aaj istemal hua** aur **Is hafte istemal hua** |
| **License keys** | Bani hui magar abhi istemal na hui keys; neeche **Istemal ho gayin** aur **Mansookh**; daba kar Keys kholein |

Aur neeche: **Mahina waar wasooli** (pichle 12 mahinon ka har mahine aik bar), **Kis zariye se** (har **Kis zariye ada kiya** lafz ki qabool shuda fees, maslan "Easypaisa 12 · Rs. 30,000"), **Package ke hisaab se** (har package ki dukaanein aur mahana aamdani) aur **Kaun istemal kar raha hai** (online aur offline dukaanein, aur har plan ki haalat mein dukaanon ki ginti).

![Khulasa, neeche wala hissa: mahina waar wasooli, kis zariye se, package ke hisaab se aur kaun istemal kar raha hai](shot:business-overview-3)

### Public pages par aane wale

Khulasa par **Public pages par aane wale** card batata hai ke kaun sa zariya log aap ki website par lata hai aur kaun sa dukaanein. **7 din**, **30 din** ya **90 din** dabayein. Teen tiles **Visits**, website se bheji gayi dukaan ki **Requests**, aur maalikon ki khud kholi hui **Dukaanen** dikhate hain. Un ke neeche **Kahan se aaye** ke har zariye (facebook, tiktok, whatsapp …) ki aik patti us ke visits, requests aur dukaanon ke sath, aur **Page ke hisaab se**: har public page kitni baar khula (landing page, har qisam ki dukaan ke pages aur do guides).

Kisi post ko us ke zariye ke neeche ginwane ke liye jo link aap post karein us ke aakhir mein ?utm_source= aur naam lagayein, maslan aap ki website ka address aur us ke baad /?utm_source=facebook. Is ke baghair visit us site ki qisam se gina jata hai jahan se aaya, ya "direct".

Misaal: 30 din mein facebook se 420 visits aur 9 requests, tiktok se 900 visits aur 2 requests. Facebook kam log lata hai magar zyada dukaanein.

> **Note:** Sirf din, page aur zariye ki ginti rakhi jati hai. Kisi aane wale ka address, phone, device ya cookie save nahi hota, aur aik shakhs do din aaye to do visits hain. Aap ke apne login, Android app aur aik computer wale install kabhi nahi gine jate. Figures ek andaza hain.

Console mein har jagah istemal honay wali plan ki haalatein:

| Haalat | Matlab |
|---|---|
| **Chal raha hai** | 7 din se zyada baqi |
| **Jald khatam** | 7 din ya kam baqi |
| **Khatam (mohlat)** | Khatam, magar abhi riayati dinon mein chal raha hai |
| **Band** | Riayati din khatam: sirf dekhna, adaigi aur backup |
| **Koi aakhri tareekh nahi** | Unlimited |
| **Trial** | Trial package par |

> **Mashwara:** **Koi aakhri tareekh nahi** ka bara number aksar yeh matlab rakhta hai ke dukaanein **Adaigi is tareekh tak** ke baghair kholi gayin. Super admin list mein un par jayein aur tay shuda tareekhein set karein.

### Dukaanein: har customer ki aik line

![Karobar → Dukaanein: online / offline aur plan ki haalat ke filters, band dukaanein sab se upar](shot:business-shops-1)

**Dukaanein** tab har customer ki list deta hai, band aur khatam hone wali dukaanein pehle. Har line mein mahana fees, package, haalat aur baqi ya guzre din, **Online (website / app)** ya **Offline (aik computer)** (hara nuqta matlab abhi istemal mein), **Kul ada kiya**, **Aakhri adaigi** aur us ka zariya, koi **Pending** raqam aur **Aakhri istemal** hota hai.

Search naam se dukaan dhoondta hai. Buttons ki pehli line is se filter karti hai ke dukaan kahan chalti hai; doosri (**Sab**, **Jald khatam**, **Khatam (mohlat)**, **Band**, **Chal raha hai**) plan ki haalat se.

![Riayati dinon wali dukaanein: "Khatam (mohlat) · 2 din upar · Kul ada kiya Rs. 0 · Aakhri istemal kabhi nahi"](shot:business-shops-2)

> **Mashwara:** Nayi dukaan ke sath "Aakhri istemal kabhi nahi" ka matlab hai maalik ko login mil gaya magar us ne abhi app nahi kholi. Usay call kar ke login mein madad karein; jo dukaan kabhi shuru hi na ho woh kabhi adaigi nahi karegi.

### Aik dukaan ki tafseel

**Dukaanein** tab mein koi dukaan dabayein. Us ki sheet khulti hai.

![Karobar console mein aik dukaan: fees, plan ki haalat, kul ada kiya, aakhri istemal, kahan chalta hai, yaad dehani ka button, adaigiyan aur keys](shot:admin-shop)

| Hissa | Kya dikhata ya karta hai |
|---|---|
| **Fees** | Mahana fees, neeche package |
| **Plan ki haalat** | Baqi din, ya guzre din, haalat ki chip ke sath; ∞ matlab koi aakhri tareekh nahi |
| **Kul ada kiya** | Is dukaan ki sab qabool shuda fees; × wala number kitni adaigiyan |
| **Aakhri istemal** | Is dukaan mein kisi ne aakhri baar app kab istemal ki (aik computer wale install ke liye, aakhri rabta kab hua) |
| **Version** | Sirf aik computer wale install ke liye: us computer ka bataya hua app version, taake pata chale update chahiye ya nahi |
| **Kahan chalta hai** | **Online (website / app)** ya **Offline (aik computer)** dabayein. Kisi dukaan par Windows version install karne ke baad isay khud set karein. |
| **WhatsApp par yaad dilayein** | Tayyar yaad dehani ke sath WhatsApp kholta hai: dukaan ka plan, kab khatam hota hai ya khatam ho gaya, fees, aur "Adaigi ke liye Mazeed → Software fees" |
| **Dukaanon ki fehrist mein kholein** | Super admin page par is dukaan ki sheet par le jata hai, plan badalne, adaigi lene ya password rakhne ke liye |
| **Login card** | Dukaan ka login card print karne ya bhejne ke liye (chapter 10) |
| **Renewal ka bill** | Dukaan ki agli fee ka bill print karne ya bhejne ke liye (chapter 10); sirf us dukaan ke liye jis ke plan ki aakhri tareekh ho |
| **Adaigiyan** | Is dukaan ki har batayi ya aap ki darj ki hui fees, zariye, tareekh, mahine, raseed aur haalat ke sath |
| **License keys** | Is dukaan ki keys, **Key banayein** ke sath |

### Adaigiyan: har fees aik list mein

![Karobar → Adaigiyan: zariye aur haalat ke filters, wasool total aur CSV download](shot:business-payments-1)

**Adaigiyan** tab har dukaan ki har fees ki list deta hai, nayi sab se upar: dukaan, zariya, adaigi ki tareekh, mahine ("1m"), hawala, raseed number, raqam aur haalat (**Pending**, **Wasool** ya **Radd**).

- Dukaan ke naam, transaction ID ya raseed number se **Dhoondein**, maslan SUB-0007.
- Zariye se filter karein (**Tamam zariye**, phir har zariye ka aik button) aur haalat se.
- **Wasool (dikhayi gayi)** filter shuda list mein sirf wasool adaigiyan jorta hai.
- **CSV download** filter shuda list ko spreadsheet file (software-fees.csv) mein save karta hai, aap ke accountant ke liye.
- **Wasool** adaigi par us ka raseed number **A4** aur **80 mm** buttons ke sath hota hai, kisi bhi waqt raseed print karne ya dobara bhejne ke liye.

**Keys** tab ki wazahat chapter 6 mein hai.

## 8. Dukaan ki madad

### Dukaan ka koi banda password bhool gaya

Login screen par koi bhi **Password bhool gaye?** daba kar apna mobile number likh sakta hai. **Dukaan ke maalik** ki request aap ke paas aati hai, WhatsApp par aur Super admin page par **Password ki requests** ke neeche. **Staff member** ki request us ki apni dukaan ke maalik ke paas jati hai (jo Mazeed → Staff mein reset karta hai); yeh aap ki list mein bhi us ke role ke sath nazar aati hai, agar maalik madad maange.

Har password request mein banday ka poora naam aur dukaan, us ka number aur tareekh hoti hai, aur neeche wali line mein **Password rakhein** aur aik tick (chapter 3 mein aik nazar aati hai).

1. **Password ki requests** mein banday ki line par **Password rakhein** dabayein.
2. Dukaan ki sheet aik line **Naya password baraye** aur banday ke naam, number aur role ke sath khulti hai.
3. Naya password likhein (kam az kam 6 huroof, maslan ms5521) aur **Mehfooz karein** dabayein.
4. Aik hara box kehta hai **Password badal gaya. Malik ko bhejein:** number aur password ke sath. **WhatsApp par bhejein** dabayein.

Purana password foran chalna band ho jata hai aur request khud band ho jati hai. **Is ki bajaye owner ka** staff member se maalik par badal deta hai. Jab koi maalik app istemal kiye baghair aap ko call kare to **Customers ki dukaanein** se us ki dukaan kholein aur qadam 3 se shuru karein.

> **Zaroori:** Password badalne se pehle yaqeen kar lein ke request waqai usi banday ki hai. Dukaan ke registered number par wapas call karein. Naya password kabhi us number ke ilawa kisi aur number par na bhejein jis se woh banda login karta hai.

Request line par tick usay kuch badle baghair mukammal mark karta hai, maslan jab banday ko password yaad aa gaya.

### Naya jaldi PIN, aur dukaan ki password / PIN history

Dukaan ki sheet mein, owner ke password ke neeche, **Naya quick PIN** se owner (ya **Set password** se chune gaye staff) ka 4–6 hindson ka PIN lagta hai. Likhein, **Save** dabayein, aur hare dabbe wala PIN us bande ko batayein.

Us ke neeche **Password / PIN history** mein us dukaan ki har password ya PIN tabdeeli hai: kis ki, kis ne, kab aur kis device se. Aap ki tabdeeli dukaan ko "software support ne" ke naam se dikhti hai, aap ke naam ke baghair.

> **Zaroori:** Aap kisi ka password ya PIN nahi dekh sakte, na dukaan dekh sakti hai. Yeh sirf ek-tarfa taale ki shakal mein rakhe jate hain. Agar dukandar poochhe "mera password kya tha?", jawab hamesha naya password hai.

### Dukaan ka maalik security PIN bhool gaya

Security PIN maalik ka apna taala hai munafa, cost, khata, reports, downloads aur Settings par. Jab woh isay bhool jaye to PIN ke box mein "PIN bhool gaye?" dabata hai, aur us ki request Super admin page par **Security PIN reset** ke neeche aa jati hai, us ke naam, dukaan, number aur waqt ke sath.

1. Sirf screen dekh kar manzoor na karein. Maalik ko us number par call ya WhatsApp karein jo aap ke record mein hai aur yaqeen kar lein ke waqai wahi maang raha hai.
2. Us ki line par **Manzoor** dabayein. Aik dabba 8 hindson ka code bare numbers mein dikhata hai, sirf isi waqt, sath **Ek baar, 30 minute tak kaam karta hai.**
3. Code usay khud, call ya WhatsApp par, batayein aur **Main ne bata diya** dabayein.
4. Woh app mein code aur apna naya PIN likhta hai. Us ke baad code kaam nahi karta.

Agar aap yaqeen na kar sakein ke kaun maang raha hai to **Na-manzoor** dabayein. Aap kabhi kisi ka PIN nahi dekhte na lagate; aap sirf maalik ko naya PIN lagane ki ijazat dete hain. Har request, manzoori aur na-manzoori us dukaan ke activity log mein likhi jati hai.

Misaal: Phone City ka maalik reset maangta hai. Aap usay us ke registered number par call karte hain, woh tasdeeq karta hai, aap **Manzoor** dabate hain aur usay code 48210377 parh kar sunate hain.

### Login number theek karna

Jab dukaan ghalat mobile number ke sath khul gayi ho to us ki sheet kholein aur **Login number badlein** tak scroll karein. **Mojooda login number** abhi wala dikhata hai.

1. Sahi number **Naya login number** mein likhein.
2. **Mehfooz karein** dabayein.
3. Hara dabba kehta hai **Login number badal gaya. Password wohi hai.** Usay batane ke liye **WhatsApp par bhejein** dabayein.

Sirf number badalta hai: password, PIN, dukaan aur us ka saara data waise hi rehta hai. Jo number koi aur login pehle se istemal kar raha ho woh qabool nahi hota. Staff member ka number badalne ke liye pehle us ki password request kholein (**Password rakhein**), taake sheet us par ho; phir number badlein. Har tabdeeli audit log mein likhi jati hai. Yeh kabhi password dekhne ya lagane ka raasta nahi.

Misaal: dukaan 0300 1234567 ki jagah 0300 1234576 se khul gayi. 03001234567 likhein aur save karein; maalik isi aur apne purane password se login karta hai.

### Dukaan ke andar dekhna

Jab maalik kahe "aik sale gum hai" ya "mera khata ghalat lag raha hai", to aap us ki dukaan apni aankhon se dekh sakte hain.

1. **Customers ki dukaanein** mein us ki dukaan dabayein.
2. **Ye dukaan kholein** dabayein.

Ab app us ki dukaan aise dikhati hai jaise aap us ke andar hon: us ki home screen, stock, khata aur sales. Aap ka aana us dukaan ke activity log mein likha jata hai, is liye maalik hamesha dekh sakta hai ke aap aaye the. Wapas jaane ke liye **Mazeed → Super admin** dabayein.

> **Zaroori:** Dekhein, badlein nahi. Dukaan ke andar rehte hue aap jo bhi likhein woh asli hai aur us dukaan ke hisaab mein aap ke naam se save hota hai. Agar kuch theek karna hai to maalik ko rehnumai dein, ya sirf us ki ijazat se khud theek karein.

### Band dukaan

Dukaan tab band hoti (rukti) hai jab us ke riayati din khatam ho jayein aur koi adaigi qabool na hui ho. Usay poori screen ka notice nazar aata hai jis mein aap ke adaigi ke accounts **Copy** buttons ke sath, Call aur WhatsApp buttons, aur fee waqt par dene ki wajah hoti hai; late fee chapter 4 ke mutabiq jurti hai. Woh phir bhi login kar ke sab kuch dekh sakti hai, **Mazeed → Software fees** se aap ko adaigi kar sakti hai, aur **Mera data backup karein** se apni sab lists download kar sakti hai. Renew hone tak woh na bech sakti hai, na khareed sakti hai, na kuch badal sakti hai. Kabhi kuch delete nahi hota; jis din renew ho, sab kuch bilkul pehle ki tarah dobara chalne lagta hai.

Dukaan kholne ke liye **Customers ki dukaanein** mein us ki sheet par in mein se aik kaam karein:

| Soorat | Kya karein |
|---|---|
| Us ne adaigi ki aur bataya | **Software fees** card mein qabool karein |
| Us ne aap ko cash diya ya aap ne transfer dekha | **Adaigi darj karein** |
| Woh kuch din mein dene ka wada karta hai aur aap ko bharosa hai | **Is dukaan ke riayati din** barhayein, maslan 15, aur **Mehfooz karein** |
| Aik computer wali dukaan jahan internet nahi | Adaigi darj karein, phir **Renewal code** bhejein |
| Aap ki apni ya kisi dost ki dukaan | **Unlimited** |

Save karte hi dukaan khul jati hai; maalik ko sirf app refresh karni hoti hai.

> **Note:** Dukaan ke phone ya computer ki tareekh badalne se yaad dehaniyon ya band hone se bacha nahi ja sakta. App sab se taza asli waqt yaad rakhti hai jo us ne dekha, aur ghari peeche karne par khabardar karti hai.

Agar koi dukaan bas adaigi band kar de to aap ko kuch nahi karna: woh khud yaad dehaniyon, riayati dinon aur band hone se guzarti hai. Agar maalik mahinon baad wapas aaye to us ki adaigi darj karein aur woh apne purane stock aur khate ke sath kaam jari rakhta hai.

### Customer ko freeze karna

Kuch dukaandar account le kar istemal nahi karte, ya jawab nahi dete. Aise account ko us waqt tak rokne ke liye jab tak dukaandar rabta na kare, usay freeze karein. Yeh delete se halka hai: customer aap ki list, figures aur raat ke kaamon mein rehta hai.

1. Dukaan ki sheet kholein. Freeze card sab se upar hai.
2. **Yeh account freeze karein** dabayein. Aik dabba batata hai ke jab tak aap dobara na kholein is dukaan ka koi shakhs login nahi kar sakega.
3. **Wajah (sirf aap dekhte hain)**: maslan "2 hafte se jawab nahi de raha". Yeh ikhtiyari hai.
4. **Freeze karein** dabayein.

Usi waqt maalik aur har staff member logout ho jate hain aur login nahi kar sakte; unhein nazar aata hai: "Yeh account rok diya gaya hai. Software provider se rabta karein." Dukaan ki koi cheez delete, gaib ya tabdeel nahi hoti, aur aap phir bhi **Ye dukaan kholein** se andar dekh sakte hain. Line par neeli **Frozen** chip lag jati hai, aur **Frozen** filter sab dikhata hai.

Dobara kholne ke liye sheet kholein: card kehta hai **Yeh account frozen hai**, **Freeze hua** aur aap ki wajah ke sath. Agar plan ki aakhri tareekh hai to **Jitne din frozen raha woh wapas dein (plan ki aakhri tareekh aage karein)** par tick rehne dein taake woh din us ke plan mein jur jayein. **Account dobara kholein** dabayein; woh foran login kar sakta hai.

> **Note:** Aap ki apni dukaan kabhi freeze nahi hoti, aur Deleted wale customer ko pehle wapis laana hota hai. Freeze karne se dukaandar ko koi paighaam nahi jata, aur us ki fees ki yaad dehaniyan nahi rukti; usay khud batayein. Frozen customer par late fee kabhi nahi lagti.

### Customer delete karna

Jab koi customer dukaan band kar de ya hamesha ke liye chala jaye to aap use delete kar sakte hain. Kuch mitaya nahi jata; woh sirf **Deleted** mein chala jata hai.

1. **Customers ki dukaanein** mein us ki dukaan kholein aur sheet ke aakhir mein **Yeh customer delete karein** tak jayein.
2. **Dukaan delete karein** dabayein.
3. Dukaan ka naam bilkul waisa likhein jaisa dikh raha hai (chhote bare huroof se farq nahi parta), aur chahein to **Wajah** jo sirf aap dekhein ge.
4. **Delete karein** dabayein.

Usi waqt dukaan aur us ki sab branches band ho jati hain: maalik aur staff login nahi kar sakte (unhein "Yeh dukaan band kar di gayi hai. Support se rabta karein." nazar aata hai), aur dukaan aap ki list, karobar ke figures aur raat ke messages se hat jati hai. Us ke bill, khata, phone aur history sab waise hi mehfooz rehte hain.

Use dobara dhoondne ke liye list ke upar **Deleted** filter dabayein. Us ki dukaan kholein aur **Wapis laayen** dabayein: woh foran login kar sakta hai aur bilkul pehle ki tarah kaam jari rakhta hai.

> **Note:** Aap ki apni dukaan kabhi delete nahi hoti. Aik computer wali dukaan apne computer par chalti rehti hai; delete se woh sirf aap ki cloud list se chhupti hai. Maalik ka mobile number delete shuda dukaan ke sath rehta hai, is liye agar woh wapis aaye to nayi dukaan kholne ke bajaye purani wapis laayen.

### Customer ka data: poora backup, saaf karna, hamesha ke liye delete

Har dukaan ki sheet ke aakhir ke qareeb **Is customer ka data** batata hai ke us mein kitni rows hain ("Entries: … rows · kul: … rows") aur teen kaam deta hai jo sirf aap kar sakte hain.

| Button | Kya karta hai |
|---|---|
| **Poora backup download karein** | Is customer ki har row aik zip file mein save karta hai (JSON, aur Excel ke liye CSV). Kuch nahi badalta. Password, PIN aur FBR token is mein kabhi nahi hote. |
| **Entries saaf karein…** | Har bill, sara stock, log, khata aur raqam ki entries hamesha ke liye hata deta hai. Dukaan, us ke login, settings, brand aur model ki lists, cash accounts aur fee ka record rehte hain, is liye woh usi login ke sath khaali shuru hoti hai. |
| **Hamesha ke liye delete karein…** | Customer ko mukammal hata deta hai: har entry, khud dukaan aur us ke login. Sirf us customer ke liye jo pehle se **Deleted** mein ho; kisi aur ke liye card kehta hai **Kisi customer ko hamesha ke liye delete karne ke liye pehle use Deleted mein dalein.** |

Saaf karna aur hamesha ke liye delete, kuch hone se pehle aap se zyada poochte hain:

1. Surkh dabba batata hai ke kya jayega aur kitni rows; **Kya kya hatega, table ke hisaab se** poori list kholta hai. Hamesha ke liye delete mein yeh bhi batata hai ke kitni qabool shuda fees ki adaigiyan sath jayengi aur aap ki aamdani ke figures se nikal jayengi.
2. **Dukaan ka naam likhein**, bilkul waisa jaisa dikh raha hai (bare chhote huroof se farq nahi parta).
3. **Kyun? (likhna zaroori hai)**: kam az kam teen huroof ki wajah. Surkh button tab tak grey rehta hai jab tak naam, wajah aur tick teeno na hon.
4. **Main samajhta hun ke ye app se wapas nahi ho sakta** par tick lagayein.
5. **Entries saaf karein** ya **Hamesha ke liye delete** dabayein.

Kuch hatane se pehle server customer ki apni poori copy rakh leta hai. Jawab kehta hai **Ho gaya: N rows hata di gayin. Pehle li gayi poori copy server par mehfooz hai.**, sath **Wo copy download karein**. Har saaf kiya aur hamesha ke liye delete kiya gaya customer **Deleted** filter ke neeche **Saaf kiye gaye aur hamesha ke liye delete shuda** mein rehta hai, har line apni tareekh, wajah aur download wali copy ke sath.

Misaal: aik dukaan ne test bills ke sath software aazmaya aur ab saaf shuruat chahti hai. **Entries saaf karein…** dabayein, us ka naam likhein, wajah "test entries", tick lagayein aur pakka karein. Us ka maalik pehle ki tarah login kar ke khaali dukaan paata hai.

> **Zaroori:** Koi button copy ko wapis software mein nahi daalta. Data wapis daalna server par developer ka kaam hai. Aap ki apni dukaan ka data yahan se kabhi saaf ya delete nahi ho sakta. Dukaan ki tasveerein aur doosri upload ki hui files server par aik taraf rakh di jati hain, kabhi delete nahi hotin.

## 9. Dukaan ko bhejne ke link

Super admin page par **Dukaan ko bhejne ke link** card mein woh har tareeqa hai jis se dukaan software le sakti hai. Har line apna address aur teen buttons dikhati hai: **Download** (ya web ke liye **Kholein**), **WhatsApp**, jo tayyar line aur link ke sath WhatsApp kholta hai, aur **Copy**, jo **Link copy ho gaya** kehta hai.

| Line | Address | Kya hai |
|---|---|---|
| **Web** | Aap ki website ka address | Computer ya phone ke kisi bhi browser mein khulta hai. Internet chahiye. |
| **Android app** | Aap ki website ka address aur us ke baad /app.apk | Android phone par install hoti hai. Internet chahiye. Hamesha taza tareen app. |
| **Windows computer, internet ke baghair** | Aap ki website ka address aur us ke baad /MobileShop-Setup.exe | Aik computer wala install: data usi aik computer mein rakhta hai aur renewal key se barhta hai (chapter 6) |
| **Android app, internet ke baghair (trial)** | Aap ki website ka address aur us ke baad /offline.apk | Aik Android phone par internet ke baghair chalti hai; data usi phone mein rehta hai |

Neeche **Teeno WhatsApp par** web, Android aur Windows ke links aik paighaam mein bhejta hai, aur **Teeno share karein** aap ke phone ka share menu kholta hai (jahan na ho wahan paighaam copy kar deta hai). Android aur Windows ke links hamesha naya tareen version dete hain, is liye wahi links har dukaan ke liye chalte hain, aaj bhi aur har update ke baad bhi.

Agar kisi release mein Android ya Windows ki file na ban saki ho to us ki line kehti hai **Pichhli release mein yeh file nahi bani. Agli release ke baad link chalega.** Website khud is se kabhi nahi rukti.

**Offline Android app abhi trial hai.** Yeh aam Android app se alag aik doosri app hai, aur "teeno" wale paighaam mein kabhi shamil nahi: yeh dukaan ko sirf tab jati hai jab aap us ke apne buttons dabayein. Kisi dukaan ko dene se pehle apne phone par aazma lein.

Nayi dukaan kholte waqt jo login paighaam aap bhejte hain (chapter 3) us mein web ka address aur Android link pehle se hota hai.

> **Mashwara:** Pehli baar Android keh sakta hai ke app "unknown source" se hai. Maalik ko kahein **Settings** dabaye, WhatsApp ya browser se install ki ijazat de, aur wapas aaye. Yeh sirf aik baar hota hai.

> **Note:** Web aur aam Android app mein data aik hi hai. Windows program aur offline Android app apna data usi aik device par rakhte hain.

## 10. Dukaan ko bheje jane wale kaghaz, aur aap ki profile

Kisi bhi dukaan ke liye us ki sheet se (Super admin page par, aur Karobar → Dukaanein mein) do kaghaz ban sakte hain: **Renewal ka bill** aur **Login card**. Dono aik hi tarah chalte hain:

- Zubaan dukaan ki apni zubaan se shuru hoti hai; badalne ke liye **English**, **اردو** ya **Roman Urdu** dabayein.
- **A4** printer ya PDF ke liye page kholta hai; **80 mm** thermal printer ke liye slip kholta hai.
- **PDF share karein** PDF bana kar aap ke phone ka share menu kholta hai: file khud bhejne ke liye maalik ki WhatsApp chat chunein.
- **WhatsApp** maalik ke sath chat kholta hai jis mein kaghaz ke alfaaz tayyar hote hain; aap send dabate hain. WhatsApp link se file nahi le ja sakta, isi liye PDF **PDF share karein** se jati hai.

Kuch save nahi hota aur aap ke dabaye baghair kuch nahi jata. Dono kaghazon par aap ki company ka naam, logo aur rabte ki lines **Meri profile** se aati hain (neeche).

### Renewal ka bill

**Renewal ka bill** dikhata hai ke dukaan apna package jari rakhne ke liye kya ada karegi: dukaan, us ka pata, maalik aur us ka number, package, baqi din aur raqam, aap ke naam aur rabte ki lines, aap ke adaigi ke accounts aur dukaan ke fees page ka address ke sath. Yeh sirf us dukaan ke liye nazar aata hai jis ke plan ki aakhri tareekh ho.

Chunein ke bill mein kaun sa hissa ho:

| Button | Bill mein kya hota hai |
|---|---|
| **Pichli + maujooda** | Pichli muddaton ki ada na hui fee, har muddat apni alag line mein apne FEE number aur tareekhon ke sath, late fee, aur aane wali muddat apni tareekhon ke sath |
| **Sirf pichli baqi** | Sirf pichli ada na hui fee aur late fee. Agar koi na ho to nahi banta. |
| **Sirf maujooda** | Sirf aane wali muddat; pichli ada na hui fee tanbeeh mein likhi jati hai, jori nahi jati |

Aane wali muddat ke liye **1 mahina**, **3 mahine**, **6 mahine** ya **1 saal** chunein. Raqam wahi hai jo dukaan apne fees page par dekhti hai, is liye us ki tay shuda fee, khaas qeemat, chalti sale aur saalana riayat pehle se shamil hain. Trial package wali dukaan ne abhi koi package nahi chuna, is liye usay har package ki mahana qeemat milti hai aur koi total nahi.

Lines ke upar, aur WhatsApp ke alfaaz mein, bill woh tanbeeh deta hai jo dukaan ko nahi bhoolni: pichli fee ada nahi hui, software ruka hua hai, late fee har din barh rahi hai, aur late fee ke baghair adaigi ka aakhri din.

> **Zaroori:** Pichla mahina baqi tab hi dikhta hai jab aap ne usay **Udhaar par package barhayein** se diya ho (chapter 5). **+1 mahina** se diya gaya mahina baqi raqam ka koi record nahi chhorta, aur bill kabhi koi muddat ya raqam khud nahi banata.

Misaal: Bilal Mobiles pro par hai, 7 din baqi hain aur pichle mahine ki adaigi nahi ki, jo aap ne **Udhaar par package barhayein** se diya tha. Us ki dukaan kholein, **Pichli + maujooda** aur **1 mahina** dabayein, phir **PDF share karein** aur Bilal ko bhej dein. Usay pichle mahine ki fee aur aane wala mahina, har aik apni tareekhon ke sath, aur aik total nazar aata hai.

### Login card

**Login card** visiting card jaisa page hai us dukaandar ke liye jis ne phone ya laptop badal liya: saamne us ki dukaan, us ka naam, woh number jis se woh login karta hai, web ka address aur Android app ka link; peeche aap ki services aur rabte ki lines. Kisi bhi waqt bhejein.

Card par password kabhi nahi hota: usay koi nahi dekh sakta. Agar woh bhool gaya hai to dukaan ki sheet mein naya laga kar (chapter 8) woh bhejein.

Misaal: Bilal ne naya phone liya aur poochta hai login kaise kare. Us ki dukaan kholein, login card par **PDF share karein** dabayein aur usay bhej dein. Woh address kholta hai, apna number aur apna password likhta hai.

### Meri profile

Control room ka **Meri profile** tab aap ki apni tafseel rakhta hai, jo renewal ke bill aur login card par chhapti hai. Mukammal hone par neeche **Mehfooz karein** dabayein.

| Hissa | Aap kya bharte hain |
|---|---|
| **Company** | Logo, **Company ka naam**, **Tagline**, **Email**, **Phone**, **WhatsApp (agar doosra number ho)**, **Pata** aur **Websites, har line mein ek** |
| **Aap** | **Aap ka naam**, **Aap ka ohda**, **Aap ka number** aur **Aap ki email**: woh shakhs jis se dukaandar baat karta hai, bharein to rabte ki lines ke sath chhapta hai |
| **Services** | Aap ki company kya karti hai, har line mein ek, zyada se zyada aath, **English mein**, **Urdu mein** aur **Roman Urdu mein** |

**Logo**: **Logo upload karein** dabayein aur 600 KB se kam ki PNG, JPG ya WEBP tasveer chunein (SVG nahi); bari tasveer khud chhoti ho jati hai. Logo na ho to bana hua nishan chhapta hai.

Jo line aap khaali chhorein wahan pehle se likhi hui rehti hai, is liye koi kaghaz naam, email, number aur websites ke baghair nahi nikalta. Kisi aik zubaan ki likhi services sirf usi zubaan ki pehle se bani fehrist ki jagah leti hain.

Misaal: aap apni company ka naam, us ki email aur teen websites likhte hain. Agla bill jo aap Bilal Mobiles ko bhejte hain bilkul yahi dikhata hai.

> **Note:** Profile sirf un kaghazon par chhapti hai jo aap dukaanon ko bhejte hain. Aap ka apna login naam, number aur password wahin badalte hain jahan hamesha badalte the.

## 11. Poore software ka backup

Super admin page par **Poore software ka backup** card har dukaan ke data ke backups aik sath dikhata hai.

- Har raat server tamam dukaanon ka database backup banata hai, sath tasveerein aur files, aur aik locked copy server se bahar bhejta hai.
- Card **Database ka aakhri backup:** tareekh aur kitne ghante pehle ke sath dikhata hai.
- Agar pichhle ek din mein koi backup nahi bana to surkh line batati hai. Raat wala kaam nahi chala: abhi ek le lein aur server check karwayein.
- Sab se naya **Database (tamam dukaanein)** aur **Tasveerein aur files** apni tareekh aur size ke sath, har aik ka **Download** button. **Purani backups** har pichli raat ki aik line kholta hai.
- **Abhi backup lein aur download karein** taza database backup le kar aap ke device par save karta hai. Yeh sirf database hai; tasveerein raat wali file mein hain.

Purani files khud hat jati hain: database 14 raaton ka, tasveerein aakhri 3 raaton ki, aur server se bahar wali locked copy 30 din rehti hai.

> **Zaroori:** In files mein har dukaan ka data hai. Inhein mehfooz aur private jagah rakhein. Har download audit log mein likha jata hai. Backup wapis daalna server par developer ka kaam hai, is page se kabhi nahi.

Misaal: server ka kiraya khatam hone se pehle **Abhi backup lein aur download karein** dabayein aur file apne computer aur aik aur mehfooz jagah rakhein.

## 12. Aap ka rozana ka kaam

| Kab | Kya karein | Kahan |
|---|---|---|
| Har roz | Har intezar karti adaigi ("N check karni hain") apne wallet ya bank app se milayein; qabool ya mustarad karein | Super admin → **Software fees** card |
| Har roz | **Website se dukaan ki requests**, **Security PIN reset** aur **Password ki requests** ka jawab dein | Super admin page, upar |
| Har roz | Har **Maalik ne khud kholi** dukaan ko call kar ke shuru karne mein madad karein | Super admin list |
| Har roz | Haath se mile har cash ya transfer ke liye **Adaigi darj karein** | Dukaan ki sheet |
| Har roz | Dekhein ke **Poore software ka backup** card par pichli raat ka backup hai | Super admin page |
| Har hafte | Har **Jald khatam** dukaan ko **WhatsApp par yaad dilayein** ya **Renewal ka bill** bhejein; **Khatam (mohlat)** aur **Band** dukaanon ko call karein | Karobar → Dukaanein |
| Har hafte | **Aakhri istemal kabhi nahi** wali dukaanon ko, jin ki keys abhi **Istemal nahi hui**, aur **Frozen** customers ko call karein | Karobar → Dukaanein aur Keys; **Frozen** filter |
| Har mahine | **Is mahine wasool** ko apni statements se milayein; accountant ke liye wasool adaigiyon ka **CSV download** | Karobar → Khulasa aur Adaigiyan |
| Har mahine | **Public pages par aane wale** dekhein ke kaun sa zariya dukaanein lata hai | Karobar → Khulasa |
| Har mahine | **Koi aakhri tareekh nahi** wali jo dukaanein adaigi karni chahiyein un ki **Adaigi is tareekh tak** set karein; purane **Version** wale aik computer installs ke update ka plan banayein; server se bahar rakhne ke liye aik backup download karein | Super admin list; Karobar → Dukaanein; backup card |
| Jab badle | Naya bank account, wallet, support number, yaad dehani ka waqt ya late fee | **Billing settings**, **Adaigi ke accounts** |
| Jab badle | List qeematein, sale, trial ke din | **Website ki qeematein** |
| Jab badle | Aap ki company ka naam, logo, numbers ya services | **Meri profile** |

> **Mashwara:** Adaigiyan jaldi qabool karein. Intezar karti adaigi dukaan ki **Adaigi is tareekh tak** aage nahi karti, is liye riayati dinon ke aakhir mein khari dukaan band ho sakti hai jab tak aap ne check nahi kiya.

## 13. Aam sawalat

### Dukaan ne adaigi kar di magar abhi bhi band hai. Kyun?

Us ki adaigi aap ka intezar kar rahi hai. **Software fees** card mein us ki adaigi dhoondein aur **Wasool** dabayein. Agar us ne cash diya ya aap ko report nahi milti to us ki sheet mein **Adaigi darj karein** istemal karein. Agar woh aik computer wale install par hai to adaigi darj kar ke usay **Renewal code** bhejein.

### Main ne ghalti se adaigi qabool kar di.

Raseed aur history rehti hai, kyunke paison ka record kabhi delete nahi hota. Dukaan ki sheet kholein aur **Adaigi is tareekh tak** wapas sahi tareekh par karein, phir **Plan save karein**. Jo hua woh **Note (sirf aap dekhte hain)** mein likh dein.

### Dukaan basic se pro par jana chahti hai.

Us ki sheet kholein, **pro** dabayein, **Mahana fees (Rs)** badlein, aur **Plan save karein** dabayein. Agar **Is dukaan ke modules** ke neeche **Plan ke mutabiq** par tick hai to naye hisse khud on ho jate hain. Agar dukaan apne fees page par pro ki adaigi kare to us adaigi ko qabool karna yeh sab aap ke liye kar deta hai (chapter 5).

### Dukaan ne abhi mahina maanga aur agle hafte degi. Bill par kaise dikhe?

**Package abhi, fee baad mein** card ka **Udhaar par package barhayein** istemal karein (chapter 5), **+1 mahina** button nahi. Sirf tab mahina hisaab mein ada na hui fee ke taur par darj hota hai, aur renewal ka bill usay baqi dikha sakta hai.

### Dukaandar kehta hai login nahi hota aur "Yeh account rok diya gaya hai" nazar aata hai.

Aap ne us ka account freeze kiya hai. Us se baat karein, phir us ki sheet khol kar **Account dobara kholein** dabayein (chapter 8).

### Dukaandar ne phone badla aur login ki tafseel kho gayi.

Us ki dukaan ki sheet se usay **Login card** bhejein (chapter 10). Agar password bhi bhool gaya hai to pehle naya lagayein (chapter 8).

### Kya main sab ke liye late fee band kar sakta hoon?

Haan. **Billing settings** mein **Mohlat ke baad late fee** aur **Har late din ka jurmana** 0 kar ke **Mehfooz karein** dabayein. Jo late fee pehle lag chuki woh ada na hui fee ke taur par rehti hai.

### List mein "trial · Unlimited" ka kya matlab hai?

Dukaan trial par hai aur us ki koi aakhri tareekh nahi, is liye usay kabhi yaad dehani nahi aayegi aur woh kabhi band nahi hogi. Agar trial khatam hona chahiye to **Adaigi is tareekh tak** set karein.

### Main ne ghalat mahinon ki key bana di.

Agar woh abhi **Istemal nahi hui** to wajah ke sath **Key mansookh karein** dabayein aur nayi banayein. Agar woh **Istemal ho gayi** to is ki jagah dukaan ki sheet par **Adaigi is tareekh tak** theek karein.

### Aik computer wali dukaan "Aakhri istemal kabhi nahi" dikhati hai halanke woh roz kaam karti hai.

Aik computer wala install aap ko sirf tab report karta hai jab us computer par internet ho aur us ki rabte wali setting lagi ho. Dukaan par internet check karein, aur jis ne install kiya us se Operations runbook wali setting check karwayein. Dono soorton mein dukaan ka kaam mutasir nahi hota.

### Kya main OOP Solutions mein kisi aur ko super-admin access de sakta hoon?

Haan, magar sirf server ke zariye: un ka mobile number super-admin list mein shamil kiya jata hai, jaisa Operations runbook mein likha hai. Yeh sirf unhein dein jin par aap har dukaan ke data aur apni aamdani ke figures ke maamle mein bharosa karte hain.
