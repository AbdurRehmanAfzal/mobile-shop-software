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
