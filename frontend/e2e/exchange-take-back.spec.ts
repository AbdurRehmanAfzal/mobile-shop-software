/** Shopkeepers (2026-12-30, ADR-213): in an exchange the customer hands back a phone the shop sold
 *  him (30,000, 10,000 of it still on udhaar). The exchange lists it with what it was sold for, its
 *  cost, profit and udhaar; a cutting of 2,000 takes it back for 28,000 and frees 18,000 for the new
 *  phone; it is saved as a return, never a second purchase. A bill's line, a person's phones list
 *  and the return form ask "Any cutting?" and work the rest out; a dealer's phone can be given back. */

import { expect, test } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(180_000)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
    localStorage.setItem('party.unitsView', 'list')
  })
})

test('a phone sold here comes back in the exchange as a return with a cutting', async ({ page, request }) => {
  const owner = phone()
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: `Take ${owner.slice(-4)}`, owner_name: 'Take Owner', phone: owner, password: 'owner1234' } })).ok()).toBeTruthy()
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
  const sup = await post('/parties', { name: 'Dealer Bhai', phone: '03001112222', kinds: ['supplier'] })
  const ali = await post('/parties', { name: 'Ali Exchange', phone: '03214445555', kinds: ['customer'] })
  const pur = await post('/purchases', { kind: 'supplier', party_id: sup.id, devices: [
    { device: dev('490154203237518'), cost: 20000, asking_price: 30000 },
    { device: dev('356938035643809'), cost: 50000, asking_price: 60000 },
    { device: dev('353918050281716'), cost: 30000, asking_price: 40000 },
    { device: dev('358240051111110'), cost: 25000, asking_price: 30000 },
  ], paid: 0 })
  const [a, b, c] = pur.lines.map((l: { device_id: string }) => l.device_id)
  await post('/sales', { party_id: ali.id, devices: [{ device_id: a, price: 30000 }], paid: 20000 })
  const billC = await post('/sales', { party_id: ali.id, devices: [{ device_id: c, price: 40000 }], paid: 40000 })

  // the exchange on Ali, the new phone B at 60,000: his phones bought here are listed first
  await page.goto(`/exchange/new?party=${ali.id}&device=${b}&price=60000`)
  await expect(page.getByTestId('ex-own')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('ex-own-phone').filter({ hasText: '490154203237518' }).click()
  const card = page.getByTestId('ex-back-card')
  await expect(card).toContainText('30,000') // sold for
  await expect(card).toContainText('20,000') // paid, and its cost
  await expect(page.getByTestId('ex-back-owed')).toHaveText('10,000')
  await expect(card).toContainText('10,000') // profit
  await page.getByTestId('ex-cut').fill('2000')
  await expect(page.getByTestId('ex-back-for')).toHaveText('28,000')
  await expect(page.getByTestId('ex-frees')).toHaveText('18,000')
  await expect(page.getByTestId('ex-profit-left')).toHaveText('2,000')
  await page.getByTestId('ex-back-next').click()
  await page.getByRole('button', { name: /^Next/ }).click()
  // 60,000 − 18,000: the customer pays 42,000; nothing paid now → his khata 42,000
  await expect(page.getByText('42,000').first()).toBeVisible()
  await expect(page.getByTestId('exchange-balance')).toContainText('42,000')
  await expect(page.getByTestId('exchange-old-check')).toHaveCount(0)
  await page.getByRole('button', { name: /Complete exchange/ }).click()
  await expect(page.getByTestId('ex-done-return')).toContainText('2,000')
  expect(Number((await get(`/parties/${ali.id}`)).balance)).toBe(42000)
  expect((await get(`/devices/${a}`)).status).toBe('in_stock')

  // owner 2026-12-31: the return says the shop's profit on the phone now — 10,000 sale profit
  // taken back, 2,000 cut kept → 2,000 — on the report, its detail and the returns list
  await page.goto('/returns')
  await expect(page.getByTestId('ret-row-profit').first()).toContainText('2,000', { timeout: 20_000 })
  await page.getByTestId('ret-row').first().click()
  await expect(page.getByTestId('ret-profit-left')).toContainText('2,000')
  await page.goto('/returns/sale')
  await expect(page.getByTestId('retl-row-profit').first()).toContainText('2,000', { timeout: 20_000 })
  await expect(page.getByTestId('retl-row-profit').first()).toContainText('10,000')

  // the other bill's line: Return opens the return form; "Any cutting?" works the credit out
  await page.goto(`/sales/${billC.id}`)
  await page.getByTestId('line-return').click()
  await expect(page).toHaveURL(/\/return\/new\?invoice=.*&line=/)
  await page.getByTestId('return-cutting').waitFor({ timeout: 20_000 }).catch(async () => { await page.getByRole('button', { name: /^Next/ }).first().click() })
  await page.getByTestId('return-cutting').fill('3000')
  await expect(page.getByTestId('return-credit')).toHaveValue('37000')
  await page.getByTestId('return-credit').fill('35000')
  await expect(page.getByTestId('return-cutting')).toHaveValue('5000')

  // the people's phones lists: Return on the customer's sold phone, Give back on the dealer's
  await page.goto(`/parties/${ali.id}?tab=phones`)
  await expect(page.getByTestId('unit-return').first()).toBeVisible({ timeout: 20_000 })
  await page.goto(`/parties/${sup.id}?tab=phones`)
  const giveBack = page.getByTestId('unit-row').filter({ hasText: '358240051111110' }).getByTestId('unit-return')
  await expect(giveBack).toHaveText(/Give back/)
  await giveBack.click()
  await expect(page).toHaveURL(new RegExp(`/purchases/${pur.id}\\?return=`))
})
