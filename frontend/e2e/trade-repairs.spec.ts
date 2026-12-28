/** ADR-163: in the control room, unticking Mobiles for a shop without laptops switches Repairs off
 *  with it (an accessories-only shop has nothing to repair); ticking Mobiles again brings it back.
 *  Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(180_000)

test('unticking Mobiles switches Repairs off with it', async ({ page, request, browser }) => {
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

  await page.getByTestId('shopc-tab-package').click()
  const trade = page.getByTestId('trade-picker').first()
  await trade.scrollIntoViewIfNeeded()
  await expect(trade.getByTestId('trade-mobiles')).toBeChecked()
  await expect(page.getByTestId('trade-no-repairs')).toHaveCount(0)
  await trade.getByTestId('trade-mobiles').uncheck()
  // accessories only now: Repairs went off with the tick, and the note says so
  await expect(page.getByTestId('trade-no-repairs')).toBeVisible()
  await expect(page.getByTestId('mod-repairs').first()).not.toBeChecked()
  await page.screenshot({ path: 'test-results/trade-repairs-off.png' })
  // owner 2026-12-03: the ticks are not saved until Save — said right here, with the button
  await expect(page.getByTestId('mods-unsaved')).toBeVisible()
  await page.getByTestId('mods-save-now').click()
  await expect(page.getByTestId('mods-acc-only')).toBeVisible()
  await expect(page.getByTestId('mods-unsaved')).toHaveCount(0)
  // that shop's Add stock now offers items only: no "Add device", no locked phone
  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const shop = await ctx.newPage()
  await shop.goto('/login')
  await shop.getByLabel('Mobile number').fill(ph)
  await shop.getByLabel('Password').fill('owner1234')
  await shop.getByRole('button', { name: 'Login' }).click()
  await expect(shop).not.toHaveURL(/login/, { timeout: 20_000 })
  const t = await shop.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
  const dealer = await request.post('/api/v1/parties', { headers: { Authorization: `Bearer ${t}` }, data: { name: 'Acc Dealer', phone: '03005550009', kinds: ['supplier'] } })
  expect(dealer.status()).toBe(201)
  await shop.goto(`/purchase/new?party=${(await dealer.json()).id}`)
  await expect(shop.getByText('What, how much?')).toBeVisible()
  await expect(shop.getByRole('button', { name: 'Add device' })).toHaveCount(0)
  await expect(shop.getByTestId('add-locked')).toHaveCount(0)
  await shop.screenshot({ path: 'test-results/acc-only-add-stock.png' })
  await ctx.close()
  // the provider may still tick it by hand
  await page.getByTestId('mod-repairs').first().check()
  await expect(page.getByTestId('trade-no-repairs')).toHaveCount(0)
  await page.getByTestId('mod-repairs').first().uncheck()
  // Mobiles back: Repairs comes back with it
  await trade.getByTestId('trade-mobiles').check()
  await expect(page.getByTestId('mod-repairs').first()).toBeChecked()
})
