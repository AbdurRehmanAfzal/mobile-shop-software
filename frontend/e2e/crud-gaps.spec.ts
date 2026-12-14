/** ADR-177 (owner 2026-12-14): the two entries that could be made but not put right — a closed
 *  day (count it again, open it again) and an amanat still out (its return date and note). */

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

test('a closed day is counted again and opened again; an amanat\'s date is corrected', async ({ browser, request }) => {
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Fix It Later', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const brand = (await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()).find((b: { name: string }) => b.name === 'Nokia')
  const model = (await (await request.get(`/api/v1/catalogue/models?brand_id=${brand.id}&q=105`, { headers: h })).json())[0]
  const dev = await (await request.post('/api/v1/devices/opening-stock', { headers: h, data: { imei1: '490154203237518', brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved', cost_price: 800, asking_price: 1500 } })).json()
  const shop = await (await request.post('/api/v1/parties', { headers: h, data: { kinds: ['shop'], name: 'Bilal Mobiles', phone: '03001237777' } })).json()
  expect((await request.post('/api/v1/loans', { headers: h, data: { device_id: dev.id, party_id: shop.id } })).ok()).toBeTruthy()
  // the day closed with a wrong count
  expect((await request.post('/api/v1/expenses/day-close', { headers: h, data: { counted: 5000 } })).ok()).toBeTruthy()

  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const page = await ctx.newPage()
  await login(page, ph, 'e2e-secret-1')

  // the closed day is listed, counted again, then opened again
  await page.goto('/expenses')
  await page.getByRole('button', { name: 'Close the day' }).first().click()
  const row = page.getByTestId('day-close-row')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('5,000')
  await row.getByTestId('day-recount').click()
  await page.getByTestId('day-recount-amount').fill('0')
  await page.getByTestId('day-recount-save').click()
  await expect(row).not.toContainText('5,000')
  await page.screenshot({ path: 'test-results/day-closes.png', fullPage: true })
  await row.getByTestId('day-reopen').click()
  await page.getByLabel(/Reason|Why/).last().fill('closed too early')
  await page.getByRole('button', { name: /Delete|Open this day again|Yes/ }).last().click()
  await expect(page.getByTestId('day-close-row')).toHaveCount(0)
  expect((await (await request.get('/api/v1/expenses/day-close/preview', { headers: h })).json()).closed).toBe(false)

  // the amanat: a return date added afterwards, with a note
  await page.goto('/loans')
  await page.getByTestId('loan-edit').click()
  await page.getByTestId('loan-edit-date').fill('2027-01-05')
  await page.getByTestId('loan-edit-notes').fill('back after the holidays')
  await page.getByTestId('loan-edit-save').click()
  await expect(page.getByText('05-01-2027')).toBeVisible()
  const loans = await (await request.get('/api/v1/loans', { headers: h })).json()
  expect(loans[0].expected_back_at).toBe('2027-01-05')
  expect(loans[0].notes).toBe('back after the holidays')
  await ctx.close()
})
