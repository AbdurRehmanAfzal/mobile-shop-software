/** ADR-171 (owner 2026-12-06): in the control room the provider downloads a customer's full
 *  backup, clears its entries, deletes a customer in the bin for ever, and sees the shops by city.
 *  Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test, type Page } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(240_000)

async function login(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
}

test('backup, clear the entries, delete for ever, shops by city', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const ph = phone()
  const city = `Testabad${ph.slice(-5)}`
  const shopName = `Trial Shop ${ph.slice(-4)}`
  const made = await request.post('/api/v1/auth/signup', { data: { shop_name: shopName, owner_name: 'Trial Owner', phone: ph, password: 'owner1234', city } })
  expect(made.ok()).toBeTruthy()
  // the shopkeeper's test entry: one person on his khata
  const lg = await (await request.post('/api/v1/auth/login', { data: { phone: ph, password: 'owner1234' } })).json()
  const h = { Authorization: `Bearer ${lg.tokens.access_token}`, 'X-Shop-Id': lg.me.active_shop_id }
  expect((await request.post('/api/v1/parties', { headers: h, data: { name: 'Test Person', phone: '03001112233', kinds: ['customer'] } })).ok()).toBeTruthy()

  await login(page, SUPER.phone, SUPER.password)
  await expect(page.getByTestId('home-overview').or(page.getByText('Super admin').first())).toBeVisible({ timeout: 20_000 })
  await page.goto('/admin')

  // shops by city: the new city has one shop, and a tap shows only it
  await expect(page.getByTestId('city-filter')).toBeVisible({ timeout: 20_000 })
  if (await page.getByTestId('city-more').count()) await page.getByTestId('city-more').click()
  const chip = page.getByTestId(`city-${city.toLowerCase()}`)
  await expect(chip).toContainText('1')
  await chip.click()
  await expect(page.getByRole('button', { name: new RegExp(shopName) })).toHaveCount(1, { timeout: 90_000 })
  await page.screenshot({ path: 'test-results/admin-city.png', fullPage: true })
  await page.getByRole('button', { name: new RegExp(shopName) }).first().click()

  // the full backup is a zip file
  await page.getByTestId('shopc-tab-more').click()
  const card = page.getByTestId('shop-data')
  await card.scrollIntoViewIfNeeded()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('shop-backup').click()])
  expect(dl.suggestedFilename()).toMatch(/^mobileshop-full-backup-.*\.zip$/)
  await expect(page.getByTestId('shop-backup-saved')).toBeVisible()
  // no deleting for ever while the shop is not in the bin
  await expect(page.getByTestId('shop-erase')).toHaveCount(0)

  // clear the entries: the name, a reason and the tick are all needed
  await page.getByTestId('shop-clear').click()
  const go = page.getByTestId('wipe-go')
  await expect(go).toBeDisabled()
  await page.getByTestId('wipe-confirm-name').fill(shopName)
  await page.getByTestId('wipe-reason').fill('test entries')
  await expect(go).toBeDisabled()
  await page.getByTestId('wipe-tick').check()
  await page.screenshot({ path: 'test-results/admin-clear.png', fullPage: true })
  await go.click()
  await expect(page.getByTestId('shop-cleared')).toContainText('rows removed', { timeout: 120_000 })
  expect((await (await request.get('/api/v1/parties', { headers: h })).text())).not.toContain('Test Person')
  // the shopkeeper still signs in
  expect((await request.post('/api/v1/auth/login', { data: { phone: ph, password: 'owner1234' } })).ok()).toBeTruthy()

  // into the bin, then for ever
  await page.getByTestId('shop-delete').click()
  await page.getByTestId('bin-confirm').fill(shopName)
  await page.getByTestId('bin-delete').click()
  await expect(page.getByTestId('shop-in-bin')).toBeVisible({ timeout: 90_000 })
  await page.getByTestId('shop-erase').click()
  await page.getByTestId('wipe-confirm-name').fill(shopName)
  await page.getByTestId('wipe-reason').fill('asked to be removed')
  await page.getByTestId('wipe-tick').check()
  await page.getByTestId('wipe-go').click()
  await expect(page.getByTestId('shop-erased')).toContainText('rows removed', { timeout: 120_000 })
  await page.getByTestId('erased-close').click()
  expect((await request.post('/api/v1/auth/login', { data: { phone: ph, password: 'owner1234' } })).ok()).toBeFalsy()

  // under Deleted: both acts are listed with their copy
  await page.getByRole('button', { name: /^Deleted \d+$/ }).click()
  const rows = page.getByTestId('wipe-row').filter({ hasText: shopName })
  await expect(rows).toHaveCount(2)
  const [copy] = await Promise.all([page.waitForEvent('download'), rows.first().getByRole('button', { name: 'Download that copy' }).click()])
  expect(copy.suggestedFilename()).toMatch(/^mobileshop-copy-.*\.zip$/)
  await page.screenshot({ path: 'test-results/admin-wipes.png', fullPage: true })
})
