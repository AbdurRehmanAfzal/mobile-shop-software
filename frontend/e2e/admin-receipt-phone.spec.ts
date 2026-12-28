/** Owner 2026-12-02: the provider records a shop's payment and prints its receipt (A4 or 80 mm);
 *  he corrects a shop's login number and the owner logs in with it; and on a phone's page "Return
 *  to the seller" is a main button. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test, type Page } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(240_000)

async function login(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByTestId('home-overview').or(page.getByText('Super admin').first())).toBeVisible({ timeout: 20_000 })
}

test('a receipt for a recorded payment, and a corrected login number', async ({ page, request, browser }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const wrong = phone()
  const right = phone()
  const shopName = `Receipt Shop ${wrong.slice(-4)}`
  const made = await request.post('/api/v1/auth/signup', { data: { shop_name: shopName, owner_name: 'Rcpt Owner', phone: wrong, password: 'owner1234' } })
  expect(made.ok()).toBeTruthy()
  const sup = await (await request.post('/api/v1/auth/login', { data: { phone: SUPER.phone, password: SUPER.password } })).json()
  const auth = { Authorization: `Bearer ${sup.tokens.access_token}` }

  await login(page, SUPER.phone, SUPER.password)
  await page.goto('/admin')
  await page.getByPlaceholder('Search').fill(shopName)
  await page.getByRole('button', { name: new RegExp(shopName) }).first().click()

  // record a payment: its receipt is offered at once, in both sizes
  await page.getByTestId('shopc-tab-fees').click()
  await page.getByTestId('pay-amount').fill('3000')
  const pay = page.getByTestId('record-payment')
  await pay.scrollIntoViewIfNeeded()
  await pay.click()
  const rc = page.getByTestId('fee-receipt').first()
  await expect(rc).toBeVisible()
  await expect(rc).toContainText('SUB-')
  await expect(rc.getByTestId('fee-receipt-a4')).toBeVisible()
  await expect(rc.getByTestId('fee-receipt-80')).toBeVisible()
  await rc.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/admin-receipt-buttons.png' })
  // the pages themselves, as the buttons ask for them
  const rows = await (await request.get(`/api/v1/admin/business/payments?q=${encodeURIComponent(shopName)}`, { headers: auth })).json()
  const pid = rows.rows[0].id
  const a4 = await request.get(`/api/v1/admin/fee-payments/${pid}/receipt?format=a4`, { headers: auth })
  expect(a4.ok()).toBeTruthy()
  expect(await a4.text()).toContain(shopName)
  const slip = await request.get(`/api/v1/admin/fee-payments/${pid}/receipt?format=thermal`, { headers: auth })
  const slipHtml = await slip.text()
  expect(slipHtml).toContain('80mm')
  const view = await browser.newPage({ viewport: { width: 420, height: 620 } })
  await view.setContent(slipHtml)
  await view.screenshot({ path: 'test-results/fee-receipt-80mm.png' })
  await view.setViewportSize({ width: 820, height: 700 })
  await view.setContent(await a4.text())
  await view.screenshot({ path: 'test-results/fee-receipt-a4.png' })
  await view.close()

  // the login number was typed wrong: correct it
  await page.getByTestId('shopc-tab-logins').click()
  const box = page.getByTestId('login-phone')
  await box.scrollIntoViewIfNeeded()
  await expect(page.getByTestId('login-phone-save')).toBeDisabled()
  await box.getByRole('textbox').fill(right)
  await page.getByTestId('login-phone-save').click()
  await expect(page.getByTestId('login-phone-done')).toContainText(right)
  await page.getByTestId('login-phone-done').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/admin-login-phone.png' })

  // the owner: the old number is refused, the new one opens the same shop with the old password
  const bad = await request.post('/api/v1/auth/login', { data: { phone: wrong, password: 'owner1234' } })
  expect(bad.status()).toBe(401)
  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const own = await ctx.newPage()
  await login(own, right, 'owner1234')
  // the shop prints the same receipt from Software fees
  await own.goto('/more/fees')
  await expect(own.getByTestId('fee-receipt').first()).toContainText('SUB-')

  // a phone in stock: "Return to the seller" is with the main jobs, marked
  const t = await own.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
  const h = { Authorization: `Bearer ${t}` }
  const brands = await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()
  const nokia = brands.find((b: { name: string }) => b.name === 'Nokia')
  const models = await (await request.get(`/api/v1/catalogue/models?brand_id=${nokia.id}&q=105`, { headers: h })).json()
  const dealer = await (await request.post('/api/v1/parties', { headers: h, data: { name: 'Rehman Traders', phone: '03005555555', kinds: ['supplier'] } })).json()
  const pur = await (await request.post('/api/v1/purchases', { headers: h, data: { kind: 'supplier', party_id: dealer.id, devices: [{ device: { imei1: '490154203237518', brand_id: nokia.id, model_id: models[0].id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 4000, asking_price: 5000 }], paid: 4000 } })).json()
  await own.goto(`/stock/${pur.lines[0].device_id}`)
  const main = own.getByTestId('device-main-actions')
  await expect(main.getByTestId('device-return-seller')).toBeVisible()
  await main.scrollIntoViewIfNeeded()
  await own.screenshot({ path: 'test-results/device-return-button.png' })
  await main.getByTestId('device-return-seller').click()
  await expect(own.getByTestId('pret-sheet')).toBeVisible()
})
