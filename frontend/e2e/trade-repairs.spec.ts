/** ADR-163: in the control room, unticking Mobiles for a shop without laptops switches Repairs off
 *  with it (an accessories-only shop has nothing to repair); ticking Mobiles again brings it back.
 *  Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(180_000)

test('unticking Mobiles switches Repairs off with it', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const sup = await (await request.post('/api/v1/auth/login', { data: { phone: SUPER.phone, password: SUPER.password } })).json()
  const auth = { Authorization: `Bearer ${sup.tokens.access_token}` }
  const ph = phone()
  const name = `Trade Shop ${ph.slice(-4)}`
  const made = await request.post('/api/v1/admin/shops', { headers: auth, data: { shop_name: name, owner_name: 'Trade Owner', phone: ph, password: 'owner1234', plan: 'pro' } })
  expect(made.status(), await made.text()).toBe(201)

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(SUPER.phone)
  await page.getByLabel('Password').fill(SUPER.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByTestId('home-overview').or(page.getByText('Super admin').first())).toBeVisible({ timeout: 20_000 })
  await page.goto('/admin')
  await page.getByPlaceholder('Search').fill(name)
  await page.getByRole('button', { name: new RegExp(name) }).first().click()

  const trade = page.getByTestId('trade-picker').first()
  await trade.scrollIntoViewIfNeeded()
  await expect(trade.getByTestId('trade-mobiles')).toBeChecked()
  await expect(page.getByTestId('trade-no-repairs')).toHaveCount(0)
  await trade.getByTestId('trade-mobiles').uncheck()
  // accessories only now: Repairs went off with the tick, and the note says so
  await expect(page.getByTestId('trade-no-repairs')).toBeVisible()
  await expect(page.getByTestId('mod-repairs').first()).not.toBeChecked()
  await page.screenshot({ path: 'test-results/trade-repairs-off.png' })
  // the provider may still tick it by hand
  await page.getByTestId('mod-repairs').first().check()
  await expect(page.getByTestId('trade-no-repairs')).toHaveCount(0)
  await page.getByTestId('mod-repairs').first().uncheck()
  // Mobiles back: Repairs comes back with it
  await trade.getByTestId('trade-mobiles').check()
  await expect(page.getByTestId('mod-repairs').first()).toBeChecked()
})
