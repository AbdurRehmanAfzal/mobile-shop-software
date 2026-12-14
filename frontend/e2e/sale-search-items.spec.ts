/** ADR-176 (shopkeepers 2026-12-14): in the sale, an accessory typed by name is found in the same
 *  search as the phones, and "Accessories" is a pill of its own beside Mobile / Tablet / Watch. */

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

test('the sale finds an accessory by name, and Accessories has its own pill', async ({ browser, request }) => {
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Sale Search', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const brand = (await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()).find((b: { name: string }) => b.name === 'Nokia')
  const model = (await (await request.get(`/api/v1/catalogue/models?brand_id=${brand.id}&q=105`, { headers: h })).json())[0]
  await request.post('/api/v1/devices/opening-stock', { headers: h, data: { imei1: '490154203237518', brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved', cost_price: 800, asking_price: 1500 } })
  expect((await request.post('/api/v1/accessories', { headers: h, data: { name: 'Type-C charger', category: 'charger', price: 800, opening_qty: 6, opening_cost: 300 } })).ok()).toBeTruthy()
  expect((await request.post('/api/v1/accessories', { headers: h, data: { name: 'Glass protector', category: 'protector', price: 300, opening_qty: 20, opening_cost: 80 } })).ok()).toBeTruthy()

  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const page = await ctx.newPage()
  await login(page, ph, 'e2e-secret-1')
  await page.goto('/sale/new')

  // nothing typed: the phones as before, no accessories mixed in
  const box = page.getByPlaceholder('IMEI, model, name, phone or accessory')
  await expect(box).toBeVisible()
  await expect(page.getByText('490154203237518')).toBeVisible()
  await expect(page.getByTestId('sale-item-hits')).toHaveCount(0)

  // an accessory's name in the same search
  await box.fill('charger')
  const hits = page.getByTestId('sale-item-hits')
  await expect(hits).toContainText('Type-C charger')
  await expect(hits).toContainText('In stock: 6')
  await expect(hits).not.toContainText('Glass protector')
  await page.screenshot({ path: 'test-results/sale-search-items.png', fullPage: true })

  // the pill of its own: every sellable accessory, and the search narrows it
  await box.fill('')
  await page.getByTestId('sale-cat-items').click()
  await expect(page.getByTestId('sale-cat-items')).toHaveText('Accessories')
  await expect(hits).toContainText('Type-C charger')
  await expect(hits).toContainText('Glass protector')
  await expect(page.getByText('490154203237518')).toHaveCount(0)
  await box.fill('glass')
  await expect(hits).not.toContainText('Type-C charger')
  await page.screenshot({ path: 'test-results/sale-items-pill.png', fullPage: true })

  // a tap puts it on the bill, at its price, like the picker does
  await hits.getByText('Glass protector').click()
  await expect(page.getByText('Glass protector').first()).toBeVisible()
  await expect(page.getByLabel('Unit price').or(page.getByLabel(/price/i)).first()).toHaveValue('300')
  await ctx.close()
})
