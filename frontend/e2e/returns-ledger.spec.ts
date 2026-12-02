/** ADR-160: the sale-returns list and the purchase-returns list — each on its own, with filters,
 *  the money of the list, the same returns by brand and model and by person, and a file. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const IMEIS = ['490154203237518', '356938035643809', '356789104552375', '351756051523999']
test.setTimeout(120_000)

async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
}

test('the two return lists with filters, groups and a file', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Return Lists Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()

  const h = { Authorization: `Bearer ${await token(page)}` }
  const post = async (url: string, data: unknown) => { const r = await request.post(url, { headers: h, data }); expect(r.status(), await r.text()).toBe(201); return r.json() }
  const brands = await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()
  const pickModel = async (name: string) => { const b = brands.find((x: { name: string }) => x.name === name); const m = await (await request.get(`/api/v1/catalogue/models?brand_id=${b.id}`, { headers: h })).json(); return { brand_id: b.id, model_id: m[0].id } }
  const nokia = await pickModel('Nokia')
  const samsung = await pickModel('Samsung')
  const dealer = await post('/api/v1/parties', { name: 'Rehman Traders', phone: '03005555555', kinds: ['supplier'] })
  const buyer = await post('/api/v1/parties', { name: 'City Mobile', phone: '03004441111', kinds: ['shop'] })
  const cust = await post('/api/v1/parties', { name: 'Ahmed Khan', phone: '03219876543', kinds: ['customer'] })
  const dev = (imei: string, m: { brand_id: string; model_id: string }) => ({ imei1: imei, ...m, condition: 'box_pack', pta_status: 'pta_approved' })
  const pur = await post('/api/v1/purchases', { kind: 'supplier', party_id: dealer.id, devices: [{ device: dev(IMEIS[0], nokia), cost: 4000 }, { device: dev(IMEIS[2], samsung), cost: 30000 }, { device: dev(IMEIS[3], nokia), cost: 4000 }], paid: 20000 })
  const id = Object.fromEntries(pur.lines.map((l: { imei1: string; device_id: string }) => [l.imei1, l.device_id]))
  const s1 = await post('/api/v1/sales', { party_id: cust.id, devices: [{ device_id: id[IMEIS[0]], price: 5000 }], paid: 2000 })
  const s2 = await post('/api/v1/sales', { party_id: buyer.id, devices: [{ device_id: id[IMEIS[2]], price: 35000 }], paid: 35000 })
  await post('/api/v1/returns/sale', { invoice_id: s1.id, line_ids: [s1.lines[0].id], settlement: 'credit', reason_code: 'fault' })
  await post('/api/v1/returns/sale', { invoice_id: s2.id, line_ids: [s2.lines[0].id], settlement: 'refund', refund_amount: 34000, kept_amount: 1000, reason_code: 'changed_mind' })
  const back = pur.lines.find((l: { imei1: string }) => l.imei1 === IMEIS[3])
  await post('/api/v1/returns/purchase', { purchase_id: pur.id, line_ids: [back.id], refund_amount: 0 })

  // from the Return screen: each kind has its own list
  await page.goto('/returns/new')
  await expect(page.getByTestId('ret-hub-buy-list')).toBeVisible()
  await page.getByTestId('ret-hub-sale-list').click()
  await expect(page).toHaveURL(/\/returns\/sale$/)
  const tiles = page.getByTestId('retl-tiles')
  await expect(page.getByTestId('retl-row')).toHaveCount(2)
  await expect(tiles).toContainText('40,000')
  await expect(tiles).toContainText('34,000')
  await expect(tiles).toContainText('5,000') // went to the khata
  await page.screenshot({ path: 'test-results/retl-sale.png', fullPage: true })

  // dealers only; then one brand; the tiles follow the list
  await page.getByTestId('retl-who-dealer').click()
  await expect(page.getByTestId('retl-row')).toHaveCount(1)
  await expect(page.getByTestId('retl-rows')).toContainText('City Mobile')
  await expect(tiles).toContainText('35,000')
  await page.getByTestId('retl-clear').click()
  await page.getByTestId('retl-brand').selectOption('Nokia')
  await expect(page.getByTestId('retl-row')).toHaveCount(1)
  await expect(page.getByTestId('retl-rows')).toContainText(IMEIS[0])
  await page.getByTestId('retl-clear').click()

  // by brand and model; a model opens the list on it
  await page.getByTestId('retl-view-brands').click()
  await expect(page.getByTestId('retl-brands')).toContainText('Samsung')
  await expect(page.getByTestId('retl-brands')).toContainText('Nokia')
  await page.screenshot({ path: 'test-results/retl-brands.png', fullPage: true })
  // by person, with the khata now
  await page.getByTestId('retl-view-people').click()
  await expect(page.getByTestId('retl-person')).toHaveCount(2)
  await expect(page.getByTestId('retl-people')).toContainText('Ahmed Khan')
  await page.screenshot({ path: 'test-results/retl-people.png', fullPage: true })

  // the file: the server's, as filtered
  const csv = await request.get('/api/v1/returns/ledger/sheet?side=sale&format=csv&who=dealer', { headers: h })
  expect(csv.ok()).toBeTruthy()
  const text = await csv.text()
  expect(text).toContain('City Mobile')
  expect(text).not.toContain('Ahmed Khan')
  expect(text).toContain('Total of the list')

  // the other list
  await page.getByTestId('retl-side-purchase').click()
  await expect(page).toHaveURL(/\/returns\/purchase$/)
  await expect(page.getByTestId('retl-row')).toHaveCount(1)
  await expect(page.getByTestId('retl-rows')).toContainText('Rehman Traders')
  await expect(page.getByTestId('retl-tiles')).toContainText('4,000')
  await page.getByTestId('retl-view-people').click()
  await expect(page.getByTestId('retl-people')).toContainText('14,000') // 38,000 bought, 20,000 paid, 4,000 returned: what the shop still owes him
  await page.screenshot({ path: 'test-results/retl-purchase.png', fullPage: true })

  // the Reports page lists both
  await page.goto('/reports')
  await expect(page.getByText('Sale returns list').first()).toBeVisible()
  await expect(page.getByText('Purchase returns list').first()).toBeVisible()
})
