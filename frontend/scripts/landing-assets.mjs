// Screenshots and the sample video for the landing page, taken from the running app on a demo
// shop (owner 2026-10-29). Run with the backend on :8000 and the frontend on :5173:
//   node scripts/landing-assets.mjs
// Writes public/landing/*.png and public/landing/demo.webm (+ demo.mp4 when ffmpeg can).
// Then make them light for visitors:  ../backend/.venv/Scripts/python scripts/landing-webp.py

import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const WEB = process.env.LANDING_WEB ?? 'http://localhost:5173'
const API = process.env.LANDING_API ?? 'http://localhost:8000/api/v1'
const OUT = join(process.cwd(), 'public', 'landing')
mkdirSync(OUT, { recursive: true })
const PHONE = `038${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const PASS = 'demo-secret-1'
const THIS_MONTH = /This month|اس مہینے|یہ مہینہ/

async function seed() {
  const r = await fetch(`${API}/auth/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ shop_name: 'Al-Madina Mobile Zone', owner_name: 'Hamza Iqbal', phone: PHONE, password: PASS, city: 'Lahore' }) })
  const { tokens, me } = await r.json()
  const h = { 'content-type': 'application/json', Authorization: `Bearer ${tokens.access_token}`, 'X-Shop-Id': me.active_shop_id ?? me.shops[0].id }
  const get = async (p) => (await fetch(`${API}${p}`, { headers: h })).json()
  const post = async (p, body) => {
    const res = await fetch(`${API}${p}`, { method: 'POST', headers: h, body: JSON.stringify(body) })
    if (!res.ok) throw new Error(`${p}: ${await res.text()}`)
    return res.json()
  }
  const brands = await get('/catalogue/brands')
  const storages = await get('/catalogue/storages')
  const colours = await get('/catalogue/colours')
  const brand = (n) => brands.find((b) => b.name === n)
  const model = async (b, q) => (await get(`/catalogue/models?brand_id=${b.id}&q=${encodeURIComponent(q)}`))[0]
  const st = (gb) => storages.find((s) => s.name.startsWith(String(gb))) ?? storages[0]
  const col = (n) => colours.find((c) => c.name === n) ?? colours[0]
  const phones = [
    ['Samsung', 'Galaxy A55', 128, 'Black', 'box_pack', 92000, 99500, '490154203237518'],
    ['Apple', 'iPhone 13', 128, 'Blue', 'used', 148000, 162000, '356938035643809'],
    ['Infinix', 'Hot 40', 128, 'Green', 'box_pack', 31000, 34500, '353918050000002'],
    ['Vivo', 'Y28', 128, 'Black', 'box_pack', 42000, 46000, '358240051111110'],
    ['Xiaomi', 'Redmi Note 13', 256, 'Blue', 'used', 55000, 61000, '352099001761481'],
    ['Oppo', 'A78', 128, 'Black', 'open_box', 47000, 52000, '357805023984942'],
  ]
  const ids = []
  for (const [b, m, gb, c, cond, cost, ask, imei] of phones) {
    const br = brand(b)
    const md = br ? await model(br, m) : null
    if (!br || !md) continue
    const d = await post('/devices/opening-stock', { imei1: imei, brand_id: br.id, model_id: md.id, storage_id: st(gb).id, colour_id: col(c).id, condition: cond, pta_status: 'pta_approved', cost_price: cost, asking_price: ask })
    ids.push(d.id)
  }
  const ali = await post('/parties', { name: 'Ali Raza', phone: '03215550001', kinds: ['customer'] })
  const bilal = await post('/parties', { name: 'Bilal Ahmed', phone: '03215550002', kinds: ['customer'] })
  const usman = await post('/parties', { name: 'Usman Tariq', phone: '03215550004', kinds: ['customer'] })
  const dealer = await post('/parties', { name: 'Rehman Traders', phone: '03005550003', kinds: ['supplier'] })
  // the shop's local day (a UTC slice is yesterday after midnight PKT)
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  // money the shop started with: a bank account, part of it drawn into the drawer (cash never shows minus)
  const bank = await post('/ledger/accounts', { kind: 'bank', name: 'Meezan Bank', opening_balance: 450000, opening_date: day(30) }).catch((e) => { console.log(e.message); return null })
  const cashAcc = (await get('/ledger/accounts').catch(() => [])).find?.((a) => a.kind === 'cash')
  if (bank && cashAcc) await post('/ledger/transfers', { from_account_id: bank.id, to_account_id: cashAcc.id, amount: 150000, date: day(30), note: 'Opening cash' }).catch((e) => console.log(e.message))
  await post('/staff', { name: 'Bilal Salesman', phone: `031${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, password: 'demo-secret-2', role: 'salesman' }).catch((e) => console.log(e.message))
  // a supplier purchase with part payment (so the audit has a supplier side)
  const tecno = brand('Tecno') ?? brand('Infinix')
  const tm = tecno ? await model(tecno, tecno.name === 'Tecno' ? 'Spark' : 'Smart') : null
  let pur = null
  if (tecno && tm) {
    pur = await post('/purchases', { kind: 'supplier', party_id: dealer.id, date: day(12), devices: [
      { device: { imei1: '359568073814231', brand_id: tecno.id, model_id: tm.id, storage_id: st(128).id, colour_id: col('Black').id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 28500, asking_price: 32000 },
      { device: { imei1: '861536030196001', brand_id: tecno.id, model_id: tm.id, storage_id: st(128).id, colour_id: col('Blue').id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 28500, asking_price: 32000 },
    ], paid: 40000 }).catch(() => null)
  }
  // sales spread over the last weeks: cash, udhaar with a part payment, a third one
  await post('/sales', { party_id: ali.id, date: day(9), devices: [{ device_id: ids[2], price: 34500 }], paid: 34500 })
  await post('/sales', { party_id: bilal.id, date: day(5), devices: [{ device_id: ids[3], price: 46000 }], paid: 20000, due_date: day(-10) })
  if (pur) await post('/sales', { party_id: usman.id, date: day(2), devices: [{ device_id: pur.lines[0].device_id, price: 32500 }], paid: 32500 }).catch(() => undefined)
  await post('/sales', { date: day(1), devices: [{ device_id: ids[4], price: 61000 }], paid: 61000 }).catch(() => undefined)
  const lastSale = await post('/sales', { party_id: ali.id, devices: [{ device_id: ids[0], price: 99000 }], misc: [{ description: 'Silicone cover', qty: 1, unit_price: 650 }], paid: 80000, due_date: day(-7) }).catch((e) => { console.log(e.message); return null })
  await post('/payments', { party_id: bilal.id, direction: 'in', amount: 6000 }).catch(() => undefined)
  await post('/accessories', { name: 'Type-C charger 25W', category: 'charger', price: 1500, reorder_level: 5, opening_qty: 12, opening_cost: 900 })
  // owner addendum 5: a cable with its card, bought by the dozen twice, some sold — batches, timeline, reports
  const cable = await post('/accessories', { name: 'Baseus Type-C cable 1m', category: 'cable', price: 300, reorder_level: 20, brand: 'Baseus', grade: 'original', color: 'Black', compatible: 'All Type-C phones', wholesale_price: 220, min_price: 200, warranty_days: 30, location: 'Rack A2' })
  await post('/purchases', { kind: 'supplier', party_id: dealer.id, date: day(20), supplier_invoice_no: 'RT-1042', misc: [{ description: cable.name, accessory_id: cable.id, qty: 3, unit: 'dozen', unit_cost: 1200 }], paid: 3600 }).catch((e) => console.log(e.message))
  await post('/purchases', { kind: 'supplier', party_id: dealer.id, date: day(6), supplier_invoice_no: 'RT-1077', misc: [{ description: cable.name, accessory_id: cable.id, qty: 2, unit: 'dozen', unit_cost: 1320 }], extra_costs: 240, paid: 1500 }).catch((e) => console.log(e.message))
  await post('/sales', { party_id: ali.id, date: day(4), misc: [{ description: cable.name, accessory_id: cable.id, qty: 6, unit_price: 300 }], paid: 1800 }).catch(() => undefined)
  await post('/sales', { date: day(1), misc: [{ description: cable.name, accessory_id: cable.id, qty: 4, unit_price: 300 }], paid: 1200 }).catch(() => undefined)
  await post('/accessories', { name: 'Silicone cover iPhone 13', category: 'cover', price: 650, reorder_level: 6, brand: 'Generic', opening_qty: 3, opening_cost: 280 }).catch(() => undefined)
  // owner addendum 6: a SIM tablet with its spec sheet and a used watch with its lock check
  let tabletId = ''
  const sam = brand('Samsung'); const tabModel = sam ? await model(sam, 'Galaxy Tab A9+') : null
  if (sam && tabModel) {
    const tp = await post('/purchases', { kind: 'supplier', party_id: dealer.id, date: day(3), devices: [{ device: { category: 'tablet', cellular: true, imei1: '350123451234560', brand_id: sam.id, model_id: tabModel.id, storage_id: st(128).id, colour_id: col('Black').id, condition: 'box_pack', pta_status: 'pta_approved', ram_gb: 8, warranty_months: 12, warranty_by: 'brand', model_number: 'SM-X216B', specs: { os: 'Android 14', chipset: 'Snapdragon 695', display_in: 11, display_type: 'LCD', refresh_hz: 90, battery_mah: 7040, sim_type: 'nano', camera_rear_mp: 8, camera_front_mp: 5, port: 'Type-C', expandable: true } }, cost: 61000, asking_price: 68500 }], paid: 61000 }).catch((e) => { console.log(e.message); return null })
    tabletId = tp?.lines?.[0]?.device_id ?? ''
  }
  const apple = brand('Apple'); const watchModel = apple ? await model(apple, 'Watch Series 9') : null
  let watchId = ''
  if (apple && watchModel) watchId = (await post('/devices/opening-stock', { category: 'watch', cellular: false, serial: 'H4KQ9X2LM1', brand_id: apple.id, model_id: watchModel.id, condition: 'used', grade: 'a', size_mm: 45, battery_health: 92, cost_price: 62000, asking_price: 71000, lock_checks: { activation: 'cleared', paired: 'cleared' }, specs: { os: 'watchOS 10', water: 'WR50', sensors: ['hr', 'spo2', 'ecg'], aod: true } }).catch((e) => { console.log(e.message); return {} })).id ?? ''
  await post('/accessories', { name: 'Tempered glass', category: 'glass', price: 300, reorder_level: 10, opening_qty: 4, opening_cost: 120 }).catch(() => undefined)
  await post('/repairs', { party_id: ali.id, device_desc: 'Samsung A54 — screen', imei: '490154203237526', fault_codes: ['screen'], estimate: 9500, advance: 3000 }).catch(() => undefined)
  const cats = await get('/expenses/categories').catch(() => [])
  const cat = (k) => (Array.isArray(cats) ? cats.find((c) => c.key === k) : null)
  for (const [k, amount, desc, n] of [['electricity', 6200, null, 8], ['tea', 800, null, 3], ['transport', 1500, null, 1]]) {
    if (cat(k)) await post('/expenses', { category_id: cat(k).id, amount, description: desc, date: day(n) }).catch(() => undefined)
  }
  // repair labs (docs/34): one phone back from two labs, one at a lab now (late)
  const zain = await post('/parties', { name: 'Zain Mobile Lab', phone: '03004440002', kinds: ['technician'], address: 'Hall Road, Lahore' })
  const aliLab = await post('/parties', { name: 'Ali Repair Lab', phone: '03004440001', kinds: ['technician'], address: 'Hafeez Centre' })
  const rj1 = await post('/repairs', { party_id: bilal.id, device_desc: 'Redmi Note 12 — no power', imei: '352099001761499', fault_codes: ['dead'], received_accessories: ['sim', 'cover'], estimate: 6000, advance: 1000, promised_at: day(-1) })
  const t1 = await post(`/repairs/${rj1.id}/lab`, { lab_party_id: aliLab.id, problem: 'board check', quoted_cost: 3000, sent_on: day(6), expected_back: day(4) })
  await post(`/repairs/${rj1.id}/lab/${t1.id}/back`, { outcome: 'not_fixed', final_cost: 500, back_on: day(4) })
  const t2 = await post(`/repairs/${rj1.id}/lab`, { lab_party_id: zain.id, problem: 'board repair', quoted_cost: 3500, sent_on: day(4), expected_back: day(2) })
  await post(`/repairs/${rj1.id}/lab/${t2.id}/back`, { outcome: 'fixed', final_cost: 3500, paid_now: 1000, back_on: day(2) })
  const rj2 = await post('/repairs', { party_id: usman.id, device_desc: 'iPhone 11 — screen lines', imei: '356938035643817', fault_codes: ['screen'], received_accessories: ['cover'], estimate: 12500, advance: 3000, promised_at: day(-2) })
  await post(`/repairs/${rj2.id}/lab`, { lab_party_id: zain.id, problem: 'change screen (original)', quoted_cost: 8500, sent_on: day(3), expected_back: day(1) })
  // len-den (docs/32): money lent with a return date, part back; money left with the shop
  const tariq = await post('/parties', { name: 'Tariq Bhai', phone: '03215550009', kinds: ['customer'] })
  await post('/payments', { party_id: tariq.id, direction: 'out', purpose: 'lending', amount: 25000, date: day(20), due_date: day(5), notes: "daughter's fee" })
  await post('/payments', { party_id: tariq.id, direction: 'in', purpose: 'lending', amount: 10000, date: day(4), notes: 'first part back' })
  await post('/payments', { party_id: usman.id, direction: 'in', purpose: 'lending', amount: 15000, date: day(10), notes: 'kept with the shop' })
  // ADR-181: the repairs hub - a laptop ready, a phone given back with money left, one of the shop's own at a lab
  const patch = (p, body) => fetch(`${API}${p}`, { method: 'PATCH', headers: h, body: JSON.stringify(body) })
  const rj3 = await post('/repairs', { party_id: ali.id, device_desc: 'Dell Latitude 5490', device_type: 'laptop', fault_codes: ['battery'], estimate: 7500, advance: 2000, payment: { method: 'online', bank: 'Easypaisa' }, promised_at: day(0) }).catch((e) => console.log(e.message))
  if (rj3) { await patch(`/repairs/${rj3.id}`, { labour: 7500 }); await post(`/repairs/${rj3.id}/status`, { status: 'repaired' }) }
  await patch(`/repairs/${rj1.id}`, { labour: 6000 })
  await post(`/repairs/${rj1.id}/status`, { status: 'repaired' }).catch((e) => console.log(e.message))
  await post(`/repairs/${rj1.id}/deliver`, { paid: 3500 }).catch((e) => console.log(e.message))
  const own = await post('/repairs', { device_id: pur?.lines?.[1]?.device_id, fault_codes: ['camera'], estimate: 2500 }).catch((e) => console.log(e.message))
  if (own) await post(`/repairs/${own.id}/lab`, { lab_party_id: aliLab.id, problem: 'camera glass', quoted_cost: 2500, sent_on: day(2), expected_back: day(-1) })
  // owner 2026-11-08: the bill's QR page and the repair status page, opened from their signed links
  const statusToken = (await get(`/repairs/${rj2.id}`).catch(() => ({}))).status_token ?? ''
  let billToken = ''
  if (lastSale?.id) {
    try {
      billToken = execFileSync(join('..', 'backend', '.venv', 'Scripts', 'python'), ['-c', `import uuid; from app.modules.sales import bill_link; print(bill_link.token(uuid.UUID('${lastSale.id}')))`], { cwd: join('..', 'backend'), env: { ...process.env, PYTHONUTF8: '1' } }).toString().trim()
    } catch (e) { console.log('no bill token', e.message) }
  }
  return { phone: PHONE, deviceId: ids[1], verifyId: ids[5], itemId: cable.id, tabletId, watchId, labId: zain.id, repairId: rj2.id, lendId: tariq.id, saleId: lastSale?.id ?? '', billToken, statusToken, headers: h }
}

async function login(page, locale) {
  await page.addInitScript((l) => localStorage.setItem('locale', l), locale)
  await page.goto(`${WEB}/login`)
  await page.locator('input[type="tel"]').first().fill(PHONE)
  await page.locator('input[type="password"]').fill(PASS)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(/\/$/)
  await page.waitForLoadState('networkidle')
}

async function shots(browser, locale) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  await login(page, locale)
  const take = async (name, path, prep) => {
    if (ONLY && !ONLY.includes(name)) return
    await page.goto(`${WEB}${path}`)
    await page.waitForLoadState('networkidle')
    if (prep) await prep()
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(OUT, `${name}-${locale}.png`) })
  }
  await take('home', '/', async () => { await page.getByRole('button', { name: THIS_MONTH }).first().click().catch(() => undefined); await page.waitForTimeout(700) })
  await take('sale', '/sale/new', async () => { await page.getByRole('button', { name: /Galaxy A55|iPhone 13/ }).first().click(); await page.waitForTimeout(500) })
  await take('stock', '/stock')
  await take('khata', '/khata')
  await take('reports', '/reports')
  await take('invoice', '/invoices')
  await take('audit', '/audit?preset=this_month')
  await take('finance', '/audit/finance?preset=this_month')
  await take('bulk', '/more/bulk', async () => { await page.getByTestId('bulk-page').getByRole('button', { name: /Phones|موبائل/ }).first().click({ timeout: 5000 }).catch(() => undefined); await page.waitForTimeout(400) })
  await take('history', `/stock/${seeded.deviceId}`, async () => { await page.mouse.wheel(0, 1250); await page.waitForTimeout(700) })
  await take('items', `/accessories/${seeded.itemId}`, async () => { await page.mouse.wheel(0, 520); await page.waitForTimeout(600) })
  if (seeded.tabletId) await take('tablet', `/stock/${seeded.tabletId}`, async () => { await page.mouse.wheel(0, 760); await page.waitForTimeout(600) })
  await take('itemreports', '/accessories/reports')
  await take('count', '/stock/count', async () => { for (const code of ['MS000001', 'MS000002', '350123451234560']) { await page.keyboard.type(code, { delay: 5 }); await page.keyboard.press('Enter'); await page.waitForTimeout(500) } await page.getByRole('button', { name: /Check against stock|اسٹاک سے ملائیں|جانچ/ }).first().click().catch(() => undefined); await page.waitForTimeout(900) })
  // the newest round (2026-11-03): repair labs, len-den, the sales report, a "?" opened
  await take('repairjob', `/repairs/${seeded.repairId}`, async () => { await page.mouse.wheel(0, 380); await page.waitForTimeout(600) })
  await take('repairlab', `/repairs/labs/${seeded.labId}`)
  await take('repairhub', '/repairs')
  for (const [name, tab] of [['repairpeople', 'labs'], ['repairmoney', 'money'], ['repairstats', 'stats']]) await take(name, `/repairs?tab=${tab}`)
  await take('auditrepairs', '/audit/repairs?preset=this_month', async () => { await page.mouse.wheel(0, 330); await page.waitForTimeout(600) })
  await take('trade', '/audit/sales?preset=this_month', async () => { await page.mouse.wheel(0, 330); await page.waitForTimeout(600) })
  await take('lending', `/parties/${seeded.lendId}`, async () => { await page.getByTestId('party-lending').scrollIntoViewIfNeeded(); await page.mouse.wheel(0, -90); await page.waitForTimeout(600) })
  await take('help', '/audit?preset=this_month', async () => { await page.locator('[data-help^="audit.overview"]').first().click(); await page.waitForTimeout(700) })
  // owner 2026-11-08: a screen beside every text on the landing page
  await take('books', '/reports', async () => { await page.getByRole('button', { name: /^(Balance|بیلنس)$/ }).first().click(); await page.waitForTimeout(900) })
  await take('appearance', '/more/appearance')
  await take('purchases', '/purchases')
  await take('payments', '/payments')
  await take('expenses', '/expenses')
  await take('hisaab', '/hisaab')
  await take('staff', '/more/staff')
  if (seeded.verifyId) await take('verify', `/stock/${seeded.verifyId}/verify`)
  if (seeded.statusToken) await take('repairlink', `/r/${seeded.statusToken}`)
  if (seeded.billToken) await take('billcheck', `/b/${seeded.billToken}`)
  // owner 2026-11-30: the screens added from 26 to 30 November (bill and sticker designs, staff
  // switches, report choices, the full khata, cash & bank, sale & purchase, stock by dealer, the PIN)
  const api = (method, p, body) => fetch(`${API}${p}`, { method, headers: seeded.headers, body: body ? JSON.stringify(body) : undefined })
  await take('billdesign', '/more/settings', async () => {
    await page.getByTestId('bill-designs').scrollIntoViewIfNeeded()
    await page.getByTestId('bdesign-see-a4-navy').click()
    // the preview is the server's page inside a frame: wait for the bill itself, not only the frame
    await page.frameLocator('[data-testid="bdesign-frame"]').locator('.band h1').waitFor({ timeout: 20000 })
    await page.waitForTimeout(1200)
  })
  await take('stickerdesign', `/stock/${seeded.deviceId}`, async () => {
    await page.getByTestId('sticker-more').click()
    await page.getByTestId('label-design-showcase').click()
    await page.getByTestId('label-designs').scrollIntoViewIfNeeded()
    await page.mouse.wheel(0, -60)
  })
  await take('staffsee', '/more/staff', async () => {
    await api('POST', '/staff', { name: 'Kashif Ali', phone: `038${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, password: 'demo-secret-1', role: 'salesman' })
    await page.reload()
    await page.waitForLoadState('networkidle')
    await page.getByText('Kashif Ali').first().click()
    await page.getByTestId('staff-access').scrollIntoViewIfNeeded()
    await page.getByTestId('access-can_export_share').click().catch(() => undefined)
  })
  await take('reportchoice', '/sales', async () => {
    await page.locator('button:has(svg.lucide-download)').first().click()
    await page.getByTestId('rep-nocost').check().catch(() => undefined)
    await page.getByTestId('rep-cols').click()
    await page.getByTestId('rep-cols-list').waitFor({ timeout: 15000 }).catch(() => undefined)
  })
  await take('fullkhata', `/parties/${seeded.lendId}`)
  await take('cashbank', '/more/cash')
  await take('salepurchase', '/sale-purchase')
  await take('stockhub', '/stock/people')
  // the PIN last: it locks profit and the khata for the pictures above, so it is removed again
  await take('pin', '/', async () => {
    await api('PUT', '/privacy/pin', { pin: '4821' })
    await api('PUT', '/privacy/areas', { pin: '4821', areas: { profit: true, ledger: true } })
    await page.reload()
    await page.waitForLoadState('networkidle')
    await page.getByTestId('home-profit-locked').waitFor({ timeout: 15000 }).catch(() => undefined)
    await page.getByTestId('home-profit-locked').scrollIntoViewIfNeeded().catch(() => undefined)
    await page.mouse.wheel(0, -260)
  })
  if (!ONLY || ONLY.includes('pin')) await api('POST', '/privacy/pin/remove', { pin: '4821' })
  // the printed sale bill with its QR, shown at a readable size
  if (seeded.saleId && (!ONLY || ONLY.includes('bill'))) {
    const html = await (await fetch(`${API}/sales/${seeded.saleId}/receipt?lang=${locale}`, { headers: seeded.headers })).text()
    await page.setContent(html, { waitUntil: 'networkidle' })
    await page.addStyleTag({ content: 'html,body{background:#eef2f7!important}body{padding:18px 0!important}' })
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(OUT, `bill-${locale}.png`) })
  }
  if (ONLY) { await ctx.close(); return }
  // the repair sticker with the fields picked, shown at a readable size
  {
    const q = new URLSearchParams({ ids: seeded.repairId, size: '58x40', copies: '1', fields: 'shop,no,barcode,customer,phone,device,imei,fault,accessories,promised,left', lang: locale })
    const html = await (await fetch(`${API}/labels/repairs?${q}`, { headers: seeded.headers })).text()
    await page.setContent(html, { waitUntil: 'networkidle' })
    await page.addStyleTag({ content: 'body{background:#eef2f7;display:flex;flex-direction:column;align-items:center;padding:60px 0;margin:0}.label{box-shadow:0 6px 18px rgba(14,22,19,.15);background:#fff;transform:scale(1.5);transform-origin:top center}' })
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(OUT, `sticker-${locale}.png`) })
  }
  // the printed stickers: the label page the sheet opens, shown at a readable size
  {
    const ids = [seeded.deviceId, seeded.tabletId, seeded.watchId].filter(Boolean).join(',')
    const q = new URLSearchParams({ ids, size: '50x30', copies: '1', fields: 'shop,name,specs,price,barcode,imei,condition', lang: locale })
    const html = await (await fetch(`${API}/labels/devices?${q}`, { headers: seeded.headers })).text()
    await page.setContent(html, { waitUntil: 'networkidle' })
    await page.addStyleTag({ content: 'body{background:#eef2f7;display:flex;flex-direction:column;align-items:center;gap:18px;padding:40px 0;margin:0}.label{box-shadow:0 6px 18px rgba(14,22,19,.15);background:#fff;transform:scale(1.55);transform-origin:top center;margin-bottom:105px}' })
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(OUT, `label-${locale}.png`) })
  }
  await ctx.close()
}

// the web application on a laptop (the side menu with F-keys shows from 1024px)
async function webShots(browser, locale) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 })
  const page = await ctx.newPage()
  await login(page, locale)
  let take = async (name, path, prep) => {
    await page.goto(`${WEB}${path}`)
    await page.waitForLoadState('networkidle')
    if (prep) await prep()
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(OUT, `web-${name}-${locale}.png`) })
  }
  const webTake = take
  take = async (name, path, prep) => { if (!ONLY || ONLY.includes(`web-${name}`)) await webTake(name, path, prep) }
  await take('home', '/', async () => { await page.getByRole('button', { name: THIS_MONTH }).first().click().catch(() => undefined); await page.waitForTimeout(700) })
  await take('sale', '/sale/new', async () => { await page.getByRole('button', { name: /Galaxy A55|iPhone 13/ }).first().click(); await page.waitForTimeout(500) })
  await take('stock', '/stock')
  await take('khata', '/khata')
  await take('reports', '/reports')
  await take('invoice', '/invoices')
  await take('audit', '/audit?preset=this_month')
  await take('finance', '/audit/finance?preset=this_month')
  await take('bulk', '/more/bulk', async () => { await page.getByTestId('bulk-page').getByRole('button', { name: /Phones|موبائل/ }).first().click({ timeout: 5000 }).catch(() => undefined); await page.waitForTimeout(400) })
  await take('items', `/accessories/${seeded.itemId}`)
  await take('repairs', '/audit/repairs?preset=this_month')
  await take('repairhub', '/repairs')
  await take('trade', '/audit/sales?preset=this_month')
  await take('repairlab', `/repairs/labs/${seeded.labId}`)
  // owner 2026-11-08: the balance sheet, the Appearance page and the Bold design of the dashboard
  await take('books', '/reports', async () => { await page.getByRole('button', { name: /^(Balance|بیلنس)$/ }).first().click(); await page.waitForTimeout(900) })
  await take('appearance', '/more/appearance')
  await page.evaluate(() => { const k = 'mobileshop.look'; const v = JSON.parse(localStorage.getItem(k) || '{"state":{}}'); v.state = { ...v.state, layout: 'bold' }; localStorage.setItem(k, JSON.stringify(v)) })
  await take('bold', '/', async () => { await page.getByRole('button', { name: THIS_MONTH }).first().click().catch(() => undefined); await page.waitForTimeout(900) })
  await ctx.close()
}

async function video(browser) {
  const dir = join(OUT, '_video')
  mkdirSync(dir, { recursive: true })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, recordVideo: { dir, size: { width: 390, height: 844 } } })
  const page = await ctx.newPage()
  const pause = (ms) => page.waitForTimeout(ms)
  await login(page, 'en')
  await pause(2500)
  await page.getByRole('link', { name: /^Sell/ }).click()
  await pause(1800)
  await page.getByRole('button', { name: /Galaxy A55/ }).first().click()
  await pause(2200)
  await page.mouse.wheel(0, 500)
  await pause(1500)
  const skip = page.getByRole('button', { name: /Skip, I know this person|Skip and sell/ })
  if (await skip.count()) { await skip.click(); await pause(1200) }
  await page.getByRole('button', { name: 'Complete sale' }).click()
  await pause(2000)
  const confirm = page.getByRole('button', { name: 'Confirm and make the bill' })
  if (await confirm.count()) { await confirm.click(); await pause(3000) }
  await page.goto(`${WEB}/audit?preset=this_month`)
  await pause(3000)
  await page.goto(`${WEB}/stock`)
  await pause(2500)
  await page.goto(`${WEB}/khata`)
  await pause(2500)
  await page.goto(`${WEB}/hisaab`)
  await pause(3000)
  await page.goto(`${WEB}/reports`)
  await pause(2500)
  // the newest round: repair labs, a lab's record, the repairs audit, a "?" with its example
  await page.goto(`${WEB}/repairs?tab=labs`)
  await pause(2200)
  await page.goto(`${WEB}/repairs/labs/${seeded.labId}`)
  await pause(2500)
  await page.goto(`${WEB}/audit/repairs?preset=this_month`)
  await pause(2500)
  await page.goto(`${WEB}/audit?preset=this_month`)
  await pause(1200)
  await page.locator('[data-help^="audit.overview"]').first().click().catch(() => undefined)
  await pause(3000)
  await ctx.close()
  const files = readdirSync(dir).filter((f) => f.endsWith('.webm')).map((f) => join(dir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  if (!files.length) return
  const webm = join(OUT, 'demo.webm')
  copyFileSync(files[0], webm)
  // Safari needs mp4: try Playwright's ffmpeg (it may lack an H.264 encoder; then webm only)
  const ff = [process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright', 'ffmpeg-1011', 'ffmpeg-win64.exe'), process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright', 'ffmpeg-1010', 'ffmpeg-win64.exe')].filter((p) => p && existsSync(p))
  for (const bin of ff) {
    try {
      execFileSync(bin, ['-y', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(OUT, 'demo.mp4')], { stdio: 'ignore' })
      console.log('mp4 ok')
      break
    } catch {
      console.log('no mp4 (ffmpeg without H.264); webm only')
    }
  }
}

const browser = await chromium.launch()
let seeded = { phone: PHONE, verifyId: '', saleId: '', billToken: '', statusToken: '', deviceId: '', itemId: '', tabletId: '', watchId: '', labId: '', repairId: '', lendId: '', headers: {} }
const only = process.argv[2] // "shots" skips the video
// LANDING_ONLY=books,bill,web-books retakes just those screens (both languages), no video
const ONLY = process.env.LANDING_ONLY ? process.env.LANDING_ONLY.split(',') : null
try {
  seeded = await seed()
  const langs = process.env.LANDING_LANG ? [process.env.LANDING_LANG] : ['en', 'ur']
  for (const l of langs) await shots(browser, l)
  for (const l of langs) await webShots(browser, l)
  if (only !== 'shots' && !ONLY) await video(browser)
  console.log('done', readdirSync(OUT))
} finally {
  await browser.close()
}
