/** ADR-197: the provider's renewal invoice for a shop whose package is about to end — the block on
 *  the shop's sheet, the server's page in both sizes and the WhatsApp words; and the offline app's
 *  row on the links card (ADR-196). Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
test.setTimeout(180_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

test('renewal invoice on a shop that has a week left, and the offline app link', async ({ page, request }) => {
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const login = await request.post('/api/v1/auth/login', { data: SUPER })
  expect(login.ok()).toBeTruthy()
  const auth = { Authorization: `Bearer ${(await login.json()).tokens.access_token}` }
  const owner = phone()
  const made = await request.post('/api/v1/admin/shops', { headers: auth, data: { shop_name: 'Hafeez Mobiles', owner_name: 'Hafeez', phone: owner, password: 'hafeez1234', city: 'Lahore' } })
  expect(made.status()).toBe(201)
  const shop = await made.json()
  const week = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
  expect((await request.patch(`/api/v1/admin/shops/${shop.id}/plan`, { headers: auth, data: { plan: 'pro', monthly_fee: 5000, expires_on: week } })).ok()).toBeTruthy()

  // the server's page, both sizes
  const a4 = await (await request.get(`/api/v1/admin/shops/${shop.id}/renewal-invoice?lang=en`, { headers: auth })).text()
  for (const word of ['Renewal invoice', 'Hafeez Mobiles', 'Lahore', 'Hafeez', owner, 'Pro package', 'OOP Solutions', 'oopsolutions.com/pos', '5,000']) expect(a4).toContain(word)
  expect(await (await request.get(`/api/v1/admin/shops/${shop.id}/renewal-invoice?lang=en&format=thermal`, { headers: auth })).text()).toContain('80mm')

  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(SUPER.phone)
  await page.getByLabel('Password').fill(SUPER.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  await page.goto('/control')

  // the offline app has its own row and is not in the "all three" message
  const links = page.getByTestId('links-card')
  const off = links.getByTestId('link-offline')
  await expect(off.getByRole('link', { name: 'Download' })).toHaveAttribute('href', /\/offline\.apk$/)
  await expect(off.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /wa\.me\/\?text=.*offline\.apk/)
  expect(await links.getByTestId('links-all-wa').getAttribute('href')).not.toContain('offline.apk')

  await page.goto(`/control?shop=${shop.id}`)
  await page.getByTestId('shopc-tab-fees').click()
  const box = page.getByTestId('renewal')
  await expect(box).toBeVisible({ timeout: 30_000 })
  await box.scrollIntoViewIfNeeded()
  await expect(box.getByTestId('renewal-no')).toHaveText(/^RN-/)
  await expect(box.getByTestId('renewal-a4')).toBeEnabled()
  await expect(box.getByTestId('renewal-80')).toBeEnabled()
  const wa = box.getByTestId('renewal-wa')
  await expect(wa).toHaveAttribute('href', new RegExp(`wa\\.me/92${owner.slice(1)}\\?text=`))
  // a new shop's language is Urdu; the provider can ask for another
  await box.getByRole('button', { name: 'English' }).click()
  await expect(wa).toHaveAttribute('href', /Hafeez%20Mobiles.*7%20days.*5%2C000.*oopsolutions\.com/)
  await box.getByRole('button', { name: '1 year' }).click()
  await expect(wa).toHaveAttribute('href', /12%20months/)
  await box.screenshot({ path: 'test-results/renewal-invoice.png' })

  // ADR-198: the login card for a shopkeeper who changed his phone — the number, never a password
  await page.getByTestId('shopc-tab-logins').click()
  const card = page.getByTestId('login-card')
  await card.scrollIntoViewIfNeeded()
  await expect(card.getByTestId('login-card-no')).toHaveText(owner)
  await expect(card.getByTestId('login-card-a4')).toBeEnabled()
  await card.getByRole('button', { name: 'English' }).click()
  const href = decodeURIComponent((await card.getByTestId('login-card-wa').getAttribute('href')) ?? '')
  expect(href).toContain(`Login number: ${owner}`)
  expect(href).toContain('AI voice agent')
  expect(href).not.toContain('hafeez1234')
  const html = await (await request.get(`/api/v1/admin/shops/${shop.id}/login-card?lang=en`, { headers: auth })).text()
  expect(html).toContain('Login card')
  expect(html).not.toContain('hafeez1234')
  await card.screenshot({ path: 'test-results/login-card.png' })
})
