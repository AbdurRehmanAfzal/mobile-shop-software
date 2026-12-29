/** Shopkeepers (2026-12-29, ADR-211): money given in two ways — 2,000 cash and 3,000 to the bank.
 *  The khata's payment form has the switch, the last part fills itself with the rest, two payments
 *  are saved, and a sale and a purchase paid that way say so on their own pages. */

import { expect, test } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(150_000)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
})

test('a payment in two ways: the khata form, the sale and the purchase pages', async ({ page, request }) => {
  const owner = phone()
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: `Split ${owner.slice(-4)}`, owner_name: 'Split Owner', phone: owner, password: 'owner1234' } })).ok()).toBeTruthy()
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
  const dev = (imei: string) => ({ imei1: imei, brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved' })
  const sup = await post('/parties', { name: 'Dealer', phone: '03001111111', kinds: ['supplier'] })
  const ali = await post('/parties', { name: 'Ali Khan', phone: '03214440001', kinds: ['customer'] })
  const BANK = { method: 'online', bank: 'Meezan Bank', reference: 'TID 778' }
  const pur = await post('/purchases', {
    kind: 'supplier', party_id: sup.id, paid: 30000,
    devices: [{ device: dev('490154203237518'), cost: 4000, asking_price: 5000 }, { device: dev('356938035643809'), cost: 26000, asking_price: 30000 }],
    parts: [{ amount: 10000, payment: { method: 'cash' } }, { amount: 20000, payment: BANK }],
  })
  const [a, b] = pur.lines.map((l: { device_id: string }) => l.device_id)
  const sale = await post('/sales', { party_id: ali.id, devices: [{ device_id: a, price: 5000 }], paid: 5000, parts: [{ amount: 2000, payment: { method: 'cash' } }, { amount: 3000, payment: BANK }] })
  await post('/sales', { party_id: ali.id, devices: [{ device_id: b, price: 30000 }], paid: 0 })

  // the bills say how they were paid
  await page.goto(`/sales/${sale.id}`)
  await expect(page.getByTestId('pay-parts')).toContainText('2,000')
  await expect(page.getByTestId('pay-parts')).toContainText('3,000')
  await page.goto(`/purchases/${pur.id}`)
  await expect(page.getByTestId('pay-parts')).toContainText('10,000')
  await expect(page.getByTestId('pay-parts')).toContainText('20,000')

  // Ali pays 5,000 of his 30,000: 2,000 cash, the rest by Meezan Bank
  await page.goto(`/parties/${ali.id}`)
  await page.getByTestId('party-got').first().click()
  await page.getByLabel('Amount', { exact: true }).fill('5000')
  await page.getByTestId('split-on').click()
  await page.getByTestId('split-amt-0').fill('2000')
  await expect(page.getByTestId('split-rest')).toContainText('3,000')
  await page.getByTestId('split-row-1').getByRole('button', { name: 'Meezan Bank' }).click()
  await expect(page.getByTestId('split-sum')).toContainText('Meezan Bank')
  await page.getByTestId('split-box').screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/split-box.png` : 'test-results/split-box.png' })
  // too much in the first part: the rest goes below zero and the save waits
  await page.getByTestId('split-amt-0').fill('6000')
  await expect(page.getByRole('button', { name: 'Receive money' })).toBeDisabled()
  await page.getByTestId('split-amt-0').fill('2000')
  await page.getByRole('button', { name: 'Receive money' }).click()
  await expect(page.getByTestId('pay-saved-row')).toHaveCount(2)
  await expect(page.getByTestId('pay-saved-row').nth(1)).toContainText('Meezan Bank')
  const khata = await get(`/parties/${ali.id}`)
  expect(Number(khata.balance)).toBe(25000)
})

test('udhaar: what is paid now comes in two ways, the rest stays udhaar', async ({ page, request }) => {
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Split Udhaar', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const brands = await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()
  const nokia = brands.find((b: { name: string }) => b.name === 'Nokia')
  const models = await (await request.get(`/api/v1/catalogue/models?brand_id=${nokia.id}`, { headers: h })).json()
  const dealer = (await (await request.post('/api/v1/parties', { headers: h, data: { name: 'Dealer Part', phone: '03213334444', kinds: ['supplier'] } })).json()).id
  const ahmed = (await (await request.post('/api/v1/parties', { headers: h, data: { name: 'Ahmed Udhaar', phone: '03214445555', kinds: ['customer'] } })).json()).id
  const pr = await request.post('/api/v1/purchases', { headers: h, data: { kind: 'supplier', party_id: dealer, devices: [{ device: { imei1: '356938035643339', brand_id: nokia.id, model_id: models[0].id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 9000, asking_price: 10000 }] } })
  expect(pr.ok(), await pr.text()).toBeTruthy()

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()

  await page.goto('/sale/new')
  await page.getByRole('button', { name: /Nokia/ }).first().click()
  await page.getByRole('button', { name: 'Udhaar', exact: true }).click()
  await page.getByPlaceholder('Name, phone or CNIC').fill('Ahmed')
  await page.getByRole('button', { name: /Ahmed Udhaar/ }).first().click()
  // the switch is there before anything is typed as paid now
  await page.getByTestId('split-on').click()
  await expect(page.getByLabel('Paid now (if any)')).toHaveCount(0)
  await page.getByTestId('split-amt-0').fill('1000')
  await page.getByTestId('split-amt-1').fill('2000')
  await page.getByTestId('split-row-1').getByRole('button', { name: 'Meezan Bank' }).click()
  await expect(page.getByTestId('split-total')).toContainText('3,000')
  await expect(page.getByTestId('split-udhaar')).toContainText('7,000')
  await page.getByTestId('split-box').screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/split-udhaar.png` : 'test-results/split-udhaar.png' })
  if (await page.getByTestId('walk-in-tick').isVisible()) await page.getByTestId('walk-in-tick').check()
  await page.getByRole('button', { name: 'Complete sale' }).click()
  await page.getByRole('button', { name: 'Confirm and make the bill' }).click()
  await expect(page.getByText('Sale complete')).toBeVisible()

  const sales = await (await request.get('/api/v1/sales?limit=1', { headers: h })).json()
  const inv = (Array.isArray(sales) ? sales : sales.items)[0]
  const bill = await (await request.get(`/api/v1/sales/${inv.id}`, { headers: h })).json()
  expect(bill.paid).toBe('3000.00')
  expect(bill.pay_parts.length).toBe(2)
  const party = await (await request.get(`/api/v1/parties/${ahmed}`, { headers: h })).json()
  expect(Number(party.balance)).toBe(7000)
})
