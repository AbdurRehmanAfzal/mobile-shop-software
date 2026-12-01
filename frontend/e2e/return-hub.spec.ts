/** ADR-158: the Return screen — two kinds of return behind one door. A phone sold to a customer on
 *  udhaar is found under "Take back what I sold" with its bill and his khata, and goes to the live
 *  return form with that line ticked; a phone bought from a dealer and still in the shop is found
 *  under "Send back what I bought" and opens the purchase bill's return sheet on that line. A
 *  salesman sees only the first kind. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const A = '490154203237518'
const B = '356938035643809'

async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
})

test('both kinds of return start from one screen', async ({ page, request }) => {
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Return Hub Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()

  const auth = { Authorization: `Bearer ${await token(page)}` }
  const brands = await (await request.get('/api/v1/catalogue/brands', { headers: auth })).json()
  const nokia = brands.find((b: { name: string }) => b.name === 'Nokia')
  const models = await (await request.get(`/api/v1/catalogue/models?brand_id=${nokia.id}&q=105`, { headers: auth })).json()
  const dev = (imei: string) => ({ imei1: imei, brand_id: nokia.id, model_id: models[0].id, condition: 'box_pack', pta_status: 'pta_approved' })
  const dealer = await (await request.post('/api/v1/parties', { headers: auth, data: { name: 'Rehman Traders', phone: '03005555555', kinds: ['supplier'] } })).json()
  const cust = await (await request.post('/api/v1/parties', { headers: auth, data: { name: 'Ahmed Khan', phone: '03219876543', kinds: ['customer'] } })).json()
  const pur = await request.post('/api/v1/purchases', {
    headers: auth,
    data: { kind: 'supplier', party_id: dealer.id, devices: [{ device: dev(A), cost: 4000, asking_price: 5000 }, { device: dev(B), cost: 4200, asking_price: 5200 }], paid: 5000 },
  })
  expect(pur.status()).toBe(201)
  const a = (await pur.json()).lines[0].device_id
  const sale = await request.post('/api/v1/sales', { headers: auth, data: { party_id: cust.id, devices: [{ device_id: a, price: 5000 }], paid: 2000 } })
  expect(sale.status()).toBe(201)
  const inv = await sale.json()

  // Home → Return: the screen with the two kinds, "what I sold" first
  await page.goto('/')
  await page.getByTestId('fast-actions').getByRole('link', { name: 'Return' }).click()
  await expect(page.getByTestId('return-hub')).toBeVisible()
  await expect(page.getByTestId('ret-mode-sale')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('ret-mode-purchase')).toBeVisible()
  await expect(page.getByTestId('ret-hub-row')).toHaveCount(1)
  // the one line is shown with its bill and the buyer's khata
  await expect(page.getByTestId('ret-hub-bill')).toContainText(inv.no)
  await expect(page.getByTestId('ret-hub-bill')).toContainText(A)
  await expect(page.getByTestId('ret-hub-bill')).toContainText('3,000') // still to get on this bill
  await expect(page.getByTestId('ret-hub-khata')).toContainText('Ahmed Khan')
  await expect(page.getByTestId('ret-hub-khata')).toContainText('3,000')
  await page.screenshot({ path: 'test-results/return-hub-sale.png', fullPage: true })
  // dealers only: he is a customer, so nothing
  await page.getByTestId('ret-who-dealer').click()
  await expect(page.getByTestId('ret-hub-row')).toHaveCount(0)
  await page.getByTestId('ret-who-all').click()
  // on to the live return form, that line ticked
  await page.getByTestId('ret-hub-go').click()
  await expect(page).toHaveURL(/\/return\/new\?invoice=/)
  await expect(page.getByTestId('return-credit')).toHaveValue('5000')
  await expect(page.getByRole('checkbox')).toBeChecked()

  // the other kind: what the shop bought and still has
  await page.goto('/returns/new')
  await page.getByTestId('ret-mode-purchase').click()
  await expect(page.getByTestId('ret-hub-row')).toHaveCount(1) // A was sold; only B can go back
  await expect(page.getByTestId('ret-hub-bill')).toContainText(B)
  await expect(page.getByTestId('ret-hub-khata')).toContainText('Rehman Traders')
  await page.screenshot({ path: 'test-results/return-hub-purchase.png', fullPage: true })
  await page.getByPlaceholder("Scan IMEI, bill no., model or the seller's name").fill('zzzz')
  await expect(page.getByText('Nothing found. Check the IMEI, the bill number or the name.')).toBeVisible()
  await page.getByPlaceholder("Scan IMEI, bill no., model or the seller's name").fill(B.slice(-6))
  await page.getByTestId('ret-hub-row').first().click()
  await page.getByTestId('ret-hub-go').click()
  // the purchase bill's own return sheet, on that phone only
  await expect(page).toHaveURL(/\/purchases\/.+return=1/)
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1)

  // a salesman: only "what I sold"
  const sp = phone()
  const st = await request.post('/api/v1/staff', { headers: auth, data: { name: 'Bilal', phone: sp, password: 'e2e-secret-2', role: 'salesman' } })
  expect(st.status()).toBe(201)
  await page.evaluate(() => localStorage.removeItem('mobileshop.auth'))
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(sp)
  await page.getByLabel('Password').fill('e2e-secret-2')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page).not.toHaveURL(/login/)
  await page.goto('/returns/new?mode=purchase')
  await expect(page.getByTestId('ret-mode-sale')).toBeVisible()
  await expect(page.getByTestId('ret-mode-purchase')).toHaveCount(0)
  await expect(page.getByTestId('ret-hub-row')).toHaveCount(1)
})
