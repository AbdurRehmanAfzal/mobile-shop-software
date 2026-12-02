/** ADR-161: the slip of a return, 80 mm or A4 — offered when a return to the seller is saved, in
 *  the returns report's sheet and on the return lists; the pages themselves are the server's. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const A = '490154203237518'
const B = '356938035643809'
test.setTimeout(120_000)

async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
}

test('a return has a slip in two sizes', async ({ page, request, browser }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Slip Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()

  const h = { Authorization: `Bearer ${await token(page)}` }
  const post = async (url: string, data: unknown) => { const r = await request.post(url, { headers: h, data }); expect(r.status(), await r.text()).toBe(201); return r.json() }
  const brands = await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()
  const sam = brands.find((x: { name: string }) => x.name === 'Samsung')
  const models = await (await request.get(`/api/v1/catalogue/models?brand_id=${sam.id}`, { headers: h })).json()
  const dev = (imei: string) => ({ imei1: imei, brand_id: sam.id, model_id: models[0].id, condition: 'box_pack', pta_status: 'pta_approved' })
  const dealer = await post('/api/v1/parties', { name: 'Rehman Traders', phone: '03005555555', kinds: ['supplier'] })
  const cust = await post('/api/v1/parties', { name: 'Ahmed Khan', phone: '03219876543', kinds: ['customer'] })
  const pur = await post('/api/v1/purchases', { kind: 'supplier', party_id: dealer.id, devices: [{ device: dev(A), cost: 30000 }, { device: dev(B), cost: 30000 }], paid: 40000 })
  const s1 = await post('/api/v1/sales', { party_id: cust.id, devices: [{ device_id: pur.lines[0].device_id, price: 35000 }], paid: 35000 })
  const ret = await post('/api/v1/returns/sale', { invoice_id: s1.id, line_ids: [s1.lines[0].id], settlement: 'refund', refund_amount: 34000, kept_amount: 1000, reason_code: 'changed_mind' })

  // a return to the seller: once saved, the slip is offered before the sheet closes
  await page.goto(`/purchases/${pur.id}?return=1&line=${pur.lines[1].id}`)
  await page.getByTestId('pret-confirm').click()
  await page.getByTestId('pret-confirm-final').click()
  const done = page.getByTestId('pret-done')
  await expect(done).toBeVisible()
  await expect(done.getByTestId('return-slip-80')).toBeVisible()
  await expect(done.getByTestId('return-slip-a4')).toBeVisible()
  await page.screenshot({ path: 'test-results/return-slip-done.png' })
  await page.getByTestId('pret-done-close').click()
  await expect(done).toBeHidden()

  // any time later: in the returns report's sheet and on the list
  await page.goto('/returns')
  await page.getByTestId('ret-row').first().getByRole('button').first().click()
  await expect(page.getByTestId('ret-detail').getByTestId('return-slip-80')).toBeVisible()
  await page.goto('/returns/sale')
  await expect(page.getByTestId('retl-row').first().getByTestId('return-slip-a4')).toBeVisible()

  // the pages themselves
  const view = await browser.newPage({ viewport: { width: 420, height: 760 } })
  const slip = await (await request.get(`/api/v1/returns/${ret.id}/receipt?format=thermal&lang=en`, { headers: h })).text()
  expect(slip).toContain('Sale return')
  expect(slip).toContain('Slip Shop')
  await view.setContent(slip)
  await view.screenshot({ path: 'test-results/return-slip-80-en.png' })
  await view.setContent(await (await request.get(`/api/v1/returns/${ret.id}/receipt?format=thermal&lang=ur`, { headers: h })).text())
  await view.screenshot({ path: 'test-results/return-slip-80-ur.png' })
  await view.setViewportSize({ width: 820, height: 900 })
  const rows = await (await request.get('/api/v1/returns?kind=purchase', { headers: h })).json()
  const a4 = await (await request.get(`/api/v1/returns/${rows[0].id}/receipt?format=a4&lang=en`, { headers: h })).text()
  expect(a4).toContain('Purchase return')
  expect(a4).toContain('Rehman Traders')
  await view.setContent(a4)
  await view.screenshot({ path: 'test-results/return-slip-a4-en.png' })
  await view.close()
})
