/** Shopkeepers (2026-12-31, ADR-215): bought for 500,000, sold for 515,000, back with a cut of
 *  25,000. The return asks which cost the phone keeps and shows both ways — earlier cost (profit now
 *  25,000) or the cost after the cut (490,000, profit now 15,000). The pick is saved: the phone's
 *  cost becomes 490,000 and the return's page says so. */

import { expect, test } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(150_000)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
})

test('a return asks which cost the phone keeps and shows both ways', async ({ page, request }) => {
  const owner = phone()
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: `Cost ${owner.slice(-4)}`, owner_name: 'Cost Owner', phone: owner, password: 'owner1234' } })).ok()).toBeTruthy()
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(owner)
  await page.getByLabel('Password').fill('owner1234')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 30_000 })
  const auth = await page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state)
  const headers = { Authorization: `Bearer ${auth.accessToken}`, 'X-Shop-Id': auth.activeShopId }
  const get = async (p: string) => (await page.request.get(`/api/v1${p}`, { headers })).json()
  const post = async (p: string, data: unknown) => { const r = await page.request.post(`/api/v1${p}`, { headers, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const brand = (await get('/catalogue/brands'))[0]
  const model = (await get(`/catalogue/models?brand_id=${brand.id}`))[0]
  const sup = await post('/parties', { name: 'Dealer', phone: '03001111111', kinds: ['supplier'] })
  const panga = await post('/parties', { name: 'Panga', phone: '03214440002', kinds: ['customer'] })
  const pur = await post('/purchases', { kind: 'supplier', party_id: sup.id, devices: [{ device: { imei1: '359344199217729', brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 500000, asking_price: 515000 }], paid: 500000 })
  const dev = pur.lines[0].device_id
  const bill = await post('/sales', { party_id: panga.id, devices: [{ device_id: dev, price: 515000 }], paid: 0 })

  await page.goto(`/return/new?invoice=${bill.id}&line=${bill.lines[0].id}`)
  await page.getByTestId('return-cutting').fill('25000')
  await expect(page.getByTestId('return-credit')).toHaveValue('490000')
  await page.getByRole('button', { name: 'Take it back' }).click()

  // both ways, side by side
  const choice = page.getByTestId('cost-choice')
  await expect(choice).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('cost-way-old')).toContainText('500,000')
  await expect(page.getByTestId('cost-way-old')).toContainText('25,000')
  await expect(page.getByTestId('cost-way-after_cut')).toContainText('490,000')
  await expect(page.getByTestId('cost-way-after_cut')).toContainText('15,000')
  await expect(page.getByTestId('pv-profit-left')).toContainText('25,000')

  // the cost after the cut: the preview is asked again for that way
  await page.getByTestId('cost-way-after_cut').click()
  await expect(page.getByTestId('pv-cost-lowered')).toContainText('10,000')
  await expect(page.getByTestId('pv-profit-left')).toContainText('15,000')
  await page.getByTestId('return-confirm').screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/return-restock.png` : 'test-results/return-restock.png' })
  await page.getByTestId('return-confirm-btn').click()
  await expect.poll(async () => (await get(`/devices/${dev}`)).cost_price, { timeout: 20_000 }).toBe('490000.00')

  // the return's page: the cost after the cut and the drop
  await page.goto('/returns')
  await page.getByTestId('ret-row').first().click()
  await expect(page.getByTestId('ret-cost-after')).toContainText('490,000')
  await expect(page.getByTestId('ret-cost-lowered')).toContainText('10,000')
  await expect(page.getByTestId('ret-profit-left')).toContainText('15,000')
})
