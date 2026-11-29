/** ADR-150 (shopkeepers 2026-11-29): the sale bill in several designs. Settings → Bill design: six
 *  looks for the A4 page and six for the 80 mm slip; "See" shows the shop's own last bill; the
 *  choice is used by the next print; every design is the server's page and carries the same bill.
 *  A picture of each design is saved to test-results/bill-<paper>-<design>.png. */

import { expect, test } from '@playwright/test'

test.setTimeout(300_000)

function imei(base: string): string {
  const d = base.split('').map(Number)
  let sum = 0
  for (let i = 0; i < d.length; i++) { let x = d[d.length - 1 - i]; if (i % 2 === 0) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return base + ((10 - (sum % 10)) % 10)
}

const A4 = ['classic', 'navy', 'minimal', 'tax', 'bilingual', 'inspection']
const SLIP = ['classic', 'sharp', 'barcode', 'compact', 'bilingual', 'warranty']

test('bill designs: choose, preview, print', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Design Mobiles', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const patch = await request.patch('/api/v1/shops/current', { headers: h, data: { name_ur: 'ڈیزائن موبائلز', city: 'Faisalabad', address: 'Shop 14, Main Mobile Market', phone: '03004770324', ntn: '1234567-8', terms: 'No return after 7 days. Warranty by the company.', terms_ur: 'سات دن کے بعد واپسی نہیں ہوگی۔ وارنٹی کمپنی کی ذمہ داری ہے۔', opening_hours: '11 am–10 pm, Friday closed', bank_details: { wallet: 'Easypaisa 0300 1234567' }, print_prefs: { bank: true } } })
  expect(patch.ok(), await patch.text()).toBeTruthy()
  const cust = await post('/parties', { name: 'Faisal Ahmed', phone: '03218654321', kinds: ['customer'] })
  const dealer = await post('/parties', { name: 'Bilal Traders', phone: '03215550811', kinds: ['supplier'] })
  const nokia = (await get('/catalogue/brands')).find((x: { name: string }) => x.name === 'Nokia')
  const model = (await get(`/catalogue/models?brand_id=${nokia.id}`))[0]
  const stamp = String(Date.now()).slice(-4)
  const code = imei(`35096${stamp}01553`.slice(0, 14))
  const pur = await post('/purchases', { kind: 'supplier', party_id: dealer.id, paid: 40000, method: 'cash', devices: [{ device: { imei1: code, brand_id: nokia.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 40000, asking_price: 55000 }] })
  const sale = await post('/sales', { party_id: cust.id, devices: [{ device_id: pur.lines[0].device_id, price: 55000 }], paid: 50000 })

  // every design is the server's page of the same bill
  const shot = await page.context().newPage()
  for (const [paper, fmt, list, w] of [['a4', 'a4', A4, 794], ['80', 'thermal', SLIP, 310]] as const) {
    for (const d of list) {
      const r = await request.get(`/api/v1/sales/${sale.id}/receipt?format=${fmt}&lang=en&design=${d}`, { headers: h })
      expect(r.ok(), `${paper} ${d}`).toBeTruthy()
      const html = await r.text()
      for (const must of [sale.no, code, '55,000', '50,000', '5,000', 'Faisal Ahmed']) expect(html, `${paper} ${d} ${must}`).toContain(must)
      await shot.setViewportSize({ width: w, height: fmt === 'a4' ? 1123 : 900 })
      await shot.setContent(html, { waitUntil: 'load' })
      // nothing runs off the paper
      const over = await shot.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(over, `${paper} ${d} is wider than its paper`).toBeLessThanOrEqual(2)
      await shot.screenshot({ path: `test-results/bill-${paper}-${d}.png`, fullPage: true })
    }
  }
  await shot.close()

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })

  await page.goto('/more/settings')
  const card = page.getByTestId('bill-designs')
  await card.scrollIntoViewIfNeeded()
  // Classic is chosen until the shop chooses
  await expect(card.getByTestId('bdesign-a4-classic')).toHaveAttribute('data-on', 'true')
  for (const d of A4) await expect(card.getByTestId(`bdesign-a4-${d}`)).toBeVisible()
  // "See": the shop's own last bill in that design
  await card.getByTestId('bdesign-see-a4-navy').click()
  const frame = page.frameLocator('[data-testid="bdesign-frame"]')
  await expect(frame.locator('.band')).toContainText('Design Mobiles', { timeout: 30_000 })
  await expect(frame.locator('body')).toContainText(sale.no)
  await page.screenshot({ path: 'test-results/bill-design-preview.png' })
  await page.getByRole('button', { name: 'Close' }).click()
  // choose it: the next print uses it without asking
  await card.getByTestId('bdesign-a4-navy').getByRole('button').first().click()
  await expect(card.getByTestId('bdesign-a4-navy')).toHaveAttribute('data-on', 'true', { timeout: 30_000 })
  expect(await (await request.get(`/api/v1/sales/${sale.id}/receipt?format=a4&lang=en`, { headers: h })).text()).toContain('class="band')
  // the slip has its own choice
  await card.getByRole('button', { name: '80 mm slip' }).click()
  await expect(card.getByTestId('bdesign-80-classic')).toHaveAttribute('data-on', 'true')
  await card.getByTestId('bdesign-80-barcode').getByRole('button').first().click()
  await expect(card.getByTestId('bdesign-80-barcode')).toHaveAttribute('data-on', 'true', { timeout: 30_000 })
  expect(await (await request.get(`/api/v1/sales/${sale.id}/receipt?format=thermal&lang=en`, { headers: h })).text()).toContain('class="billbars')
  await card.screenshot({ path: 'test-results/bill-design-card.png' })
  // after a reload the choices are still there
  await page.reload()
  await expect(page.getByTestId('bdesign-a4-navy')).toHaveAttribute('data-on', 'true', { timeout: 60_000 })
})
