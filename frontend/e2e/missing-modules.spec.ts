/** Shopkeepers 2026-12-19 (ADR-192 … ADR-195): an order to a supplier with its whole life, a
 *  customer's udhaar limit said on the sale screen before the tap, the month's salary and
 *  commission sheet, an item's sub-category and the warranties about to end. Nothing slides
 *  sideways on a phone. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(300_000)
test.use({ actionTimeout: 20_000 })

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)

test('orders, udhaar limit, salary sheet, sub-category and warranty list', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'New Modules', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const sup = await post('/parties', { name: 'Hall Road Traders', phone: '03001234567', kinds: ['supplier'] })
  const ali = await post('/parties', { name: 'Ali Raza', phone: '03211111111', kinds: ['customer'], credit_limit: 500 })
  const brand = await post('/catalogue/brands', { name: 'Zeta' })
  const model = await post('/catalogue/models', { brand_id: brand.id, name: 'Zeta 17' })
  const dev = (i: string) => ({ device: { imei1: i, brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 900, asking_price: 1000 })
  const pur = await post('/purchases', { kind: 'supplier', party_id: sup.id, devices: [dev('356938035646662'), dev('356938035646670')], paid: 1800 })
  await post('/sales', { devices: [{ device_id: pur.lines[0].device_id, price: 1000, warranty_days: 5 }], paid: 1000 })
  await post('/staff', { name: 'Bilal', phone: `034${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, password: 'secret123', role: 'salesman' })
  await post('/accessories', { name: 'Charger 20W', category: 'charger', price: 800, subcategory: 'Fast chargers' })
  await post('/accessories', { name: 'Car charger', category: 'charger', price: 600 })

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })

  // 1. an order to the supplier: written, received, opened again, cancelled with a reason
  await page.goto('/purchases')
  await page.getByTestId('open-orders').click()
  await expect(page.getByTestId('orders')).toBeVisible()
  await page.getByTestId('po-add').click()
  await page.getByPlaceholder('Name, phone or CNIC').fill('Hall')
  await page.getByRole('button', { name: /Hall Road Traders/ }).first().click()
  await page.getByTestId('po-line-name').first().fill('Type-C cable')
  await page.getByTestId('po-line-qty').first().fill('50')
  await page.getByTestId('po-line-rate').first().fill('120')
  await expect(page.getByTestId('po-running')).toContainText('6,000')
  await page.screenshot({ path: 'test-results/missing-order-form.png' })
  await page.getByTestId('po-save').click()
  const row = page.getByTestId('po-row').first()
  await expect(row).toContainText('Hall Road Traders')
  await expect(row).toContainText('PO-000001')
  await expect(page.getByTestId('po-open-total')).toContainText('6,000')
  await fits(page)
  await page.screenshot({ path: 'test-results/missing-orders.png', fullPage: true })
  await row.getByTestId('po-receive').click()
  await expect(page.getByTestId('po-bills')).toBeVisible() // the supplier's bill of today is offered
  await page.getByTestId('po-bills').getByRole('button').first().click()
  await page.getByTestId('po-receive-yes').click()
  await expect(page.getByTestId('po-row')).toHaveCount(0)
  await page.getByTestId('po-status-received').click()
  await expect(page.getByTestId('po-row').first()).toContainText(pur.no)
  await page.getByTestId('po-row').first().getByTestId('po-reopen').click()
  await expect(page.getByTestId('po-row').first().getByTestId('po-cancel')).toBeVisible()
  await page.getByTestId('po-row').first().getByTestId('po-cancel').click()
  await expect(page.getByTestId('po-cancel-yes')).toBeDisabled()
  await page.getByTestId('po-why').fill('supplier has none')
  await page.getByTestId('po-cancel-yes').click()
  await expect(page.getByTestId('po-row')).toHaveCount(0)
  expect((await get('/purchase-orders?status=cancelled')).rows[0].close_reason).toBe('supplier has none')
  expect(Number((await get(`/parties/${sup.id}`)).balance)).toBe(0) // an order moved nothing

  // 2. the udhaar limit is said on the sale screen before the tap
  await page.goto('/sale/new')
  await page.getByRole('button', { name: /Zeta/ }).first().click()
  await page.getByRole('button', { name: 'Udhaar', exact: true }).click()
  await page.getByPlaceholder('Name, phone or CNIC').fill('Ali')
  await page.getByRole('button', { name: /Ali Raza/ }).first().click()
  await page.getByLabel('Paid now (if any)').fill('200')
  const warn = page.getByTestId('sale-over-limit')
  await expect(warn).toContainText('500')
  await expect(warn).toContainText('800')
  await expect(page.getByRole('button', { name: 'Complete sale' })).toBeDisabled()
  await page.screenshot({ path: 'test-results/missing-limit.png', fullPage: true })
  await page.getByLabel('Paid now (if any)').fill('600') // within the limit: no warning
  await expect(warn).toBeHidden()
  await page.getByLabel('Paid now (if any)').fill('200')
  await page.getByTestId('sale-over-limit-ok').click()
  await page.getByRole('button', { name: 'Complete sale' }).click()
  await page.getByRole('button', { name: 'Confirm and make the bill' }).click()
  await expect(page.getByText('Sale complete')).toBeVisible()
  expect(Number((await get(`/parties/${ali.id}`)).balance)).toBe(800)

  // 3. the salary sheet: terms set, commission worked out by the server, "Pay" opens the salary expense
  await page.goto('/expenses')
  await page.getByTestId('exp-staff-pay').click()
  const staff = page.getByTestId('spay-row').filter({ hasText: 'Bilal' })
  await staff.getByTestId('spay-terms').click()
  await page.getByTestId('spay-salary').fill('30000')
  await page.getByTestId('spay-pct').fill('2')
  await page.getByTestId('spay-save').click()
  await expect(staff.getByTestId('spay-left')).toContainText('30,000')
  await fits(page)
  await page.screenshot({ path: 'test-results/missing-salary.png', fullPage: true })
  await staff.getByTestId('spay-pay').click()
  await expect(page).toHaveURL(/\/expenses/)
  await expect(page.getByLabel(/Amount/).first()).toHaveValue('30000')

  // 4. an item's sub-category filters the items list
  await page.goto('/accessories')
  await page.getByRole('button', { name: /Filters/ }).click()
  await page.getByTestId('item-filter-subs').getByRole('button', { name: 'Fast chargers' }).click()
  await expect(page.getByText('Charger 20W').first()).toBeVisible()
  await expect(page.getByText('Car charger')).toHaveCount(0)

  // 5. the warranty that ends in five days is on the overview and in its list
  await page.goto('/warranty-ending')
  await expect(page.getByTestId('warranty-ending')).toContainText('Zeta 17')
  await fits(page)
  await page.screenshot({ path: 'test-results/missing-warranty.png', fullPage: true })
})
