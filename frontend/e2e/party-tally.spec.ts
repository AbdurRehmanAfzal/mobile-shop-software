/** ADR-186 (shopkeepers 2026-12-17): a dealer's ledger report for the phones in the shop / sold /
 *  returned only, with every fact of a phone; and that person's own stock tally sheet beside it. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(300_000)
function imei(base: string): string {
  const d = base.split('').map(Number)
  let sum = 0
  for (let i = 0; i < 14; i++) { let x = d[i]; if (i % 2 === 1) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return base + String((10 - (sum % 10)) % 10)
}
const over = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('only the phones wanted: the ledger report and the person’s tally sheet', async ({ page, request, context }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Tally Mobiles', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const dealer = await post('/parties', { name: 'Premium Phones', phone: '03235550811', kinds: ['supplier'] })
  const cust = await post('/parties', { name: 'Usman Tariq', phone: '03215550812', kinds: ['customer'] })
  const brands = await get('/catalogue/brands')
  const storages = await get('/catalogue/storages')
  const colours = await get('/catalogue/colours')
  const stamp = String(Date.now()).slice(-4)
  const ids: string[] = []
  let n = 0
  const phones: string[] = []
  for (const name of ['Samsung', 'Nokia']) {
    const b = brands.find((x: { name: string }) => x.name === name)
    const ms = await get(`/catalogue/models?brand_id=${b.id}`)
    const devices = [0, 1, 2].map((k) => { const im = imei(`35699${stamp}${n++}0811`.slice(0, 14)); phones.push(im); return { device: { imei1: im, brand_id: b.id, model_id: ms[k % 2].id, condition: 'box_pack', pta_status: k ? 'non_pta' : 'pta_approved', sim_lock: 'unlocked', ram_gb: 12, battery_health: 97, storage_id: storages[storages.length - 1].id, colour_id: colours[k].id, location: 'Shelf 4' }, cost: 130000 + n * 1000, asking_price: 145000 + n * 1000 } })
    const pur = await post('/purchases', { kind: 'supplier', party_id: dealer.id, paid: 20000, method: 'cash', devices })
    ids.push(...pur.lines.map((l: { device_id: string }) => l.device_id))
    if (name === 'Nokia') await post('/returns/purchase', { purchase_id: pur.id, line_ids: [pur.lines[2].id] })
  }
  await post('/sales', { party_id: cust.id, devices: [{ device_id: ids[0], price: 150000 }], paid: 50000 })

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  await page.goto(`/parties/${dealer.id}`)

  // the full ledger report, then only what is in the shop
  await page.getByTestId('pkh-report-open').click()
  const frame = page.getByTestId('pkh-rep-frame')
  await expect(frame).toHaveAttribute('srcdoc', /12GB RAM/, { timeout: 30_000 })
  await expect(page.getByTestId('pkh-rep-state-in_shop')).toContainText('4')
  await page.getByTestId('pkh-rep-state-in_shop').click()
  await expect(frame).toHaveAttribute('srcdoc', /Only these phones/)
  let doc = (await frame.getAttribute('srcdoc'))!
  expect(doc).toContain(phones[1]); expect(doc).not.toContain(phones[0]); expect(doc).not.toContain(phones[5])
  expect(doc).not.toContain('Every entry') // the whole account's; a tick brings it back
  await page.screenshot({ path: 'test-results/ptl-report.png' })
  await page.getByTestId('pkh-col-units-battery').click()
  await expect(frame).not.toHaveAttribute('srcdoc', /97%/)
  await page.getByTestId('pkh-rep-state-all').click()
  await expect(frame).toHaveAttribute('srcdoc', /Every entry/)
  const shot = async (html: string, name: string) => { const p = await context.newPage(); await p.setViewportSize({ width: 794, height: 1123 }); await p.setContent(html); await p.waitForTimeout(500); await p.screenshot({ path: `test-results/${name}.png`, fullPage: true }); expect(await p.evaluate(() => Math.max(...Array.from(document.querySelectorAll('table')).map((t) => t.getBoundingClientRect().width - t.parentElement!.getBoundingClientRect().width))), name).toBeLessThanOrEqual(1); await p.close() }
  await shot((await frame.getAttribute('srcdoc'))!, 'ptl-a4-khata')
  // every fact shown: still inside the A4 page
  for (const c of ['battery', 'region', 'code', 'shelf']) await page.getByTestId(`pkh-col-units-${c}`).click()
  await expect(frame).toHaveAttribute('srcdoc', /Shelf 4/)
  await shot((await frame.getAttribute('srcdoc'))!, 'ptl-a4-khata-all')
  await page.getByTestId('pkh-rep-close').click()

  // the dealer's own tally sheet: what is in the shop, as the shop's sheet
  await page.getByTestId('pkh-tally-open').click()
  const sheet = page.getByTestId('ptl-frame')
  await expect(sheet).toHaveAttribute('srcdoc', /Premium Phones/, { timeout: 30_000 })
  doc = (await sheet.getAttribute('srcdoc'))!
  expect(doc).toContain('Counted by'); expect(doc).toContain(phones[1]); expect(doc).not.toContain(phones[0])
  await page.screenshot({ path: 'test-results/ptl-window.png' })
  await shot(doc, 'ptl-a4-tally')
  await page.getByTestId('ptl-state-in_shop').click()
  await page.getByTestId('ptl-state-sold').click()
  await page.getByTestId('ptl-state-returned').click()
  await expect(sheet).toHaveAttribute('srcdoc', new RegExp(phones[5]))
  doc = (await sheet.getAttribute('srcdoc'))!
  expect(doc).toContain(phones[0]); expect(doc).not.toContain(phones[1])
  await page.getByTestId('ptl-col-cost').click()
  await expect(sheet).not.toHaveAttribute('srcdoc', />Cost</)
  const [x] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ptl-xlsx').click()])
  expect(x.suggestedFilename()).toMatch(/\.xlsx$/)
  await page.getByTestId('ptl-wa').click()
  await expect(page.getByTestId('sheet-panel')).toContainText('WhatsApp')
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'test-results/ptl-wa.png' })
  await page.keyboard.press('Escape')

  // a customer's: the phones sold to them; on a phone, in Urdu, nothing too wide
  await page.evaluate(() => { localStorage.setItem('locale', 'ur'); localStorage.removeItem('mobileshop.tallyHide') })
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`/parties/${cust.id}`)
  await page.getByTestId('pkh-tally-open').click()
  await expect(sheet).toHaveAttribute('srcdoc', new RegExp(phones[0]), { timeout: 30_000 })
  expect(await over(page)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/ptl-phone-ur.png' })
})
