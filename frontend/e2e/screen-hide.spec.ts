/** ADR-167: the eye in the top bar hides cost and profit, the khata, dealers' balances or asking
 *  prices on this screen while someone looks on — everywhere, also after a reload — and one tap
 *  brings them back; and the stock's sheets have their own tab. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const A = '490154203237518'
test.setTimeout(150_000)

async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.auth') ?? '{}').state.accessToken as string)
}

test('the eye hides figures on this screen; the stock sheets have a tab', async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Eye Shop')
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
  const dealer = await post('/api/v1/parties', { name: 'Rehman Traders', phone: '03005555555', kinds: ['supplier'] })
  const pur = await post('/api/v1/purchases', { kind: 'supplier', party_id: dealer.id, devices: [{ device: { imei1: A, brand_id: sam.id, model_id: models[0].id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 31000, asking_price: 36500 }], paid: 10000 })
  const dev = pur.lines[0].device_id

  // a phone's page: the cost and the asking price are there
  await page.goto(`/stock/${dev}`)
  await expect(page.getByTestId('dline-cost')).toContainText('31,000')
  await expect(page.getByTestId('dline-asking')).toContainText('36,500')

  // the eye: hide cost and profit, and the asking prices
  await page.getByTestId('hide-eye').click()
  const menu = page.getByTestId('hide-menu')
  await expect(menu).toBeVisible()
  await page.screenshot({ path: 'test-results/hide-menu.png' })
  await menu.getByTestId('hide-cost').check()
  await menu.getByTestId('hide-asking').check()
  await menu.getByTestId('hide-done').click()
  await expect(page.getByTestId('hide-eye')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('device-easy')).toBeVisible()
  await expect(page.getByTestId('device-easy')).not.toContainText('31,000')
  await expect(page.getByTestId('dline-asking')).not.toContainText('36,500')
  await page.screenshot({ path: 'test-results/hide-device.png' })

  // every module follows: the stock list, and a page that is all cost says it is hidden
  await page.goto('/stock')
  await expect(page.getByText(/Samsung/).first()).toBeVisible()
  await expect(page.locator('body')).not.toContainText('36,500')
  await expect(page.locator('body')).not.toContainText('31,000')
  await expect(page.getByTestId('hide-dots').first()).toBeVisible()
  // … also after a reload
  await page.reload()
  await expect(page.getByTestId('hide-eye')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Samsung/).first()).toBeVisible()
  await expect(page.locator('body')).not.toContainText('36,500')

  // one tap brings everything back
  await page.getByTestId('hide-eye').click()
  await page.getByTestId('hide-none').click()
  await page.getByTestId('hide-done').click()
  await expect(page.getByTestId('hide-eye')).toHaveAttribute('aria-pressed', 'false')
  await page.goto(`/stock/${dev}`)
  await expect(page.getByTestId('dline-cost')).toContainText('31,000')
  await expect(page.getByTestId('dline-asking')).toContainText('36,500')

  // the stock's sheets: their own tab, nothing to scroll for
  await page.goto('/stock/summary')
  await page.getByTestId('stock-tabs').getByRole('link', { name: 'Sheets' }).click()
  await expect(page).toHaveURL(/\/stock\/sheets$/)
  await expect(page.getByTestId('tally-card')).toBeVisible()
  await expect(page.getByTestId('sheet-list')).toBeVisible()
  await expect(page.getByTestId('sheet-items')).toBeVisible()
  await expect(page.getByTestId('sheet-worth')).toBeVisible()
  await page.screenshot({ path: 'test-results/stock-sheets.png' })
})
