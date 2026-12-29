/** Owner (2026-12-29, ADR-208): what could be made but not put right is now corrected where it is
 *  seen — a fee given on credit (correct, waive), a model's details, what came in a phone's box, a
 *  staff member's own expense request while it waits — and the lists left as cards only have the
 *  Cards | Table switch. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test, type Page } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(150_000)

async function login(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 30_000 })
}

async function api(page: Page) {
  const auth = await page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state)
  const headers = { Authorization: `Bearer ${auth.accessToken}`, 'X-Shop-Id': auth.activeShopId }
  return {
    post: async (path: string, data: unknown) => {
      const r = await page.request.post(`/api/v1${path}`, { headers, data })
      expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy()
      return r.json()
    },
    get: async (path: string) => (await page.request.get(`/api/v1${path}`, { headers })).json(),
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
})

test('a fee given on credit is corrected and waived, in cards and in the table', async ({ page, request }) => {
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const owner = phone()
  const shopName = `Waive Shop ${owner.slice(-4)}`
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: shopName, owner_name: 'Waive Owner', phone: owner, password: 'owner1234' } })).ok()).toBeTruthy()

  await login(page, SUPER.phone, SUPER.password)
  await page.goto('/admin')
  await page.getByPlaceholder('Search').fill(shopName)
  await page.getByRole('button', { name: new RegExp(shopName) }).first().click()
  await page.getByTestId('shopc-tab-fees').click()
  const card = page.getByTestId('fee-credit')
  await card.getByTestId('credit-months').fill('2')
  await card.getByTestId('credit-amount').fill('3000')
  await card.getByTestId('credit-give').click()
  await expect(page.getByTestId('credit-left')).toContainText('3,000')

  // a wrong amount corrected
  await page.getByTestId('fee-due-row').first().getByTestId('due-edit').click()
  await page.getByTestId('due-amount').fill('2500')
  await page.getByTestId('due-save').click()
  await expect(page.getByTestId('credit-left')).toContainText('2,500')

  // waived with the months taken back: kept as Waived with its reason, nothing left to pay
  await page.getByTestId('fee-due-row').first().getByTestId('due-waive').click()
  await page.getByTestId('due-takeback').check()
  await page.getByTestId('due-reason').fill('given by mistake')
  await page.getByTestId('due-waive-save').click()
  const row = page.getByTestId('fee-due-row').first()
  await expect(row).toContainText('Waived')
  await expect(row).toContainText('given by mistake')
  await expect(page.getByTestId('credit-left')).toHaveCount(0)

  // the same list as a table
  await page.getByTestId('lv-bar-control-fee-dues').getByTestId('lv-table').click()
  await expect(page.getByTestId('lv-table-control-fee-dues').getByTestId('lv-row').first()).toContainText('Waived')
  await page.screenshot({ path: 'test-results/crud208-fee-dues-table.png', fullPage: true })
  await page.getByTestId('lv-bar-control-fee-dues').getByTestId('lv-cards').click()

  // the shop sees no fee to pay
  await page.evaluate(() => localStorage.clear())
  await login(page, owner, 'owner1234')
  await page.goto('/more/fees')
  await expect(page.getByTestId('fees-dues')).toHaveCount(0)
})

test('a model\'s details and a phone\'s box contents are corrected on their pages', async ({ page }) => {
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Specs Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()
  const { post, get } = await api(page)

  // the model's details: typed, saved, seen again, back to the built-in ones
  await page.goto('/more/catalogue')
  await page.getByRole('button', { name: 'Models', exact: true }).click()
  await page.getByRole('button', { name: 'Nokia', exact: true }).click()
  await page.getByTestId('model-specs-open').first().click()
  await page.getByTestId('ms-ram').fill('8')
  await page.getByTestId('ms-number').fill('TA-1000')
  await page.getByTestId('ms-save').click()
  await page.getByTestId('model-specs-open').first().click()
  await expect(page.getByTestId('ms-ram')).toHaveValue('8')
  await expect(page.getByTestId('ms-number')).toHaveValue('TA-1000')
  await page.getByTestId('ms-reset').click()
  await page.getByTestId('model-specs-open').first().click()
  await expect(page.getByTestId('ms-reset')).toHaveCount(0)
  await page.keyboard.press('Escape')

  // a phone that came with nothing: the box and the charger added on its page
  const brand = (await get('/catalogue/brands')).find((b: { name: string }) => b.name === 'Nokia')
  const model = (await get(`/catalogue/models?brand_id=${brand.id}&q=105`))[0]
  const dev = await post('/devices/opening-stock', { imei1: '490154203237518', brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved', cost_price: 800, asking_price: 1000 })
  await page.goto(`/stock/${dev.id}`)
  await page.getByTestId('dline-acc').getByRole('button').first().click()
  const sheet = page.getByTestId('box-sheet')
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Got it' }).first().click()
  await page.getByTestId('box-save').click()
  await expect(page.getByTestId('dline-acc').first()).not.toContainText('—')
  const after = await get(`/devices/${dev.id}`)
  expect(after.accessories.length).toBeGreaterThan(0)
})

test('a staff member corrects his own expense request while it waits', async ({ page }) => {
  const ph = phone()
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Claim Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()
  const { post } = await api(page)
  const staff = phone()
  await post('/staff', { name: 'Ali Salesman', phone: staff, password: 'staff1234', role: 'salesman' })

  await page.evaluate(() => localStorage.clear())
  await login(page, staff, 'staff1234')
  await page.goto('/my-expenses')
  await page.getByTestId('my-add').click()
  await page.locator('.pills button').first().click()
  await page.getByTestId('my-amount').fill('350')
  await page.getByTestId('my-desc').fill('rickshaw')
  await page.getByTestId('my-send').click()
  await expect(page.getByTestId('my-row')).toContainText('350')

  await page.getByTestId('my-edit').click()
  await page.getByTestId('my-amount').fill('300')
  await page.getByTestId('my-desc').fill('rickshaw back')
  await page.getByTestId('my-send').click()
  await expect(page.getByTestId('my-row')).toContainText('300')
  await expect(page.getByTestId('my-row')).toContainText('rickshaw back')
  await expect(page.getByTestId('my-waiting')).toContainText('300')
})
