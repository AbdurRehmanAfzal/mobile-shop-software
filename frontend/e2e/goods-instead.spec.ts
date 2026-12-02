/** ADR-164: "a phone or an item instead of money" — the tile under "How was it paid?" on a sale
 *  (one phone: the exchange, already filled), on a purchase, and on money received / paid in a
 *  person's khata, each opening the right form on that person with the khata as the way of paying. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const A = '490154203237518'
const B = '356938035643809'
test.setTimeout(150_000)

async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
}

test('goods instead of money: sale, purchase and khata', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Goods Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()

  const h = { Authorization: `Bearer ${await token(page)}` }
  const post = async (url: string, data: unknown) => { const r = await request.post(url, { headers: h, data }); expect(r.status(), await r.text()).toBe(201); return r.json() }
  const brands = await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()
  const sam = brands.find((x: { name: string }) => x.name === 'Samsung')
  const models = await (await request.get(`/api/v1/catalogue/models?brand_id=${sam.id}`, { headers: h })).json()
  const dev = (imei: string) => ({ imei1: imei, brand_id: sam.id, model_id: models[0].id, condition: 'box_pack', pta_status: 'pta_approved' })
  const dealer = await post('/api/v1/parties', { name: 'Rehman Traders', phone: '03005555555', kinds: ['supplier'] })
  const cust = await post('/api/v1/parties', { name: 'Ahmed Khan', phone: '03219876543', kinds: ['customer'] })
  const pur = await post('/api/v1/purchases', { kind: 'supplier', party_id: dealer.id, devices: [{ device: dev(A), cost: 30000, asking_price: 35000 }, { device: dev(B), cost: 30000, asking_price: 35000 }], paid: 20000 })

  // a sale of one phone: the tile, the panel, and the exchange already filled
  await page.goto(`/sale/new?device=${pur.lines[0].device_id}&party=${cust.id}`)
  const tile = page.getByTestId('pay-goods')
  await tile.scrollIntoViewIfNeeded()
  await tile.click()
  const panel = page.getByTestId('goods-instead')
  await expect(panel).toContainText('He gives a phone or an item instead of money')
  await expect(panel.getByTestId('goods-go')).toContainText('Ahmed Khan')
  await panel.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/goods-sale.png' })
  await panel.getByTestId('goods-exchange').click()
  await expect(page).toHaveURL(/\/exchange\/new\?device=/)
  // the customer is chosen and the form waits for his old phone; the new phone is already picked
  await expect(page.getByRole('button', { name: /Add the old phone|old phone/i }).first()).toBeVisible()
  await page.screenshot({ path: 'test-results/goods-exchange.png' })

  // money received in his khata: goods instead → Add stock from him, on his khata
  await page.goto(`/parties/${cust.id}`)
  await page.getByTestId('party-got').click()
  await page.getByTestId('pay-goods').click()
  await expect(page.getByTestId('goods-instead')).toContainText('comes off what he owes you')
  await page.getByTestId('goods-go').click()
  await expect(page).toHaveURL(/\/purchase\/new\?party=.*onkhata=1/)
  await expect(page.getByText('Ahmed Khan').first()).toBeVisible()

  // money paid to the dealer: goods instead → a sale to him on his khata
  await page.goto(`/parties/${dealer.id}`)
  await page.getByTestId('party-gave').click()
  await page.getByTestId('pay-goods').click()
  await expect(page.getByTestId('goods-instead')).toContainText('comes off what you owe him')
  await page.screenshot({ path: 'test-results/goods-khata.png' })
  await page.getByTestId('goods-go').click()
  await expect(page).toHaveURL(/\/sale\/new\?party=.*onkhata=1/)
})
