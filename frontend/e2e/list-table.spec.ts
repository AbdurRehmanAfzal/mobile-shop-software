/** Cards or a table on every list (shopkeepers 2026-12-16, ADR-183): one tap switches them all; a table
 *  sorts by a heading, shows the columns picked, and does the row's work — open, receive, edit,
 *  delete — from the end of the line. Cards stay what a shop sees until it chooses. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(600_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

function imei(base: string): string {
  const d = base.split('').map(Number)
  let sum = 0
  for (let i = 0; i < 14; i++) { let x = d[i]; if (i % 2 === 1) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return base + String((10 - (sum % 10)) % 10)
}
// the page, and every table inside its own place (ADR-185): nothing slides sideways, nothing is cut
const over = (page: Page) => page.evaluate(() => Math.max(
  document.documentElement.scrollWidth - document.documentElement.clientWidth,
  ...Array.from(document.querySelectorAll('main table')).map((t) => Math.round(Math.max(t.getBoundingClientRect().width, t.scrollWidth) - t.parentElement!.getBoundingClientRect().width)),
))

test('every list as a table: switch once, sort, columns, and the row does the work', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Table Mobiles', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const b = (await get('/catalogue/brands')).find((x: { name: string }) => x.name === 'Nokia')
  const ms = await get(`/catalogue/models?brand_id=${b.id}`)
  const dealer = await post('/parties', { name: 'Zahid Dealer', phone: '03217775171', kinds: ['supplier'], city: 'Lahore' })
  const ahmed = await post('/parties', { name: 'Ahmed Khan', phone: '03007775171', kinds: ['customer'] })
  const bilal = await post('/parties', { name: 'Bilal Raza', phone: '03007775172', kinds: ['customer'] })
  await post('/parties', { name: 'Zain Lab', phone: '03004445171', kinds: ['technician'] })
  const t = String(Date.now()).slice(-3)
  const dev = (n: number, cost: number) => ({ device: { imei1: imei(`3569380361${n}${t}`), brand_id: b.id, model_id: ms[0].id, condition: 'box_pack', pta_status: 'pta_approved', asking_price: cost + 2000 }, cost })
  const buy = await post('/purchases', { kind: 'supplier', party_id: dealer.id, devices: [dev(1, 10000), dev(2, 12000), dev(3, 14000), dev(4, 16000)], paid: 20000 })
  const ids = buy.lines.map((l: { device_id: string }) => l.device_id)
  await post('/sales', { party_id: ahmed.id, devices: [{ device_id: ids[0], price: 13000 }], paid: 3000 })
  await post('/sales', { party_id: bilal.id, devices: [{ device_id: ids[1], price: 15000 }], paid: 11000 })
  await post('/loans', { device_id: ids[2], party_id: dealer.id })
  await post('/payments', { party_id: dealer.id, direction: 'out', amount: 2000 })
  await post('/accessories', { name: 'Type-C cable', category: 'cable', price: 300, reorder_level: 3, opening_qty: 20, opening_cost: 150 })
  await post('/accessories', { name: 'Airpods case', category: 'case', price: 900, opening_qty: 2, opening_cost: 400 })
  const cats = await get('/expenses/categories')
  await post('/expenses', { category_id: cats.find((c: { key: string }) => c.key === 'rent').id, amount: 5000, description: 'October rent' })
  await post('/expenses', { category_id: cats.find((c: { key: string }) => c.key === 'tea').id, amount: 100 })
  await post('/repairs', { party_id: ahmed.id, device_desc: 'Samsung A54', fault_codes: ['screen'], estimate: 6000 })

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })

  // cards until the shop chooses
  await page.goto('/khata')
  await expect(page.getByTestId('lv-bar-khata')).toBeVisible()
  await expect(page.getByTestId('lv-table-khata')).toHaveCount(0)
  await page.getByTestId('lv-table').click()
  const khata = page.getByTestId('lv-table-khata')
  await expect(khata.getByTestId('lv-row').first()).toBeVisible()

  // sort by what is owed to the shop: low → high, then high → low
  await khata.getByTestId('lv-sort-get').click()
  await expect(khata.getByTestId('lv-row').first()).toContainText('Bilal Raza')
  await khata.getByTestId('lv-sort-get').click()
  await expect(khata.getByTestId('lv-row').first()).toContainText('Ahmed Khan')
  await expect(khata.getByTestId('lv-row').first()).toContainText('10,000')

  // the columns are the shopkeeper's, and stay after a reload
  await page.getByTestId('lv-fields').click()
  await page.getByTestId('lv-field-kind').click()
  await page.getByTestId('lv-field-since').click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  await expect(khata.locator('td [data-col="since"], td[data-col="since"]').first()).toBeVisible()
  await expect(khata.locator('[data-col="kind"]')).toHaveCount(0)

  // money received from the row itself
  await khata.getByTestId('lv-row').filter({ hasText: 'Ahmed Khan' }).getByTestId('lv-got').click()
  await expect(page.getByTestId('sheet-panel')).toContainText('Ahmed Khan')
  await page.keyboard.press('Escape')

  // on a phone the two money buttons stand at the foot, above the tabs, and never over a row (ADR-185)
  await page.setViewportSize({ width: 360, height: 640 })
  const dockClear = async (last: string) => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.waitForTimeout(300)
    const dock = (await page.getByTestId('money-dock').boundingBox())!
    const nav = (await page.locator('nav.fixed').last().boundingBox())!
    expect(Math.abs(dock.y + dock.height - nav.y)).toBeLessThanOrEqual(2)
    const row = (await page.locator(last).last().boundingBox())!
    expect(row.y + row.height).toBeLessThanOrEqual(dock.y + 1)
  }
  await dockClear('[data-testid="lv-row"]')
  await page.screenshot({ path: 'test-results/dock-khata.png' })
  await page.goto(`/parties/${ahmed.id}`)
  await expect(page.getByTestId('party-got')).toBeVisible()
  await dockClear('main section')
  await page.screenshot({ path: 'test-results/dock-party.png' })
  await page.goto(`/parties/${ahmed.id}?tab=lenden`)
  await expect(page.getByTestId('lending-give')).toBeVisible()
  await dockClear('main section')
  await page.screenshot({ path: 'test-results/dock-lenden.png' })
  await page.getByTestId('lending-give').click()
  await expect(page.getByTestId('sheet-panel')).toBeVisible()
  await page.keyboard.press('Escape')
  // the tables drawn by hand: ledgers
  for (const to of ['/stock/ledger', '/sale-purchase', '/sale-purchase?tab=ledger', '/audit/sales?view=models', '/partners', `/parties/${dealer.id}?tab=phones`, `/parties/${dealer.id}?tab=ledger`, `/stock/${ids[0]}`]) {
    for (const w of [320, 390, 1024, 1280]) {
      await page.setViewportSize({ width: w, height: 900 })
      await page.goto(to)
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
      await expect.poll(() => over(page), { message: `${to} ${w}` }).toBeLessThanOrEqual(1)
      await page.screenshot({ path: `test-results/hand-${to.replace(/[^a-z]+/g, '-').slice(0, 30)}-${w}.png`, fullPage: true })
    }
  }

  // the same choice on every other list
  const lists: [string, string, string][] = [
    ['/parties', 'parties', 'Zahid Dealer'], ['/sales', 'sales', 'Ahmed Khan'], ['/purchases', 'purchases', 'Zahid Dealer'], ['/payments', 'payments', 'Zahid Dealer'],
    ['/accessories', 'items', 'Type-C cable'], ['/loans', 'loans', 'Zahid Dealer'], ['/expenses', 'expenses', 'October rent'], ['/repairs', 'repairs', 'Samsung A54'],
    ['/repairs?tab=customers', 'repair-customers', 'Ahmed Khan'], ['/repairs?tab=labs', 'labs', 'Zain Lab'], ['/invoices', 'invoices', 'Bilal Raza'],
    ['/sale-purchase?tab=bills', 'trade-sales', 'Bilal Raza'], ['/sale-purchase?tab=parties', 'trade-buyers', 'Ahmed Khan'], ['/balances', 'balances-imei', 'Ahmed Khan'],
    ['/stock/people', 'stock-people', 'Zahid Dealer'], ['/more/staff', 'staff', 'Owner'], ['/more/catalogue', 'catalogue', 'Nokia'],
  ]
  for (const [to, id, text] of lists) {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(to)
    const table = page.getByTestId(`lv-table-${id}`)
    await expect(table, to).toBeVisible({ timeout: 60_000 })
    if (text) await expect(table, to).toContainText(text)
    for (const w of [1920, 1024, 1280]) {
      await page.setViewportSize({ width: w, height: 900 })
      await expect.poll(() => over(page), { message: `${to} ${w}` }).toBeLessThanOrEqual(1)
    }
    await page.screenshot({ path: `test-results/lv-${id}.png`, fullPage: true })
    for (const loc of ['en', 'ur', 'roman']) {
      await page.evaluate((l) => localStorage.setItem('locale', l), loc)
      await page.setViewportSize({ width: 360, height: 800 })
      await page.reload()
      await expect(table, `${to} ${loc}`).toBeVisible({ timeout: 60_000 })
      for (const w of [320, 390, 360]) {
        await page.setViewportSize({ width: w, height: 800 })
        await expect.poll(() => over(page), { message: `${to} ${loc} ${w}` }).toBeLessThanOrEqual(1)
      }
      await page.screenshot({ path: `test-results/lv-${id}-${loc}-360.png` })
    }
    await page.evaluate(() => localStorage.setItem('locale', 'en'))
  }
  await page.setViewportSize({ width: 1280, height: 900 })

  // the stock: phones and, on the same screen, the items — with sell, sticker, edit and delete
  await page.goto('/stock')
  const stock = page.getByTestId('stock-table')
  await expect(stock).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('lv-table-items')).toContainText('Airpods case')
  for (const w of [320, 360, 1024, 1280]) {
    await page.setViewportSize({ width: w, height: 900 })
    await expect.poll(() => over(page), { message: `/stock ${w}` }).toBeLessThanOrEqual(1)
    await page.screenshot({ path: `test-results/lv-stock-${w}.png`, fullPage: true })
  }
  await stock.getByTestId('lv-sell').first().click()
  await expect(page).toHaveURL(/\/sale\/new/)

  // edit a customer from his row, then delete an expense entered by mistake
  await page.goto('/parties')
  await page.getByTestId('lv-table-parties').getByTestId('lv-row').filter({ hasText: 'Bilal Raza' }).getByRole('button', { name: 'Edit' }).click()
  await expect(page).toHaveURL(/\/parties\/.+/)
  await page.goto('/expenses')
  const exp = page.getByTestId('lv-table-expenses')
  await exp.getByTestId('lv-sort-amount').click()
  await exp.getByTestId('lv-row').first().getByRole('button', { name: /Delete/ }).click()
  const dlg = page.getByTestId('sheet-panel')
  await expect(dlg).toBeVisible()
  await page.screenshot({ path: 'test-results/lv-delete.png' })
  await page.keyboard.press('Escape')

  // back to cards: everywhere, the stock too
  await page.getByTestId('lv-cards').click()
  await expect(page.getByTestId('lv-table-expenses')).toHaveCount(0)
  await page.goto('/stock')
  await expect(page.getByTestId('stock-fields')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('stock-table')).toHaveCount(0)
})
