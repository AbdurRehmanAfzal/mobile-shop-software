// Module videos for marketing and training (owner 2026-12-22): one short screen recording per
// module, made from a fresh demo shop (scripts/demo-shop.mjs) — never a real shop's people or
// numbers. Phone size 9:16 (Reels, TikTok, Shorts, WhatsApp status), the app in Roman Urdu with a
// caption on the screen for each step, an opening card and a closing card. No voice: the owner adds
// voice or music in an editor if wanted. The list of videos and how to remake them: docs/videos/README.md.
//
// Run with the backend and the frontend up (defaults: backend :8000, frontend :5173), from frontend/:
//   node scripts/module-videos.mjs
//   ONLY=sale,khata node scripts/module-videos.mjs         just these modules
//   LANG_APP=ur node scripts/module-videos.mjs              the app in Urdu (captions stay Roman Urdu)
//   WEB=http://127.0.0.1:5196 API=http://127.0.0.1:8011/api/v1 CHROME=<chrome.exe> node scripts/module-videos.mjs
// Needs ffmpeg on PATH (webm → mp4, 1080×1920). Writes docs/videos/<nn>-<module>/<module>-<lang>.mp4.

import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync, renameSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const WEB = (process.env.WEB ?? 'http://localhost:5173').replace(/\/$/, '')
const API = (process.env.API ?? 'http://localhost:8000/api/v1').replace(/\/$/, '')
const LANG = process.env.LANG_APP ?? 'roman'
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null
const OUT = join(process.cwd(), '..', 'docs', 'videos')
const RAW = join(tmpdir(), `mshop-videos-${Date.now()}`)
const PHONE = `037${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const PASS = 'demo12345'
const SITE = 'mobileshop.oopsolutions.com'
const WA = '0316 4001668'
// a phone-sized screen (the app's phone view) recorded at its own size, then doubled to 1080×1920
const VW = 540
const VH = 960

// 1. a full demo shop through the real API
execFileSync(process.execPath, ['scripts/demo-shop.mjs'], { env: { ...process.env, API, PHONE, PASS, SHOP: 'Al-Madina Mobile Zone' }, stdio: 'inherit' })

// 2. the ids the screens need
const login = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: PHONE, password: PASS }) })).json()
const shopId = login.me.active_shop_id ?? login.me.shops?.[0]?.id
const H = { Authorization: `Bearer ${login.tokens.access_token}`, 'X-Shop-Id': shopId }
const get = async (p) => { try { return await (await fetch(`${API}${p}`, { headers: H })).json() } catch { return [] } }
const rows = (x) => (Array.isArray(x) ? x : x?.items ?? x?.rows ?? [])
const parties = rows(await get('/parties?limit=200'))
const party = (n) => parties.find((p) => p.name.startsWith(n))?.id
const devices = rows(await get('/devices?limit=200'))
const used = devices.find((d) => d.condition === 'used' && d.status === 'in_stock') ?? devices[0]
const inStock = devices.find((d) => d.status === 'in_stock') ?? devices[0]
const repairs = rows(await get('/repairs?open_only=true'))
const items = rows(await get('/accessories'))
const sales = rows(await get('/sales?limit=20'))
const sale = sales.find((s) => s.status !== 'void' && Number(s.returned_total ?? 0) === 0 && s.party_id) ?? sales.find((s) => s.status !== 'void') ?? sales[0]
const ids = { used: used?.id, device: inStock?.id, repair: (repairs.find((r) => r.at_lab) ?? repairs[0])?.id, item: (items.find((a) => /cable/i.test(a.name)) ?? items[0])?.id, sale: sale?.id, bilal: party('Bilal'), tariq: party('Tariq') }
console.log('ids', ids)

// 3. one login, kept for every recording (the login screen is not in the videos)
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
const STATE = join(RAW, 'state.json')
mkdirSync(RAW, { recursive: true })
{
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  await page.addInitScript((l) => localStorage.setItem('locale', l), LANG)
  await page.goto(`${WEB}/login`)
  await page.locator('input[type="tel"]').first().fill(PHONE)
  await page.locator('input[type="password"]').fill(PASS)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(/\/$/)
  await ctx.storageState({ path: STATE })
  await ctx.close()
}

// the caption bar, the opening / closing cards and the tap mark — drawn into the page itself so
// the recording carries them; none of them takes a tap
const OVERLAY = `
(() => {
  const css = \`
  #vc-cap{position:fixed;left:14px;right:14px;bottom:22px;z-index:2147483647;pointer-events:none;
    background:rgba(16,40,30,.92);color:#fff;font:700 21px/1.35 Inter,system-ui,sans-serif;padding:14px 18px;
    border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.35);border-left:6px solid #C8A14F;opacity:0;
    transform:translateY(12px);transition:opacity .35s,transform .35s;text-align:left}
  #vc-cap.on{opacity:1;transform:none}
  #vc-card{position:fixed;inset:0;z-index:2147483647;pointer-events:none;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:18px;text-align:center;padding:40px;color:#fff;
    background:radial-gradient(circle at 30% 20%,#2a8a5c,#123d2a 70%);font-family:Inter,system-ui,sans-serif;
    transition:opacity .45s;opacity:0}
  #vc-card.on{opacity:1}
  #vc-card .k{font:600 18px/1.2 Inter,system-ui;letter-spacing:.18em;text-transform:uppercase;color:#E9CF8F}
  #vc-card .t{font:800 40px/1.15 Inter,system-ui}
  #vc-card .s{font:500 22px/1.4 Inter,system-ui;opacity:.92}
  #vc-card .b{margin-top:12px;font:700 22px/1.3 Inter,system-ui;background:#C8A14F;color:#1B1F24;padding:12px 20px;border-radius:14px}
  .vc-tap{position:fixed;z-index:2147483646;pointer-events:none;width:46px;height:46px;margin:-23px 0 0 -23px;
    border-radius:50%;border:4px solid #C8A14F;background:rgba(200,161,79,.28);animation:vctap .7s ease-out forwards}
  @keyframes vctap{from{transform:scale(.4);opacity:1}to{transform:scale(1.5);opacity:0}}\`
  const put = () => {
    if (document.getElementById('vc-style')) return
    const s = document.createElement('style'); s.id = 'vc-style'; s.textContent = css; document.head.appendChild(s)
  }
  window.__vc = {
    cap(text) {
      put(); let el = document.getElementById('vc-cap')
      if (!el) { el = document.createElement('div'); el.id = 'vc-cap'; document.body.appendChild(el) }
      if (!text) { el.classList.remove('on'); return }
      el.textContent = text; requestAnimationFrame(() => el.classList.add('on'))
    },
    card(html) {
      put(); let el = document.getElementById('vc-card')
      if (!el) { el = document.createElement('div'); el.id = 'vc-card'; document.body.appendChild(el) }
      if (!html) { el.classList.remove('on'); return }
      el.innerHTML = html; requestAnimationFrame(() => el.classList.add('on'))
    },
    tap(x, y) { put(); const d = document.createElement('div'); d.className = 'vc-tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 800) },
  }
})()`

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])

// one module = one video. Each step is tolerant: a step that cannot be shown is skipped, the
// recording goes on. Captions are Roman Urdu, a shopkeeper's words, one idea each.
const MODULES = [
  ['home', 'Home aur menu', 'Poori dukaan ek screen par', async (v) => {
    await v.go('/'); await v.cap('Home: aaj ki sale, munafa aur cash — ek nazar mein', 3200)
    await v.scroll(500); await v.cap('Koi figure minus ho to "Minus kyun?" wajah batata hai', 3200)
    await v.cap('Har kaam ka button: sale, khareed, khata, repair', 2600)
    await v.go('/more'); await v.cap('More: har module yahan — stock, khata, reports, staff', 3200)
    await v.scroll(600); await v.cap('Urdu, Roman Urdu ya English — ek button se', 2800)
  }],
  ['purchase', 'Stock khareedna', 'Dealer ya customer se phone lein', async (v) => {
    await v.go('/purchase/new'); await v.cap('Pehle chunein: dealer se ya customer se?', 3000)
    await v.scroll(400); await v.cap('IMEI, PTA, condition aur qeemat — bas itna', 3000)
    await v.go('/stock/opening'); await v.cap('Pehle se dukaan mein para stock bhi daal dein', 3000)
    await v.go('/purchases/orders'); await v.cap('Supplier ko order — yaad rehta hai kya mangwaya', 3000)
  }],
  ['id-check', 'Used phone ki tasdeeq', 'Chori ke phone se bachein', async (v) => {
    if (!ids.used) return
    await v.go(`/stock/${ids.used}/verify`); await v.cap('Used phone: bechne wale ka CNIC aur number', 3200)
    await v.scroll(500); await v.cap('PTA / IMEI check aur phone ki tasveerein', 3000)
    await v.sign(); await v.cap('Bechne wala screen par dastakhat karta hai', 3200)
    await v.cap('Declaration print — har phone ka record mehfooz', 3000)
  }],
  ['sale', 'Sale aur bill', 'Bill 10 second mein', async (v) => {
    await v.go('/sale/new'); await v.cap('Phone chunein — IMEI scan karein ya naam likhein', 3000)
    await v.tap(v.page.locator('main button').filter({ hasText: /Galaxy|iPhone|Infinix|Vivo|Tecno|Redmi|Oppo/ }).first())
    await v.scroll(700); await v.cap('Qeemat, discount, cash ya udhaar', 3000)
    await v.scroll(700); await v.cap('Customer ki udhaar limit ho to pehle hi bata deta hai', 3000)
    if (ids.sale) { await v.go(`/sales/${ids.sale}`); await v.cap('Bill tayyar: print 80 mm, A4 ya WhatsApp par', 3400) }
  }],
  ['exchange', 'Exchange', 'Purana de kar naya lein', async (v) => {
    await v.go('/exchange/new'); await v.cap('Customer ka purana phone andar, naya bahar', 3200)
    await v.scroll(500); await v.cap('Farq khud hisaab mein — kitna lena, kitna dena', 3200)
  }],
  ['returns', 'Wapsi (return)', 'Customer ya dealer ko wapsi', async (v) => {
    await v.go('/return/new'); await v.cap('Ek screen: customer se wapsi ya dealer ko wapsi', 3200)
    await v.go('/returns/sale'); await v.cap('Har wapsi ki list, wajah ke saath', 3000)
    await v.cap('Phone wapas stock mein, hisaab khud theek', 3000)
  }],
  ['stock', 'Stock', 'Kitna maal, kitni value', async (v) => {
    await v.go('/stock/summary'); await v.cap('Har qism ka card: mobile, tablet, laptop, accessories', 3200)
    await v.go('/stock'); await v.cap('Poora stock — card ya table mein dekhein', 3000)
    if (ids.device) { await v.go(`/stock/${ids.device}`); await v.cap('Har phone ka apna page', 2800); await v.scroll(1200); await v.cap('Poori history: kis se liya, kab becha', 3000) }
    await v.go('/stock/people'); await v.cap('Kis dealer ka kitna maal para hai', 3000)
  }],
  ['stickers', 'Sticker aur barcode', 'Apne price sticker khud chhapein', async (v) => {
    await v.go('/stock/sheets'); await v.cap('Stock ki sheets aur price lists', 3000)
    if (ids.device) await v.printed(`/labels/devices?${new URLSearchParams({ ids: ids.device, size: '50x30', fields: 'shop,name,specs,price,barcode,imei,condition', lang: 'en' })}`, 'Sticker: naam, qeemat, barcode, IMEI')
    await v.go('/stock/count'); await v.cap('Scanner se stock ginti — kya kam, kya zyada', 3200)
  }],
  ['accessories', 'Accessories', 'Hazaron items, aasaan hisaab', async (v) => {
    await v.go('/accessories'); await v.cap('Charger, cable, cover — sab items ek list mein', 3200)
    await v.scroll(500); await v.cap('Kam stock ho to alert', 2600)
    if (ids.item) { await v.go(`/accessories/${ids.item}`); await v.cap('Har item: stock, batch, colour aur size', 3200) }
    await v.go('/warranty-ending'); await v.cap('Jin ki warranty khatam hone wali hai', 3000)
  }],
  ['repairs', 'Repairs', 'Job se delivery tak', async (v) => {
    await v.go('/repairs'); await v.cap('Repair ke sab kaam ek jagah — paanch tab', 3200)
    await v.go('/repairs?tab=labs'); await v.cap('Bahar ki lab: kya bheja, kya aaya, kitna dena', 3200)
    await v.go('/repairs?tab=money'); await v.cap('Repair ka paisa: liya, diya, baqi', 3000)
    if (ids.repair) { await v.go(`/repairs/${ids.repair}`); await v.cap('Har job: kharabi, lab trip, sticker, status link', 3200) }
  }],
  ['amanat', 'Amanat (loan)', 'Doosri dukaan ko phone', async (v) => {
    await v.go('/loans'); await v.cap('Doosri dukaan ko phone amanat par diya — sab yaad', 3200)
    await v.scroll(400); await v.cap('Wapas aaye ya wo rakh lein — dono ka hisaab', 3000)
  }],
  ['khata', 'Udhaar khata', 'Kis se lena, kis ko dena', async (v) => {
    await v.go('/khata'); await v.cap('Har customer aur dealer ka khata', 3000)
    if (ids.bilal) {
      await v.go(`/parties/${ids.bilal}`); await v.cap('Ek bande ka page: kitna lena hai, kab se', 3200)
      await v.go(`/parties/${ids.bilal}?tab=ledger`); await v.cap('Poora ledger — PDF bana kar WhatsApp par', 3200)
      await v.go(`/parties/${ids.bilal}?tab=phones`); await v.cap('Is bande ke saare phone', 2800)
    }
    await v.go('/khata/reminders'); await v.cap('Udhaar ki yaad-dihani WhatsApp par', 3000)
  }],
  ['lenden', 'Len-den aur qist', 'Baghair bill ke paisa', async (v) => {
    if (ids.tariq) { await v.go(`/parties/${ids.tariq}?tab=lenden`); await v.cap('Diya ya liya — wapsi ki tareekh ke saath', 3200) }
    await v.go('/installments'); await v.cap('Qiston par phone: kis ki qist kab hai', 3200)
  }],
  ['cash', 'Cash aur bank', 'Galla, bank, Easypaisa — roz ka', async (v) => {
    await v.go('/more/cash'); await v.cap('Subah kitne thay + aaye − gaye = ab kitne', 3400)
    await v.go('/more/cash?tab=days'); await v.cap('Din ba din hisaab — galla gin kar band karein', 3200)
    await v.go('/more/cash?tab=book'); await v.cap('Har account ki kitab: galla, bank, wallet', 3000)
  }],
  ['expenses', 'Kharche', 'Kiraya, bijli, salary', async (v) => {
    await v.go('/expenses'); await v.cap('Har kharcha apni category mein', 3000)
    await v.go('/expenses/stats'); await v.cap('Kis cheez par kitna kharcha hua', 3000)
    await v.go('/staff-pay'); await v.cap('Mahine ki salary aur commission sheet', 3000)
    await v.go('/partners'); await v.cap('Partner: kis ne kharch kiya, kis ne liya', 3000)
  }],
  ['reports', 'Reports', 'Munafa roz ka, saal ka nahi', async (v) => {
    await v.go('/reports?tab=profit'); await v.cap('Munafa: aaj, hafta, mahina', 3000)
    await v.go('/reports'); await v.cap('Har report ek list mein', 2600)
    await v.scroll(700); await v.cap('PDF, Excel ya CSV — columns apni marzi ke', 3200)
    await v.go('/sale-purchase'); await v.cap('Sale aur khareed: model, dealer, bill — sab', 3000)
  }],
  ['audit', 'Shop audit', 'Har figure ka saboot', async (v) => {
    await v.go('/audit?preset=this_month'); await v.cap('Audit: poori dukaan ka jaiza', 3000)
    await v.go('/audit/sales?preset=this_month'); await v.cap('Sale aur khareed — har figure par tap karein, rows khulti hain', 3200)
    await v.go('/audit/stock?preset=this_month'); await v.cap('Purana para maal kaun sa hai', 3000)
  }],
  ['invoices', 'Bills', 'Har bill ek jagah', async (v) => {
    await v.go('/invoices'); await v.cap('Sale aur khareed ke sab bill — dhoondein, dekhein', 3200)
    await v.scroll(500); await v.cap('Baqi paisa wahin se lein ya dein', 3000)
  }],
  ['staff', 'Staff aur privacy', 'Salesman ko munafa na dikhe', async (v) => {
    await v.go('/more/staff'); await v.cap('Staff: salesman, manager, technician', 3000)
    await v.scroll(500); await v.cap('Har bande ke switch: cost, munafa, khata', 3200)
    await v.go('/more/staff?tab=hazri'); await v.cap('Hazri: kaun aaya, kaun nahi', 2800)
    await v.go('/more/security'); await v.cap('Login security: staff sirf dukaan ke phone aur waqt par', 3400)
  }],
  ['settings', 'Settings aur look', 'Apni dukaan, apna andaz', async (v) => {
    await v.go('/more/settings'); await v.cap('Dukaan ka naam, logo, address — bill par', 3200)
    await v.scroll(900); await v.cap('Bill ke design, tax aur printer', 3000)
    await v.go('/more/appearance'); await v.cap('Rang, dark mode, likhai ka size', 3000)
  }],
  ['bulk', 'Excel import', 'Purana data ek dafa mein', async (v) => {
    await v.go('/more/bulk'); await v.cap('Excel se stock, items aur khata ek saath', 3200)
    await v.scroll(500); await v.cap('Pehle preview, phir save — ghalti wali line pehle dikhti hai', 3400)
  }],
]

let n = 0
const made = []
for (const [key, title, sub, run] of MODULES) {
  n += 1
  if (ONLY && !ONLY.includes(key)) continue
  const raw = join(RAW, key)
  mkdirSync(raw, { recursive: true })
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, isMobile: true, hasTouch: true, storageState: STATE, recordVideo: { dir: raw, size: { width: VW, height: VH } } })
  await ctx.addInitScript((l) => localStorage.setItem('locale', l), LANG)
  await ctx.addInitScript(OVERLAY)
  const t0 = Date.now()
  const page = await ctx.newPage()
  const wait = (ms) => page.waitForTimeout(ms)
  const v = {
    page,
    async go(path) {
      if (page.url() === `${WEB}${path}`) return
      try {
        await page.goto(`${WEB}${path}`); await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
        await wait(700)
      } catch (e) { console.log('  skip go', path, String(e).split('\n')[0]) }
    },
    async cap(text, ms = 3000) { await page.evaluate((t) => window.__vc?.cap(t), text).catch(() => {}); await wait(ms) },
    async scroll(px) {
      for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, px / 10); await wait(60) }
      await wait(400)
    },
    async tap(loc) {
      try {
        await loc.scrollIntoViewIfNeeded({ timeout: 4000 })
        const b = await loc.boundingBox()
        if (b) await page.evaluate(([x, y]) => window.__vc?.tap(x, y), [b.x + b.width / 2, b.y + b.height / 2])
        await wait(350); await loc.click({ timeout: 4000 }); await wait(900)
      } catch (e) { console.log('  skip tap', String(e).split('\n')[0]) }
    },
    async sign() {
      try {
        const pad = page.getByTestId('signature-pad').locator('canvas')
        await pad.scrollIntoViewIfNeeded({ timeout: 4000 })
        const b = await pad.boundingBox()
        await page.mouse.move(b.x + 30, b.y + b.height * 0.6); await page.mouse.down()
        for (let t = 0; t <= 6 * Math.PI; t += 0.25) { await page.mouse.move(b.x + 30 + t * 13 + Math.cos(t) * 14, b.y + b.height * 0.55 - Math.sin(t) * 26 - t * 1.5); await wait(25) }
        await page.mouse.up()
      } catch (e) { console.log('  skip sign', String(e).split('\n')[0]) }
    },
    async printed(path, caption) {
      try {
        const html = await (await fetch(`${API}${path}`, { headers: H })).text()
        await page.setContent(html, { waitUntil: 'networkidle' })
        await page.addStyleTag({ content: 'body{background:#eef2f7;display:flex;flex-direction:column;align-items:center;gap:20px;padding:120px 0;margin:0}.label{box-shadow:0 6px 18px rgba(14,22,19,.15);background:#fff;transform:scale(1.9);transform-origin:top center;margin-bottom:120px}' })
        await page.evaluate(OVERLAY)
        await this.cap(caption, 3400)
      } catch (e) { console.log('  skip printed', String(e).split('\n')[0]) }
    },
  }
  console.log(`${n}. ${key}`)
  // opening card over the first screen
  await page.goto(`${WEB}/`); await page.waitForLoadState('networkidle').catch(() => {})
  await page.evaluate((h) => window.__vc.card(h), `<div class="k">Mobile Shop Software</div><div class="t">${esc(title)}</div><div class="s">${esc(sub)}</div>`)
  // the video starts once the opening card is up (the page loading under it is cut)
  const start = ((Date.now() - t0) / 1000 + 0.5).toFixed(2)
  await wait(2600)
  await page.evaluate(() => window.__vc.card(''))
  await wait(500)
  await run(v)
  await v.cap('')
  // closing card
  await page.evaluate((h) => window.__vc.card(h), `<div class="k">Free demo</div><div class="t">Mobile Shop Software</div><div class="s">Mobile, laptop aur accessories dukaan ke liye<br>Urdu · Roman Urdu · English</div><div class="b">WhatsApp ${WA}</div><div class="s">${SITE}</div>`)
  await wait(3200)
  await ctx.close()

  // webm → mp4 1080×1920, from the opening card on
  const webm = readdirSync(raw).find((f) => f.endsWith('.webm'))
  const dir = join(OUT, `${String(n).padStart(2, '0')}-${key}`)
  mkdirSync(dir, { recursive: true })
  const mp4 = join(dir, `${key}-${LANG}.mp4`)
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', start, '-i', join(raw, webm), '-vf', 'scale=1080:1920:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4])
    made.push(mp4)
  } catch (e) {
    const keep = join(dir, `${key}-${LANG}.webm`)
    if (existsSync(keep)) rmSync(keep)
    renameSync(join(raw, webm), keep)
    console.log('  ffmpeg failed, kept the webm', String(e).split('\n')[0])
  }
}
await browser.close()
rmSync(RAW, { recursive: true, force: true })
console.log('done', made.length, 'videos in', OUT)
