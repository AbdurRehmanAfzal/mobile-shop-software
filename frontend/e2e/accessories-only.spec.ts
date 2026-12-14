/** ADR-162: a shop the provider set up for accessories only (Mobiles and Laptops unticked) is shown
 *  nothing about phones — no phone kinds, counts, IMEI or locked "ask for mobiles" lines — on the
 *  screens it works on every day. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(300_000)

// the screens an accessories shop uses; repairs and the device's own words (fingerprint "on this
// phone", "phone / tablet" as a printer's device) are not about the stock and are left out
const SCREENS = ['/', '/stock', '/sale/new', '/purchase/new', '/reports', '/returns/new', '/returns/sale', '/returns', '/khata', '/hisaab', '/invoices', '/sale-purchase', '/accessories', '/parties', '/expenses', '/balances', '/more/bulk', '/audit', '/purchases', '/sales']
const WORDS = /[^\n]*\b(phones?|IMEI|PTA|mobiles?|handsets?|tablets?|smart watch(es)?|laptops?)\b[^\n]*/gi

test('an accessories-only shop sees nothing about phones', async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const sup = await (await request.post('/api/v1/auth/login', { data: { phone: SUPER.phone, password: SUPER.password } })).json()
  const auth = { Authorization: `Bearer ${sup.tokens.access_token}` }
  const ph = phone()
  const made = await request.post('/api/v1/admin/shops', { headers: auth, data: { shop_name: 'Acc Only Shop', owner_name: 'Acc Owner', phone: ph, password: 'owner1234', plan: 'pro' } })
  expect(made.status(), await made.text()).toBe(201)
  const shop = await made.json()
  // what the provider's three ticks write: accessories on, mobiles and laptops off
  const mods = [...(shop.modules as string[]).filter((m) => m !== 'laptops'), 'no_mobiles']
  const pm = await request.patch(`/api/v1/admin/shops/${shop.id}/modules`, { headers: auth, data: { modules: mods } })
  expect(pm.status(), await pm.text()).toBe(200)

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('owner1234')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page).not.toHaveURL(/login/, { timeout: 20_000 })

  const leaks: Record<string, string[]> = {}
  for (const s of SCREENS) {
    await page.goto(s)
    await page.waitForLoadState('networkidle').catch(() => undefined)
    await page.waitForTimeout(300)
    const text = await page.evaluate(() => document.body.innerText)
    // "Phone & internet" is the shop's own telephone bill (an expense category, in the list's
    // category filter since ADR-173) — not a word about phones as stock
    const hits = [...new Set((text.match(WORDS) ?? []).map((x) => x.trim().slice(0, 100)))].filter((x) => x !== 'Phone & internet')
    if (hits.length) leaks[s] = hits
  }
  expect(leaks).toEqual({})

  // stock is its items; no locked "Mobiles" / "Laptops" chips to ask for
  await page.goto('/stock')
  await expect(page).toHaveURL(/\/accessories/)
  await expect(page.getByTestId('kind-locked-mobiles')).toHaveCount(0)
  await expect(page.getByTestId('kind-locked-laptops')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/acc-only-stock.png' })
  await page.goto('/sale/new')
  await expect(page.getByTestId('sell-item')).toContainText('Add an item')
  await page.screenshot({ path: 'test-results/acc-only-sale.png' })
  await page.goto('/')
  await page.screenshot({ path: 'test-results/acc-only-home.png' })
})
