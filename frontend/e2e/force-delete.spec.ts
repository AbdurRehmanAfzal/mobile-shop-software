/** ADR-165: delete with everything that stands in the way. A demo dealer and a demo customer with a
 *  purchase, a sale on udhaar and payments: the sale's delete says "first do this" and offers the
 *  owner all of it at once; a person is deleted with every entry of theirs; the cash book's lines
 *  carry a delete for the owner. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const A = '490154203237518'
const B = '356938035643809'
test.setTimeout(180_000)

async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
}

test('demo entries are deleted with everything attached', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Force Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()

  const h = { Authorization: `Bearer ${await token(page)}` }
  const post = async (url: string, data: unknown) => { const r = await request.post(url, { headers: h, data }); expect(r.status(), await r.text()).toBe(201); return r.json() }
  const get = async (url: string) => (await request.get(url, { headers: h })).json()
  const brands = await get('/api/v1/catalogue/brands')
  const sam = brands.find((x: { name: string }) => x.name === 'Samsung')
  const models = await get(`/api/v1/catalogue/models?brand_id=${sam.id}`)
  const dev = (imei: string) => ({ imei1: imei, brand_id: sam.id, model_id: models[0].id, condition: 'box_pack', pta_status: 'pta_approved' })
  const dealer = await post('/api/v1/parties', { name: 'Demo Dealer', phone: '03005550001', kinds: ['supplier'] })
  const cust = await post('/api/v1/parties', { name: 'Demo Customer', phone: '03005550002', kinds: ['customer'] })
  const pur = await post('/api/v1/purchases', { kind: 'supplier', party_id: dealer.id, devices: [{ device: dev(A), cost: 30000, asking_price: 35000 }, { device: dev(B), cost: 30000, asking_price: 35000 }], paid: 20000 })
  await post('/api/v1/payments', { party_id: dealer.id, direction: 'out', amount: 10000 })
  const inv = await post('/api/v1/sales', { party_id: cust.id, devices: [{ device_id: pur.lines[0].device_id, price: 35000 }], paid: 10000 })
  await post('/api/v1/payments', { party_id: cust.id, direction: 'in', amount: 5000 })

  // the sale: its delete says what stands in the way, and offers all of it at once
  await page.goto(`/sales/${inv.id}?delete=1`)
  const box = page.getByTestId('delete-blockers')
  await expect(box).toBeVisible()
  await box.getByTestId('fdel-open').click()
  const sheet = page.getByTestId('fdel-sheet')
  await expect(sheet.getByTestId('fdel-step')).toHaveCount(2) // the payment, then the bill
  await expect(sheet).toContainText('Payment')
  await expect(sheet).toContainText('Sale bill')
  await expect(sheet.getByTestId('fdel-confirm')).toBeDisabled()
  await sheet.getByTestId('fdel-reason').fill('demo entries')
  await expect(sheet.getByTestId('fdel-confirm')).toBeDisabled() // the tick too
  await page.screenshot({ path: 'test-results/force-sale.png' })
  await sheet.getByTestId('fdel-read').check()
  await sheet.getByTestId('fdel-confirm').click()
  await expect(page.getByTestId('fdel-done')).toBeVisible()
  await page.getByTestId('fdel-close').click()
  expect((await get(`/api/v1/sales/${inv.id}`)).status).toBe('void')
  expect((await get(`/api/v1/parties/${cust.id}`)).balance).toBe('0.00')

  // the cash book: the owner's delete on a line
  await page.goto('/more/cash?tab=book')
  await expect(page.getByTestId('cashx-row').first()).toBeVisible()
  await expect(page.getByTestId('cashx-row').getByTestId('fdel-open').first()).toBeVisible()

  // the dealer: with every entry of theirs, after the list and a copy of the ledger
  await page.goto(`/parties/${dealer.id}`)
  const force = page.getByTestId('party-force')
  await force.scrollIntoViewIfNeeded()
  await force.getByTestId('fdel-open').click()
  const s2 = page.getByTestId('fdel-sheet')
  await expect(s2.getByTestId('fdel-step')).toHaveCount(3) // the payment to him, his bill, the person
  await expect(s2).toContainText('Keep a copy of their ledger first')
  await page.screenshot({ path: 'test-results/force-party.png' })
  await s2.getByTestId('fdel-reason').fill('demo dealer')
  await s2.getByTestId('fdel-read').check()
  await s2.getByTestId('fdel-confirm').click()
  await expect(page.getByTestId('fdel-done')).toBeVisible()
  await page.getByTestId('fdel-close').click()
  await expect(page).toHaveURL(/\/parties$/)
  expect((await get(`/api/v1/purchases/${pur.id}`)).status).toBe('voided')
  const people = (await get('/api/v1/parties')).map((p: { name: string }) => p.name)
  expect(people).not.toContain('Demo Dealer')
  // every rupee that moved for them is reversed
  const accounts = await get('/api/v1/ledger/accounts')
  expect(accounts[0].balance).toBe('0.00')
})
