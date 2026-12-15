/** ADR-178 (shopkeepers 2026-12-15): a minus on the home screen is explained in plain words — is it
 *  a loss, how it was made (the steps add up to the card) and what puts it right. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(180_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

async function login(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
}

test('why minus: profit, in hand, cash & bank', async ({ browser, request }) => {
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Minus Shop', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (url: string, data: unknown) => {
    const r = await request.post(url, { headers: h, data })
    expect(r.ok(), await r.text()).toBeTruthy()
    return r.json()
  }
  const brand = (await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()).find((b: { name: string }) => b.name === 'Nokia')
  const model = (await (await request.get(`/api/v1/catalogue/models?brand_id=${brand.id}&q=105`, { headers: h })).json())[0]
  const device = (imei1: string) => ({ imei1, brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved', warranty_months: 0 })
  const dealer = await post('/api/v1/parties', { kinds: ['supplier'], name: 'Hafeez Centre', phone: '03001237777' })
  // two phones paid for in cash nobody wrote down, one sold with 5,000 margin, rent of 40,000
  const pur = await post('/api/v1/purchases', { kind: 'supplier', party_id: dealer.id, devices: ['490154203237518', '356938035643809'].map((i) => ({ device: device(i), cost: 70000, asking_price: 75000 })), paid: 140000 })
  await post('/api/v1/sales', { devices: [{ device_id: pur.lines[0].device_id, price: 75000 }], paid: 75000 })
  const rent = (await (await request.get('/api/v1/expenses/categories', { headers: h })).json()).find((c: { key: string }) => c.key === 'rent')
  await post('/api/v1/expenses', { category_id: rent.id, amount: 40000 })

  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const page = await ctx.newPage()
  await login(page, ph, 'e2e-secret-1')
  const sheet = page.getByTestId('why-sheet')
  const close = async () => { await page.keyboard.press('Escape'); await expect(sheet).toHaveCount(0) }

  await page.getByTestId('glance').screenshot({ path: 'test-results/why-cards.png' })
  // profit: the only one that is a loss — the goods earned, the expenses were more
  await page.getByTestId('why-profit').click()
  await expect(page).toHaveURL(/\/$/) // the card under the button is a link; it did not open
  await expect(page.getByTestId('why-amount')).toHaveText(/−.*35,000/)
  await expect(page.getByTestId('why-verdict')).toHaveAttribute('data-kind', 'profit.expenses')
  await expect(page.getByTestId('why-verdict')).toContainText('did earn Rs. 5,000')
  await expect(page.getByTestId('why-fix-homeExpense')).toContainText('Owner drawing')
  await page.screenshot({ path: 'test-results/why-profit.png', fullPage: true })
  await close()

  // cash & bank: not a loss — the first day's money was never written
  await page.getByTestId('why-cash_bank').click()
  await expect(page.getByTestId('why-amount')).toHaveText(/−.*105,000/)
  await expect(page.getByTestId('why-verdict')).toContainText('This is not a loss')
  await expect(page.getByTestId('why-steps')).toContainText('Never written')
  await expect(page.getByTestId('why-position')).toContainText('70,000')
  await expect(page.getByTestId('why-ever')).toContainText('at a loss of Rs. 35,000')
  await page.getByTestId('sheet-panel').screenshot({ path: 'test-results/why-cash-en.png' })
  // the explanation in the shopkeeper's own words, the app stays in English
  await sheet.getByRole('button', { name: 'Roman', exact: true }).click()
  await expect(page.getByTestId('why-verdict')).toContainText('Yeh nuqsan nahi hai')
  await sheet.getByRole('button', { name: 'اردو', exact: true }).click()
  await expect(page.getByTestId('why-verdict')).toContainText('یہ نقصان نہیں ہے')
  await page.getByTestId('why-verdict').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/why-cash-ur.png' })
  await sheet.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByTestId('why-fix-opening').getByRole('link').click()
  await expect(page).toHaveURL(/\/more\/cash/)
  await expect(page.getByTestId('cash-below-zero').getByTestId('why-cash_bank')).toBeVisible()

  // the true opening money written: the minus is gone, and so is the question
  const acc = (await (await request.get('/api/v1/ledger/accounts', { headers: h })).json())[0]
  expect((await request.patch(`/api/v1/ledger/accounts/${acc.id}`, { headers: h, data: { opening_balance: 200000 } })).ok()).toBeTruthy()
  await page.goto('/')
  await page.getByTestId('why-cash_bank').click()
  await expect(page.getByTestId('why-amount')).toHaveText(/^Rs\. 95,000$/)
  await expect(page.getByTestId('why-fixes')).toHaveCount(0)
  await close()

  // in hand: the stock bought is named
  await page.getByTestId('why-in_hand').click()
  await expect(page.getByTestId('why-verdict')).toContainText('This is not a loss')
  await expect(page.getByTestId('why-steps')).toContainText('Paid for stock')
  await close()
  // every design of the home screen offers it
  for (const layout of ['tiles', 'simple', 'bold']) {
    await page.goto('/more/appearance')
    await page.getByTestId(`look-layout-${layout}`).click()
    await page.goto('/')
    await expect(page.getByTestId('glance')).toHaveAttribute('data-layout', layout)
    for (const f of ['profit', 'in_hand', 'cash_bank']) await expect(page.getByTestId('glance').getByTestId(`why-${f}`)).toBeVisible()
  }
  await ctx.close()
})
