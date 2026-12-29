/** Owner (2026-12-29, ADR-209): a phone sold for 550,000 (300,000 paid) comes back with a 50,000
 *  cut while the same customer has a second bill of 650,000 open. The khata says 400,000 at once;
 *  "Adjust now" on the Len-den tab puts the 250,000 the return left on the second bill, the bill
 *  says where its paid came from, and Undo puts both bills back. */

import { expect, test } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(150_000)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
})

test('what a return left on a bill pays the next bill, and the move can be undone', async ({ page, request }) => {
  const owner = phone()
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: `Settle ${owner.slice(-4)}`, owner_name: 'Settle Owner', phone: owner, password: 'owner1234' } })).ok()).toBeTruthy()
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
  const waqas = await post('/parties', { name: 'Waqas Discovery', phone: '03214440001', kinds: ['customer'] })
  const pur = await post('/purchases', { kind: 'supplier', party_id: sup.id, devices: [{ device: dev('490154203237518'), cost: 526000, asking_price: 550000 }, { device: dev('356938035643809'), cost: 600000, asking_price: 650000 }], paid: 0 })
  const [a, b] = pur.lines.map((l: { device_id: string }) => l.device_id)
  const bill1 = await post('/sales', { party_id: waqas.id, devices: [{ device_id: a, price: 550000 }], paid: 300000 })
  const bill2 = await post('/sales', { party_id: waqas.id, devices: [{ device_id: b, price: 650000 }], paid: 0 })
  await post('/returns/sale', { invoice_id: bill1.id, line_ids: [bill1.lines[0].id], settlement: 'income', refund_amount: 0, kept_amount: 50000 })

  // the Len-den tab offers it, and says it came from the return
  await page.goto(`/parties/${waqas.id}?tab=lenden`)
  const box = page.getByTestId('lending-settle')
  await expect(box.getByTestId('lending-settle-returns')).toContainText('250,000')
  await box.getByRole('button', { name: /Adjust now/ }).click()
  await expect(page.getByTestId('lending-settled')).toContainText('250,000')

  // the second bill: 250,000 paid, from the returned bill, 400,000 still due
  await page.goto(`/sales/${bill2.id}`)
  await expect(page.getByTestId('bill-moves')).toContainText(bill1.no)
  await expect(page.getByTestId('bill-moves')).toContainText('250,000')
  expect((await get(`/sales/${bill2.id}`)).balance_due).toBe('400000.00')

  // undo: both bills as they were, the note gone
  await page.getByTestId('bill-move-undo').click()
  await expect(page.getByTestId('bill-moves')).toHaveCount(0)
  expect((await get(`/sales/${bill2.id}`)).paid).toBe('0.00')
  expect((await get(`/sales/${bill1.id}`)).paid).toBe('300000.00')
})

test('the return form tells the money step by step, and the khata says each line in words', async ({ page, request }) => {
  const owner = phone()
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: `Story ${owner.slice(-4)}`, owner_name: 'Story Owner', phone: owner, password: 'owner1234' } })).ok()).toBeTruthy()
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
  const waqas = await post('/parties', { name: 'Waqas Discovery', phone: '03214440001', kinds: ['customer'] })
  const pur = await post('/purchases', { kind: 'supplier', party_id: sup.id, devices: [{ device: dev('490154203237518'), cost: 526000, asking_price: 550000 }, { device: dev('356938035643809'), cost: 600000, asking_price: 650000 }], paid: 0 })
  const [a, b] = pur.lines.map((l: { device_id: string }) => l.device_id)
  const bill1 = await post('/sales', { party_id: waqas.id, devices: [{ device_id: a, price: 550000 }], paid: 300000 })
  await post('/sales', { party_id: waqas.id, devices: [{ device_id: b, price: 650000 }], paid: 0 })

  await page.goto(`/return/new?invoice=${bill1.id}&line=${bill1.lines[0].id}`)
  await page.getByTestId('return-credit').fill('500000')
  await page.getByRole('button', { name: 'Keep in khata' }).click()
  await page.getByRole('button', { name: 'Take it back' }).click()
  const story = page.getByTestId('pv-story')
  await expect(story.getByTestId('pv-st-bill')).toContainText('550,000')
  await expect(story.getByTestId('pv-st-due')).toContainText('250,000')
  await expect(story.getByTestId('pv-st-paid')).toContainText('300,000')
  await expect(story.getByTestId('pv-st-cut')).toContainText('50,000')
  await expect(story.getByTestId('pv-st-left')).toContainText('250,000')
  await expect(story.getByTestId('pv-st-adjust')).toContainText('250,000')
  await expect(page.getByTestId('pv-khata-after')).toContainText('400,000')
  await expect(page.getByTestId('pv-margin-back')).toContainText('24,000')
  await page.getByTestId('return-confirm').screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/return-story.png` : 'test-results/return-story.png' })
  await page.getByTestId('return-confirm-btn').click()

  // the done step offers the adjust at once
  await expect(page.getByTestId('return-settle')).toContainText('250,000')
  await page.getByTestId('return-settle-btn').click()
  await expect(page.getByTestId('return-settled')).toContainText('250,000')

  // the khata's lines in words
  await page.goto(`/parties/${waqas.id}?tab=ledger`)
  const said = page.getByTestId('pkh-said')
  await expect(said.filter({ hasText: 'Cut on the return' })).toHaveCount(1)
  await expect(said.filter({ hasText: 'Came back:' })).toHaveCount(1)
  await expect(said.filter({ hasText: 'Waqas Discovery paid on bill' })).toHaveCount(1)
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/khata-words.png` : 'test-results/khata-words.png', fullPage: true })
})
