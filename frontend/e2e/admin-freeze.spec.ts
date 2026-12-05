/** ADR-170 (owner 2026-12-05): the provider freezes a shop that is not using its account; the
 *  shopkeeper cannot sign in and is told to get in touch; the provider opens it again.
 *  Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test, type Page } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(240_000)

async function tryLogin(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
}

test('freeze a shop, the shopkeeper is told, open it again', async ({ page, request, browser }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const ph = phone()
  const shopName = `Sleepy Shop ${ph.slice(-4)}`
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: shopName, owner_name: 'Sleepy Owner', phone: ph, password: 'owner1234' } })).ok()).toBeTruthy()

  await tryLogin(page, SUPER.phone, SUPER.password)
  await expect(page.getByTestId('home-overview').or(page.getByText('Super admin').first())).toBeVisible({ timeout: 20_000 })
  await page.goto('/admin')
  await page.getByPlaceholder('Search').fill(shopName)
  await page.getByRole('button', { name: new RegExp(shopName) }).first().click()

  await page.getByTestId('shop-freeze').click()
  await page.getByTestId('freeze-reason').fill('not using it yet')
  await page.getByTestId('freeze-confirm').click()
  const frozen = page.getByTestId('shop-frozen')
  await expect(frozen).toContainText('This account is frozen')
  await expect(frozen).toContainText('not using it yet')
  await page.screenshot({ path: 'test-results/admin-frozen.png', fullPage: true })

  // the shopkeeper, on his own device: no login, and a plain message to get in touch
  const his = await browser.newContext()
  const shop = await his.newPage()
  await shop.addInitScript(() => localStorage.setItem('locale', 'en'))
  await tryLogin(shop, ph, 'owner1234')
  await expect(shop.getByText('This account is paused. Please contact the software provider to open it again.')).toBeVisible()
  await expect(shop).toHaveURL(/\/login/)

  // the provider's list: marked, and found under "Frozen"
  await page.goto('/admin')
  await page.getByPlaceholder('Search').fill(shopName)
  await expect(page.getByTestId('frozen-chip')).toHaveCount(1)
  await page.getByRole('button', { name: /^Frozen \d+$/ }).click()
  await page.getByRole('button', { name: new RegExp(shopName) }).first().click()

  // opened again: the shopkeeper logs in as before
  await page.getByTestId('shop-unfreeze').click()
  await expect(page.getByTestId('shop-freeze')).toBeVisible()
  await tryLogin(shop, ph, 'owner1234')
  await expect(shop.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 20_000 })
  await his.close()
})
