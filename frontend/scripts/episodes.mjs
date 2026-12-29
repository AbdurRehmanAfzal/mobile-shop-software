// The YouTube tutorial episodes (owner 2026-12-24: Roman Urdu on screen, voice only; docs/47).
// One place for each episode: its title, description words, chapters and, step by step, what the
// screen does, the caption on it and the line the owner says. Two scripts read it:
//   scripts/episode-videos.mjs  records the screen (and writes the cue sheet with real times)
//   scripts/episode-script.mjs  writes docs/48-YOUTUBE-SEASON-1.md (the scripts to read and record)
// A step's `do` only names what a shopkeeper would tap; a button that is not on the screen is
// skipped and listed on the cue sheet, so a changed screen never breaks a recording silently.
// Words are a shopkeeper's, never accounting terms; nothing is promised that the screen does not do
// (no FBR, no offline Android app, no "guarantee" a phone is not stolen).

// how long a line takes to say, slowly (about 2.3 words a second)
export const speakMs = (say) => Math.max(2500, say.trim().split(/\s+/).length * 430)

// a valid 15-digit IMEI (Luhn) that looks real and is not one
const imei = (n) => {
  const body = `35410${String(77_000_000 + n * 1373).padStart(9, '0')}`
  let sum = 0
  for (let i = 0; i < 14; i++) { let d = Number(body[i]); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9 } sum += d }
  return body + ((10 - (sum % 10)) % 10)
}
const IMEI = { a15: imei(1), dealer: imei(2), used: imei(3) }

// the same description lines on every episode (docs/46)
export const DESCRIPTION = [
  'Mobile Shop software — mobile, laptop aur accessories dukaan ke liye. Urdu / Roman Urdu / English.',
  'Free trial: https://mobileshop.oopsolutions.com/welcome?utm_source=youtube',
  'WhatsApp: 0334 1500888',
]

// pick a phone of the list by its name
const phoneBtn = (v, re) => v.page.locator('main button').filter({ hasText: re }).first()
// a device's brand → model in the add-phone sheet
async function pickModel(v, brand, search, model) {
  await v.click(v.page.getByRole('button', { name: brand, exact: true }), `brand ${brand}`)
  await v.type(v.page.getByPlaceholder(v.R('Search', { exact: true })).last(), search, 'model search')
  await v.click(v.page.getByRole('button', { name: model }), `model ${search}`)
}

export const EPISODES = [
  // ───────────────────────────────────────────────────────────────── 1
  {
    no: 1, shop: 'empty',
    title: 'Mobile Shop Software in Urdu — Pehla Din: Dukaan Banayein, Stock Dalein, Pehli Sale (Free Trial)',
    card: 'Pehla din', sub: 'Dukaan banayein, pehla phone stock mein, pehli sale aur bill',
    length: '5–6 min',
    thumb: '"Pehla din software par" · the home screen with today\'s figures',
    tags: 'mobile shop software, mobile shop software in urdu, mobile shop software pakistan, shop software free trial, IMEI stock software, mobile shop billing software, dukaan software, POS pakistan',
    next: 'Agli video: naya stock dealer se, udhaar par, aur barcode sticker.',
    chapters: [
      { title: 'Yeh video kis ke liye hai', steps: [
        { cap: 'Register aur Excel chhorein — hisaab software par',
          say: 'Assalam-o-Alaikum. Agar aap ki mobile ki dukaan hai aur hisaab abhi register ya Excel mein hai, to yeh video aap ke liye hai. Agle paanch minute mein hum nayi dukaan software par banayenge, ek phone stock mein dalenge, use bechenge aur bill nikalenge.' },
      ] },
      { title: 'Dukaan banana (free trial)', steps: [
        { cap: 'Dukaan ka naam aur apna naam',
          say: 'Website kholein, link description mein hai. Apni dukaan kholne ka button dabayein. Pehle dukaan ka naam, phir apna naam.',
          do: async (v) => { await v.type(v.label('Shop name', { exact: true }), 'Al-Madina Mobiles', 'shop name'); await v.type(v.label('Your name'), 'Ahmed Khan', 'owner name') } },
        { cap: 'Shehar, mobile number aur password',
          say: 'Shehar, apna mobile number aur ek password. Yehi number aur password har dafa login mein lagenge.',
          do: async (v) => { await v.type(v.label('City'), 'Lahore', 'city'); await v.type(v.label('Mobile number'), v.phone, 'phone'); await v.type(v.label('Password'), v.pass, 'password') } },
        { cap: 'Dukaan tayyar — free trial shuru',
          say: 'Button dabayein, dukaan tayyar. Free trial shuru ho gaya, abhi koi paisa ada nahi karna.',
          do: async (v) => { await v.click(v.btn('Create shop account'), 'sign up'); await v.page.waitForURL(/\/$/, { timeout: 20000 }).catch(() => {}); await v.page.waitForLoadState('networkidle').catch(() => {}) } },
      ] },
      { title: 'Zaban: Urdu, Roman Urdu, English', steps: [
        { cap: 'Zubaan: Urdu, Roman Urdu ya English',
          say: 'Upar yeh zubaan ka button hai. Urdu, Roman Urdu ya English, jo aap ko aasan lage. Main is series mein Roman Urdu dikhaunga.',
          do: async (v) => { await v.click(v.page.getByRole('button', { name: v.R('Language', { exact: true }) }), 'language'); await v.page.waitForTimeout(1500); await v.click(v.page.getByRole('button', { name: /Roman/ }).last(), 'roman') } },
      ] },
      { title: 'Home screen ka taaruf', steps: [
        { cap: 'Aaj ki bikri, munafa, cash — ek nazar mein',
          say: 'Yeh home screen hai. Ek nazar mein: aaj ki bikri, munafa, haath mein kitna cash, kis se lene hain aur kis ko dene hain. Abhi dukaan nayi hai, is liye sab zero hai.',
          do: async (v) => { await v.point(v.page.getByTestId('glance'), 'glance') } },
        { cap: 'Har figure ke saath "?" — matlab aur misaal',
          say: 'Har figure ke saath ek sawaliya nishan hai. Use dabayein to us ka matlab aur ek misaal aati hai. Koi figure minus mein ho to wahan "Yeh kaise bana" bhi aata hai.',
          do: async (v) => { await v.click(v.page.getByRole('button', { name: v.R('What is this?') }).nth(2), 'help'); await v.page.waitForTimeout(2600); await v.page.keyboard.press('Escape') } },
        { cap: 'Do bare kaam: Bechein aur Stock daalein',
          say: 'Baen taraf do bare button hain: Bechein, yani sale, aur Stock daalein, yani maal khareedna. Neeche udhaar, stock, marammat, bill aur kharcha. Har jagah card ya table, aur rang kaam ke hisaab se: sabz paisa aana, laal paisa jana.',
          do: async (v) => { await v.point(v.page.getByText('Bechein', { exact: true }).first(), 'sell'); await v.page.waitForTimeout(1200); await v.point(v.page.getByText('Stock daalein', { exact: true }).first(), 'add stock') } },
      ] },
      { title: 'Pehla phone stock mein', steps: [
        { cap: 'Purana stock: jo phone pehle se dukaan mein hain',
          say: 'Pehle din, jo phone pehle se dukaan mein pare hain, unhein Purana stock mein daalein. Na dealer, na bill, sirf phone aur us ki qeemat.',
          do: async (v) => { await v.go('/stock/opening'); await v.click(v.page.getByRole('button', { name: /Phone daalein/ }), 'add phone') } },
        { cap: 'IMEI likhein ya scan karein',
          say: 'IMEI likhein ya camera se scan karein. Phir brand aur model chunein, list mein pehle se maujood hain. Naya dabba band phone hai, is liye condition Box pack.',
          do: async (v) => { await v.type(v.label('IMEI', { exact: true }), IMEI.a15, 'imei'); await pickModel(v, 'Samsung', 'A15', /Galaxy A15/); await v.click(v.btn('Box pack', { exact: true }).first(), 'box pack') } },
        { cap: 'Khareed ki qeemat aur bechne ki qeemat',
          say: 'Ab do qeematein: yeh phone kitne ka para, aur kitne mein bechna hai. Khareed ki qeemat sirf maalik aur manager ko dikhti hai.',
          do: async (v) => { await v.type(v.label('Cost price'), '41000', 'cost'); await v.type(v.label('Asking price'), '46500', 'asking') } },
        { cap: 'Daalein, phir Mehfooz karein',
          say: 'Daalein dabayein. Aur phone hon to isi tarah daalte jayein. Aakhir mein Mehfooz karein.',
          do: async (v) => { await v.click(v.btn('Add', { exact: true }).last(), 'add'); await v.page.waitForTimeout(900); await v.click(v.btn('Save', { exact: true }).last(), 'save') } },
      ] },
      { title: 'Stock ki list', steps: [
        { cap: 'Har phone apne IMEI ke saath',
          say: 'Ab yeh phone stock mein hai. Stock mein har phone apne IMEI, condition aur qeemat ke saath nazar aata hai.',
          do: async (v) => { await v.go('/stock') } },
        { cap: 'Card ya Table — aur tarteeb apni marzi ki',
          say: 'List ko card mein dekhein ya table mein. Tarteeb ka dabba bhi yahin hai: naam, qeemat ya tareekh se. Aap ki pasand yaad rehti hai.',
          do: async (v) => { await v.click(v.page.getByTestId('view-table'), 'table'); await v.page.waitForTimeout(1500); await v.point(v.page.locator('select').filter({ hasText: v.R('Newest') }), 'sort'); await v.page.waitForTimeout(1000); await v.click(v.page.getByTestId('view-cards'), 'cards') } },
      ] },
      { title: 'Pehli sale aur bill', steps: [
        { cap: 'Bechein: phone chunein ya IMEI scan karein',
          say: 'Ab bechte hain. Bechein dabayein. Phone ko list se chunein, ya IMEI scan karein. Qeemat khud aa jati hai, chahein to badal dein.',
          do: async (v) => { await v.go('/sale/new'); await v.click(phoneBtn(v, /Galaxy A15/), 'pick phone') } },
        { cap: 'Naam ke baghair gahak: Walk-in',
          say: 'Gahak ka naam nahi likhna to Walk-in par tick karein. Naam chunein to sale us ke khate mein bhi likhi jati hai.',
          do: async (v) => { await v.click(v.page.getByTestId('walk-in-tick'), 'walk-in') } },
        { cap: 'Gahak ne kitne diye — poore ya kuch',
          say: 'Gahak ne kitne paise diye, woh likhein. Poore diye to poori raqam. Kam diye to baqi khud udhaar mein chali jati hai, alag se kuch nahi likhna.',
          do: async (v) => { await v.type(v.page.getByLabel(/naqad diye|Paid now|Cash received/i).first(), '46500', 'paid') } },
        { cap: 'Sale mukammal — ek dafa tasdeeq',
          say: 'Sale mukammal karein dabayein. Software ek dafa sab kuch dikhata hai, theek ho to tasdeeq karein. Bill ban gaya.',
          do: async (v) => { await v.click(v.btn('Complete sale'), 'complete'); await v.click(v.btn('Confirm and make the bill'), 'confirm'); await v.page.waitForTimeout(1500) } },
        { cap: 'Bill: 80 mm printer, A4 ya WhatsApp',
          say: 'Bill print karein, chhote 80 mm printer par ya A4 par, ya WhatsApp par gahak ko bhej dein. WhatsApp ka message software khud likhta hai.',
          do: async (v) => { await v.point(v.page.getByRole('button', { name: /Print|WhatsApp/ }), 'print buttons') } },
      ] },
      { title: 'Aaj ka hisaab', steps: [
        { cap: 'Aaj kitna becha, kitna munafa, kitna cash',
          say: 'Wapas home par. Aaj ki bikri, munafa aur cash khud update ho gaye. Shaam ko dukaan band karte waqt yahi dekhein.',
          do: async (v) => { await v.go('/'); await v.point(v.page.getByTestId('glance'), 'glance') } },
      ] },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 2
  {
    no: 2, shop: 'demo',
    title: 'Mobile Shop Mein Stock Kaise Dalein — Naya Phone, Dealer Se Udhaar, Barcode Sticker (Urdu)',
    card: 'Stock daalna', sub: 'Dealer se naya phone, udhaar ka hisaab aur barcode sticker',
    length: '4–6 min',
    thumb: '"Dealer ka udhaar yaad nahi?" · a purchase bill and a sticker',
    tags: 'mobile shop stock software, mobile stock entry, dealer udhaar, IMEI barcode sticker, mobile shop software urdu, purchase bill software, stock management pakistan',
    next: 'Agli video: used mobile khareedna, CNIC aur IMEI check ke saath.',
    chapters: [
      { title: 'Is video mein', steps: [
        { cap: 'Dealer se maal, udhaar par, sticker ke saath',
          say: 'Dealer se maal aaya, kuch paise diye, baqi udhaar. Is video mein dekhenge ke yeh software mein kaise dalta hai, dealer ka udhaar kahan dikhta hai, aur har phone par barcode sticker kaise lagta hai.' },
      ] },
      { title: 'Khareed shuru: dealer chunein', steps: [
        { cap: 'Stock daalein → Dealer se',
          say: 'Stock daalein dabayein. Pehla sawal: maal dealer se aaya ya kisi gahak ka phone khareed rahe hain? Dealer se chunein.',
          do: async (v) => { await v.go('/purchase/new'); await v.click(v.btn('From a dealer'), 'from dealer') } },
        { cap: 'Dealer ka naam dhoondein',
          say: 'Dealer ka naam likh kar chunein. Naya dealer ho to plus se wahin bana lein, alag screen par nahi jana.',
          do: async (v) => { await v.type(v.page.getByPlaceholder(/Naam, phone ya CNIC|Name, phone or CNIC/).first(), 'Madina', 'dealer search'); await v.click(v.page.getByRole('button', { name: /Madina Telecom/ }), 'pick dealer'); await v.click(v.btn('Next', { exact: true }), 'next') } },
      ] },
      { title: 'Phone ki tafseel', steps: [
        { cap: 'Phone daalein: IMEI, brand, model',
          say: 'Phone daalein dabayein. IMEI likhein ya scan karein, phir brand aur model.',
          do: async (v) => { await v.click(v.btn('Add device'), 'add device'); await v.type(v.label('IMEI', { exact: true }), IMEI.dealer, 'imei'); await pickModel(v, 'Samsung', 'A15', /Galaxy A15/) } },
        { cap: 'PTA, condition, storage — jo phone par hai',
          say: 'Naya dabba band phone hai to condition box pack. PTA ki haisiyat chunein: approved, non-PTA ya JV. Non-PTA ho to SIM ka waqt bhi poochhta hai.',
          do: async (v) => { await v.scroll(350) } },
        { cap: 'Khareed aur bechne ki qeemat',
          say: 'Kitne ka liya aur kitne mein bechna hai. Ek hi model ke das phone hon to kai phone wala option hai, har ek ka IMEI scan karte jayein.',
          do: async (v) => { await v.type(v.label('Cost price'), '41000', 'cost'); await v.type(v.label('Asking price'), '46500', 'asking'); await v.point(v.page.getByTestId('many-toggle'), 'many') } },
        { cap: 'Daalein — phone bill mein aa gaya',
          say: 'Daalein dabayein. Phone bill mein aa gaya. Ghalti ho to usi line par badal lein.',
          do: async (v) => { await v.click(v.btn('Add', { exact: true }).last(), 'add') } },
      ] },
      { title: 'Paise: kitne diye, kitne udhaar', steps: [
        { cap: 'Abhi kitne diye — baqi dealer ka udhaar',
          say: 'Ab paise. Poore diye to Cash. Kuch abhi diye aur baqi baad mein, to Udhaar chunein aur likhein abhi kitne diye, maan lein bees hazar. Baqi khud dealer ke khate mein chala jata hai, ke humein itne dene hain. Wapsi ka wada ho to tareekh bhi likh dein.',
          do: async (v) => { await v.click(v.btn('Udhaar', { exact: true }).first(), 'udhaar'); await v.type(v.label('Paid now (if any)'), '20000', 'paid') } },
        { cap: 'Aakhri nazar, tick, mehfooz',
          say: 'Aakhir mein software har cheez ek dafa phir dikhata hai. Dekh kar tick karein aur mehfooz karein. Is tarah ghalat qeemat jaldi mein save nahi hoti.',
          do: async (v) => { await v.click(v.page.getByTestId('purchase-review-open'), 'review'); await v.page.waitForTimeout(1500); await v.click(v.page.getByTestId('review-ok'), 'tick'); await v.click(v.page.getByTestId('purchase-save'), 'save'); await v.page.waitForTimeout(1500) } },
      ] },
      { title: 'Barcode sticker', steps: [
        { cap: 'Har phone ka sticker: naam, qeemat, barcode, IMEI',
          say: 'Ab sticker. Har phone ka apna sticker banta hai: naam, qeemat, barcode aur IMEI. Sticker printer ho to seedha print. Sticker par kya chhapna hai, yeh tick se chunein.',
          do: async (v) => {
            const d = (await v.api.get(`/devices?q=${IMEI.dealer}`)) ?? []
            const id = (Array.isArray(d) ? d : d.items ?? [])[0]?.id
            if (id) await v.printed(`/labels/devices?${new URLSearchParams({ ids: id, size: '50x30', fields: 'shop,name,specs,price,barcode,imei,condition', lang: 'en' })}`)
          } },
        { cap: 'Bechte waqt sticker scan — phone khud aa jata hai',
          say: 'Bechte waqt bas sticker scan karein, phone khud sale mein aa jata hai. Typing ki ghalti khatam.',
          do: async (v) => { await v.go('/sale/new'); await v.point(v.page.getByRole('button', { name: /Scan/ }).first(), 'scan') } },
      ] },
      { title: 'Dealer ka khata', steps: [
        { cap: 'Dealer ka page: kitne dene hain',
          say: 'Dealer ka page kholein. Sab se upar likha hai kitne dene hain. Neeche har bill aur har payment tareekh ke saath.',
          do: async (v) => { if (v.ids.madina) await v.go(`/parties/${v.ids.madina}`) } },
        { cap: 'Upar ke button: is dealer se stock, len-den, payment',
          say: 'Upar is dealer ke naam ke button hain: is se stock lein, len-den, purana balance. Jab dealer ko paise dein, yahin se payment karein.',
          do: async (v) => { await v.point(v.page.getByTestId('party-starts'), 'starts') } },
        { cap: 'Stock → dealer war: kis dealer ka kitna maal',
          say: 'Aur Stock mein dealer war screen: kis dealer ka kitna maal dukaan mein para hai, kitna bik gaya, aur kitne ka bill tha.',
          do: async (v) => { await v.go('/stock/people') } },
      ] },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 3
  {
    no: 3, shop: 'demo',
    title: 'Used Mobile Khareedte Waqt Chori Ke Phone Se Kaise Bachein — CNIC, PTA, IMEI Check (Mobile Shop Software)',
    card: 'Used mobile khareedna', sub: 'CNIC, PTA / IMEI check, bechne wale ka dastakhat aur phone ki history',
    length: '4–6 min',
    thumb: '"Chori ka phone? Pehle check" · a phone with a green tick, a blank ID card shape',
    tags: 'used mobile shop software, used mobile khareedna, chori ka mobile, PTA check, IMEI check pakistan, CNIC verification, used phone dealer software, mobile dealers pakistan',
    next: 'Agli video: mobile bechna aur bill — cash, udhaar, Easypaisa aur WhatsApp.',
    chapters: [
      { title: 'Masla: chori ka phone', steps: [
        { cap: 'Used phone: sab se bara darr, chori ka maal',
          say: 'Used mobile ke kaam mein sab se bara darr: phone chori ka nikal aaye. Nuqsan bhi aap ka, pareshani bhi aap ki. Is video mein dekhte hain ke khareedne se pehle kya check hota hai aur record kaise rehta hai.' },
      ] },
      { title: 'Gahak ka phone khareedna', steps: [
        { cap: 'Stock daalein → Gahak ka phone khareedein',
          say: 'Stock daalein dabayein aur Gahak ka phone khareedein chunein. Pehle poochhta hai: phone kaun bech raha hai?',
          do: async (v) => { await v.go('/purchase/new'); await v.click(v.btn("Buy a customer's phone"), 'from customer') } },
        { cap: 'Bechne wala: naam aur number',
          say: 'Naya bechne wala ho to naya banda banayein: naam aur mobile number. Purana gahak ho to naam se dhoondein.',
          do: async (v) => {
            await v.click(v.btn('New person', { exact: true }).last(), 'new person')
            await v.type(v.label('Name', { exact: true }), 'Faisal Mehmood', 'name')
            await v.type(v.label('Mobile number').last(), '03995550123', 'phone')
            await v.click(v.btn('Save', { exact: true }).last(), 'save person')
            await v.click(v.btn('Next', { exact: true }), 'next')
          } },
        { cap: 'Phone: IMEI, model, condition, qeemat',
          say: 'Ab phone: IMEI, brand, model. Used phone hai to condition used. Battery health aur kharabi bhi yahin likh sakte hain.',
          do: async (v) => { await v.click(v.btn('Add device'), 'add device'); await v.type(v.label('IMEI', { exact: true }), IMEI.used, 'imei'); await pickModel(v, 'Apple', 'iPhone 12', /^iPhone 12$/) } },
        { cap: 'PTA tax diya hua? Ek tick',
          say: 'Agar phone ka PTA tax pehle se diya hua hai to yeh tick laga dein. Qeemat likh kar phone daalein.',
          do: async (v) => { await v.point(v.page.getByTestId('pta-tax-paid'), 'pta tax'); await v.type(v.label('Cost price'), '78000', 'cost'); await v.type(v.label('Asking price'), '89000', 'asking'); await v.click(v.btn('Add', { exact: true }).last(), 'add') } },
        { cap: 'Aakhri nazar, tick, mehfooz',
          say: 'Sab kuch ek dafa phir dekh kar tick karein aur mehfooz karein.',
          do: async (v) => { await v.click(v.page.getByTestId('purchase-review-open'), 'review'); await v.click(v.page.getByTestId('review-ok'), 'tick'); await v.click(v.page.getByTestId('purchase-save'), 'save'); await v.page.waitForTimeout(1500) } },
      ] },
      { title: 'Shanakhti card ka check', steps: [
        { cap: 'Mehfooz karte hi: "phone chori ka to nahi?"',
          say: 'Mehfooz karte hi software poochhta hai: phone chori ka to nahi, check karein. Abhi check karein, ya agar banda jaana pehchana hai to wajah likh kar chhor dein. Chhorna bhi record mein rehta hai.',
          do: async (v) => { await v.point(v.page.getByText(v.R('Check the phone is not stolen')), 'verify title') } },
        { cap: 'Bechne wala chunein, phir us ka CNIC',
          say: 'Abhi check karein dabayein. Bechne wala chunein, phir us ka shanakhti card camera se scan karein ya number likh dein. Yeh record mein rehta hai ke phone kis se liya.',
          do: async (v) => { await v.click(v.page.getByRole('button', { name: /check karein|Check now/i }).first(), 'check now'); await v.page.waitForLoadState('networkidle').catch(() => {}); await v.click(v.page.getByRole('button', { name: /Faisal Mehmood/ }), 'pick seller'); await v.scroll(300) } },
        { cap: 'PTA / IMEI ka nateeja — jo screen bataye',
          say: 'Phir PTA aur IMEI. Jo nateeja aaye woh yahan likhein: theek, ya shak. Software wahi dikhata hai jo aap ne check kiya, is se zyada ka wada nahi.',
          do: async (v) => { await v.scroll(500) } },
        { cap: 'Bechne wala screen par dastakhat karta hai',
          say: 'Aur sab se aham: bechne wala screen par dastakhat karta hai ke phone us ka apna hai. Yeh declaration CNIC aur IMEI ke saath print hoti hai. Kal koi masla ho to saboot aap ke paas hai.',
          do: async (v) => { await v.sign() } },
      ] },
      { title: 'Phone ki history', steps: [
        { cap: 'Har phone ka page: kis se liya, kab, kya check hua',
          say: 'Ab is phone ka apna page. Kis se liya, kab liya, kya check hua. Jab bikega to woh bhi yahin likha jayega. IMEI se dhoondein, poori kahani samne.',
          do: async (v) => {
            const d = (await v.api.get(`/devices?q=${IMEI.used}`)) ?? []
            const id = (Array.isArray(d) ? d : d.items ?? [])[0]?.id
            if (id) { await v.go(`/stock/${id}`); await v.page.waitForTimeout(1200); await v.scroll(700) }
          } },
      ] },
      { title: 'Check baqi ho to sale par kya hota hai', steps: [
        { cap: 'Check baqi? Sale se pehle hi bata deta hai',
          say: 'Agar kisi phone ka check reh gaya ho, to bechte waqt software pehle hi bata deta hai: abhi check karein. Ya maalik ya manager wajah likh kar aage barhe. Is tarah koi phone baghair tasdeeq ke chupke se nahi nikalta.',
          do: async (v) => { await v.go('/sale/new'); await v.click(phoneBtn(v, /Galaxy S23/), 'pick S23'); await v.point(v.page.getByRole('button', { name: /Abhi check karein|Check now/ }), 'pending box') } },
        { cap: 'Teen cheezein: CNIC, PTA / IMEI, dastakhat',
          say: 'To teen cheezein: CNIC, PTA aur IMEI ka check, aur dastakhat. Teeno record mein. Software chori ka phone pakarne ki guarantee nahi deta, lekin saboot rakhta hai aur baghair check ke sale rokta hai.' },
      ] },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 4
  {
    no: 4, shop: 'demo',
    title: 'Mobile Bechna Aur Bill — Cash, Udhaar, Easypaisa, WhatsApp Bill, 80mm Printer | Mobile Shop Software Urdu',
    card: 'Bechna aur bill', sub: 'Cash, udhaar, Easypaisa, WhatsApp bill, 80 mm printer aur kai phone ek bill mein',
    length: '4–6 min',
    thumb: '"Bill 10 second mein" · a phone and an 80 mm slip',
    tags: 'mobile sale bill software, mobile shop billing urdu, 80mm receipt printer, whatsapp bill, udhaar sale, easypaisa payment, mobile shop software pakistan',
    next: 'Agli video: exchange aur wapsi — purana phone le kar naya dena.',
    chapters: [
      { title: 'Is video mein', steps: [
        { cap: 'Sale: cash, udhaar, Easypaisa — aur bill',
          say: 'Is video mein bechna: gahak ka naam, poore paise ya udhaar, Easypaisa ya bank, bill print ya WhatsApp, aur dealer ko kai phone ek hi bill mein.' },
      ] },
      { title: 'Gahak chun kar sale', steps: [
        { cap: 'Phone chunein — qeemat khud aati hai',
          say: 'Bechein dabayein aur phone chunein. Qeemat woh aati hai jo stock daalte waqt likhi thi. Warranty aur dabba, charger kya diya, yeh bhi yahin tick hota hai.',
          do: async (v) => { await v.go('/sale/new'); await v.click(phoneBtn(v, /Y17s/), 'pick phone'); await v.scroll(400) } },
        { cap: 'Gahak ka naam: sale us ke khate mein',
          say: 'Gahak ka naam chunein. Ab yeh sale us ke khate mein bhi likhi jati hai, aur bill par us ka naam aata hai.',
          do: async (v) => { await v.type(v.page.getByPlaceholder(/Naam, phone ya CNIC|Name, phone or CNIC/).first(), 'Bilal', 'customer search'); await v.click(v.page.getByRole('button', { name: /Bilal Ahmed/ }), 'pick Bilal') } },
      ] },
      { title: 'Paise: cash, Online ya udhaar', steps: [
        { cap: 'Cash, Online (Easypaisa, JazzCash, bank) ya Udhaar',
          say: 'Paise kaise mile? Cash, ya Online, yani Easypaisa, JazzCash ya bank. Online chunein to account bhi chunein, taake galle ka cash alag rahe aur bank ka alag.',
          do: async (v) => { await v.point(v.btn('Online', { exact: true }).first(), 'online') } },
        { cap: 'Udhaar: abhi kitne diye — baqi khate mein',
          say: 'Gahak abhi poore paise nahi de raha? Udhaar chunein aur likhein abhi kitne diye, maan lein bees hazar. Baqi khud us ke khate mein chala jata hai.',
          do: async (v) => { await v.click(v.btn('Udhaar', { exact: true }).first(), 'udhaar'); await v.type(v.label('Paid now (if any)'), '20000', 'paid') } },
        { cap: 'Udhaar ki had: sale se pehle hi bata deta hai',
          say: 'Bilal ki udhaar ki ek had rakhi hui hai, aur yeh sale us se upar le ja rahi hai. Software sale se pehle hi bata deta hai. Had se upar sirf maalik ya manager ijazat de sakta hai, salesman nahi.',
          do: async (v) => { await v.point(v.page.getByTestId('sale-over-limit'), 'limit'); await v.page.waitForTimeout(1500); await v.click(v.page.getByTestId('sale-over-limit-ok'), 'allow') } },
        { cap: 'Sale mukammal → tasdeeq → bill',
          say: 'Sale mukammal karein, ek nazar dekh kar tasdeeq karein. Bill ban gaya.',
          do: async (v) => { await v.click(v.btn('Complete sale'), 'complete'); await v.click(v.btn('Confirm and make the bill'), 'confirm'); await v.page.waitForTimeout(1500) } },
      ] },
      { title: 'Bill: print, 80 mm aur WhatsApp', steps: [
        { cap: '80 mm slip ya A4 — dono',
          say: 'Bill chhote 80 mm printer par bhi chhapta hai aur A4 par bhi. Printer ka koi alag program nahi, phone ya computer ki apni print window.',
          do: async (v) => { await v.point(v.page.getByRole('button', { name: /80/ }), 'print 80') } },
        { cap: 'WhatsApp: message software khud likhta hai',
          say: 'WhatsApp ka button dabayein. Message software khud likhta hai: phone, IMEI, qeemat, kitne diye, kitne baqi. Gahak ke message mein kabhi aap ki khareed ki qeemat ya munafa nahi jata. Bhejne ka tap aap ka hota hai.',
          do: async (v) => { await v.point(v.page.getByRole('button', { name: /WhatsApp/ }), 'whatsapp') } },
        { cap: 'Bill ka design Settings mein — ek dafa',
          say: 'Bill ka design Settings mein ek dafa chun lein. Kai design hain, A4 ke bhi aur 80 mm ke bhi, logo aur dukaan ki shartein ke saath.',
          do: async (v) => { await v.go('/more/settings'); await v.point(v.page.getByTestId('bill-designs').or(v.page.getByText(/design/i)).first(), 'designs') } },
      ] },
      { title: 'Kharab phone bhi bik sakta hai', steps: [
        { cap: 'Kharab phone: kharabi bill par likhi jati hai',
          say: 'Agar phone mein koi kharabi hai, to woh bhi bik sakta hai. Bas kharabi sale par aur bill par likhi jati hai: kharab haalat mein becha. Baad mein jhagra nahi.' },
      ] },
      { title: 'Dealer ko kai phone ek bill mein', steps: [
        { cap: 'Kai chunein: das phone, ek bill',
          say: 'Dealer das phone le ja raha hai? Kai chunein par tick karein aur phone chunte jayein. Sab ka rate ek hai to ek hi dafa likh dein. Har phone phir bhi apne IMEI ke saath bill par aata hai.',
          do: async (v) => { await v.go('/sale/new'); await v.click(v.page.getByRole('checkbox', { name: /Kai chunein|Pick several/ }).or(v.page.getByText(/Kai chunein/)).first(), 'pick several'); await v.click(phoneBtn(v, /Tab A9/), 'first'); await v.click(phoneBtn(v, /Watch Series 9/), 'second'); await v.point(v.page.getByRole('button', { name: /bill mein daalein|to the bill/i }), 'add to bill') } },
        { cap: 'Har bill baad mein: Bill screen par',
          say: 'Har bill baad mein Bill ki screen par milta hai. Wahan se baqi paise lein, bill dobara chhapein, ya ghalti ho to theek karein.',
          do: async (v) => { await v.go('/invoices') } },
      ] },
    ],
  },
]
