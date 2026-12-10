/** ADR-175 (owner 2026-12-10): a mistake is noticed at any time — the cost and the asking price of
 *  a phone are corrected also after it was sold; the sale's profit follows, the bill does not. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(180_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

async function login(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()
}

test('a sold phone: its cost and its asking price are still corrected', async ({ browser, request }) => {
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Late Fix', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const brand = (await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()).find((b: { name: string }) => b.name === 'Nokia')
  const model = (await (await request.get(`/api/v1/catalogue/models?brand_id=${brand.id}&q=105`, { headers: h })).json())[0]
  // entered as old stock with one zero too many, then sold
  const dev = await (await request.post('/api/v1/devices/opening-stock', { headers: h, data: { imei1: '490154203237518', brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved', cost_price: 8000, asking_price: 9500 } })).json()
  const sale = await (await request.post('/api/v1/sales', { headers: h, data: { devices: [{ device_id: dev.id, price: 9000 }], paid: 9000 } })).json()
  expect(sale.profit).toBe('1000.00')

  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const page = await ctx.newPage()
  await login(page, ph, 'e2e-secret-1')

  // the old stock list offers the correction on a sold phone too
  await page.goto('/stock/old')
  await expect(page.getByTestId('ostk-row')).toContainText('Sold')
  await page.getByTestId('ostk-cost-fix').click()
  const sheet = page.getByTestId('cost-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.getByTestId('cost-sold-note')).toContainText('already sold')
  await page.getByTestId('cost-new').fill('800')
  await sheet.getByLabel('Reason').fill('one zero too many')
  await page.screenshot({ path: 'test-results/cost-after-sale.png', fullPage: true })
  await page.getByTestId('cost-save').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('dline-cost')).toContainText('800')

  // the sale earned 8,200, and the customer's bill is what it was
  const after = await (await request.get(`/api/v1/sales/${sale.id}`, { headers: h })).json()
  expect(after.profit).toBe('8200.00')
  expect(after.total).toBe(sale.total)
  expect((await (await request.get('/api/v1/reports/trial-balance', { headers: h })).json()).balanced).toBe(true)

  // "Edit all details" on the sold phone shows the corrected cost and still opens the correction
  await page.getByRole('button', { name: 'Edit all details' }).click()
  await expect(page.getByTestId('edit-cost')).toContainText('800')
  await page.keyboard.press('Escape')

  // the asking price typed wrongly is corrected too
  await page.getByRole('button', { name: 'Change', exact: true }).first().click()
  await page.getByLabel('Asking price').fill('9000')
  await page.getByLabel('Reason').fill('typed wrongly')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(async () => (await (await request.get(`/api/v1/devices/${dev.id}`, { headers: h })).json()).asking_price).toBe('9000.00')
  await ctx.close()
})
