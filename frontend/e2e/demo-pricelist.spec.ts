/** ADR-204: a demo account with its call (the new-shop form, the WhatsApp words, the list of
 *  calls), the price list shaped for one shopkeeper, and the card of the WhatsApp that goes before
 *  a package ends. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
test.setTimeout(180_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

test('a demo account with its call, the price list and the message before an ending', async ({ page, request }) => {
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  expect((await request.post('/api/v1/auth/login', { data: SUPER })).ok()).toBeTruthy()

  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(SUPER.phone)
  await page.getByLabel('Password').fill(SUPER.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  await page.goto('/control')

  // the new-shop form: a demo with its call
  await page.getByRole('button', { name: 'Open a new shop' }).first().click()
  const owner = phone()
  await page.getByLabel('Shop name').fill('Demo Mobiles')
  await page.getByLabel('City').fill('Lahore')
  await page.getByLabel("Owner's name").fill('Bilal Ahmed')
  await page.getByLabel("Owner's mobile (login)").fill(owner)
  await page.getByLabel('Password for the owner').fill('demo4321')
  await page.getByTestId('demo-on').check()
  const tomorrow = new Date(Date.now() + 86_400_000)
  const day = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
  await page.getByTestId('demo-date').fill(day)
  await page.getByTestId('demo-time').fill('16:30')
  await page.getByTestId('demo-note').fill('wants accessories')
  await page.getByTestId('sheet-panel').getByRole('button', { name: 'Open a new shop' }).click()
  await expect(page.getByTestId('made-call')).toBeVisible({ timeout: 30_000 })
  const wa = page.getByTestId('made-wa')
  await expect(wa).toHaveAttribute('href', /demo4321/)
  const href = decodeURIComponent((await wa.getAttribute('href')) ?? '')
  expect(href).toContain('4:30 PM')
  expect(href).toContain(owner)
  expect(href).not.toContain('wants accessories')
  await page.screenshot({ path: 'test-results/demo-made.png' })
  await page.keyboard.press('Escape')

  // the list of calls, and the shop's own card
  await page.goto('/control')
  const calls = page.getByTestId('demo-calls')
  await expect(calls.getByText('Demo Mobiles · Lahore')).toBeVisible({ timeout: 30_000 })
  await expect(calls.getByTestId('demo-call-tel')).toHaveAttribute('href', `tel:${owner}`)
  await calls.getByText('Demo Mobiles · Lahore').click()
  await page.getByTestId('shopc-tab-logins').click()
  const card = page.getByTestId('demo-card')
  await expect(card.getByTestId('demo-at')).toBeVisible({ timeout: 30_000 })
  await expect(card.getByTestId('demo-wa')).not.toHaveAttribute('href', /demo4321/)
  await page.keyboard.press('Escape')

  // the price list, shaped for one shopkeeper
  await page.goto('/control')
  const pl = page.getByTestId('price-list')
  await expect(pl).toBeVisible({ timeout: 30_000 })
  await pl.getByTestId('plist-plan-basic').click()
  await pl.getByTestId('plist-plan-chain').click()
  await pl.getByTestId('plist-to').fill('Ali Mobiles')
  await pl.getByTestId('plist-offer-pro').fill('4000')
  await expect(pl.getByTestId('price-list-wa')).toHaveAttribute('href', /Ali%20Mobiles/, { timeout: 15_000 })
  const text = decodeURIComponent((await pl.getByTestId('price-list-wa').getAttribute('href')) ?? '')
  expect(text).toContain('Rs 4,000')
  expect(text).not.toContain('*Basic*')
  await pl.screenshot({ path: 'test-results/price-list-card.png' })

  // the message before an ending: its rule is said
  await expect(page.getByTestId('plan-ending-rule')).toContainText('7 days before a package ends')
})
