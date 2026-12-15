/** ADR-179 (owner 2026-12-15): PTA tax and a category of the shop's own on a phone's expense, "PTA
 *  tax paid" at the purchase, whose salary it is, and what staff paid from their own pocket. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(240_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

async function login(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
}

test('phone expense, salary and staff pocket money', async ({ browser, request }) => {
  const ph = phone()
  const staffPh = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Staff Money', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (url: string, data: unknown) => {
    const r = await request.post(url, { headers: h, data })
    expect(r.ok(), await r.text()).toBeTruthy()
    return r.json()
  }
  const get = async (url: string) => (await request.get(url, { headers: h })).json()
  const brand = (await get('/api/v1/catalogue/brands')).find((b: { name: string }) => b.name === 'Nokia')
  const model = (await get(`/api/v1/catalogue/models?brand_id=${brand.id}&q=105`))[0]
  const dealer = await post('/api/v1/parties', { kinds: ['supplier'], name: 'Hafeez Centre', phone: '03001237777' })
  const pur = await post('/api/v1/purchases', { kind: 'supplier', party_id: dealer.id, devices: [{ device: { imei1: '490154203237518', brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'non_pta', warranty_months: 0 }, cost: 65000 }], paid: 0 })
  const dev = pur.lines[0].device_id
  await post('/api/v1/staff', { name: 'Ali Sales', phone: staffPh, password: 'e2e-secret-2', role: 'salesman' })

  const ctx = await browser.newContext()
  await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const page = await ctx.newPage()
  await login(page, ph, 'e2e-secret-1')

  // 1. the phone's own line opens the expense on "PTA tax"; it goes into the cost
  await page.goto(`/stock/${dev}`)
  await page.getByTestId('line-pta-tax').click()
  await expect(page.getByTestId('dled-pta')).toBeVisible()
  await expect(page.getByTestId('dled-pta-approved')).toBeChecked()
  await page.getByTestId('dled-expense-amount').fill('12000')
  await page.screenshot({ path: 'test-results/pta-tax.png' })
  await page.getByTestId('dled-expense-save').click()
  await expect(page.getByTestId('dline-pta-tax')).toContainText('Tax paid')
  await expect(page.getByTestId('dline-pta')).toContainText('PTA approved')
  await expect(page.getByTestId('dled-cost-row')).toContainText('PTA tax')
  await expect(page.getByTestId('dline-cost')).toContainText('77,000')
  // a category the list does not have, added in the same form
  await page.getByTestId('dled-add-expense').click()
  await page.getByTestId('dled-expense-newcat').click()
  await page.getByTestId('dled-expense-catname').fill('Polish')
  await page.getByTestId('dled-expense-catadd').click()
  await expect(page.getByTestId('dled-expense-own')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('dled-expense-amount').fill('300')
  await page.getByTestId('dled-expense-save').click()
  await expect(page.getByTestId('dled-cost-row').filter({ hasText: 'Polish' })).toBeVisible()

  // 2. salary: the staff's names; a helper who is not there is added on the spot
  await page.goto('/expenses')
  await page.getByTestId('exp-new').click()
  await page.getByRole('button', { name: 'Salary', exact: true }).click()
  const who = page.getByTestId('exp-staff')
  await expect(who).toContainText('Ali Sales')
  await who.getByTestId('exp-staff-new').click()
  await who.getByTestId('exp-staff-name').fill('Chota Bilal')
  await who.getByTestId('exp-staff-add').click()
  await expect(who.getByRole('button', { name: 'Chota Bilal' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('exp-amount').fill('15000')
  await page.screenshot({ path: 'test-results/salary-staff.png' })
  await page.getByTestId('exp-save').click()
  await expect(page.getByTestId('exp-row').filter({ hasText: 'Chota Bilal' })).toBeVisible()

  // 3. the owner writes what Ali paid from his own pocket: no cash goes out, Ali is owed
  await page.getByTestId('exp-new').click()
  await page.getByRole('button', { name: 'Tea & refreshments', exact: true }).click()
  await page.getByTestId('exp-amount').fill('500')
  await page.getByTestId('exp-pocket').click()
  await expect(page.getByTestId('exp-save')).toBeDisabled() // who paid?
  await page.getByTestId('exp-paid-by').getByRole('button', { name: 'Ali Sales' }).click()
  await page.getByTestId('exp-save').click()
  await expect(page.getByTestId('staff-owed-row')).toContainText('500')
  await expect(page.getByTestId('exp-row').filter({ hasText: 'Ali Sales paid from own pocket' })).toBeVisible()
  expect((await get('/api/v1/ledger/accounts'))[0].balance).toBe('-27300.00') // tax, polish, salary — not the tea

  // 4. Ali himself: he writes it, the owner accepts
  const ctx2 = await browser.newContext()
  await ctx2.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ali = await ctx2.newPage()
  await login(ali, staffPh, 'e2e-secret-2')
  await ali.getByTestId('home-my-expenses').click()
  await expect(ali.getByTestId('my-owed')).toContainText('500')
  await ali.getByTestId('my-add').click()
  await expect(ali.getByRole('button', { name: 'Salary', exact: true })).toHaveCount(0)
  await ali.getByRole('button', { name: 'Transport', exact: true }).click()
  await ali.getByTestId('my-amount').fill('350')
  await ali.getByTestId('my-desc').fill('rickshaw')
  await ali.getByTestId('my-send').click()
  await expect(ali.getByTestId('my-row')).toContainText('Waiting')
  await ali.screenshot({ path: 'test-results/my-expenses.png' })

  await page.goto('/')
  await page.getByTestId('home-claims').click()
  await expect(page.getByTestId('staff-claim')).toContainText('rickshaw')
  await page.screenshot({ path: 'test-results/staff-claim.png' })
  await page.getByTestId('claim-yes').click()
  await expect(page.getByTestId('staff-claim')).toHaveCount(0)
  await expect(page.getByTestId('staff-owed-row')).toContainText('850')
  await ali.reload()
  await expect(ali.getByTestId('my-row')).toContainText('Accepted')
  await expect(ali.getByTestId('my-owed')).toContainText('850')

  // 5. given back from his khata, like any person
  await page.getByTestId('staff-owed-row').click()
  await expect(page).toHaveURL(/\/parties\//)
  await expect(page.getByText('850').first()).toBeVisible()

  await ctx.close()
  await ctx2.close()
})

test('PTA tax paid is an optional pill when a phone is added', async ({ page, request }) => {
  const ph = phone()
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'Tax Pill', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  await login(page, ph, 'e2e-secret-1')
  await page.goto('/stock/opening')
  await page.getByRole('button', { name: 'Add device' }).click()
  await page.getByLabel('IMEI', { exact: true }).fill('490154203237518')
  await page.getByRole('button', { name: 'Nokia', exact: true }).click()
  await page.getByRole('button', { name: /^105/ }).first().click()
  const pill = page.getByTestId('pta-tax-paid')
  await expect(pill).toHaveAttribute('aria-checked', 'false') // nothing is said until it is tapped
  await pill.click()
  await expect(page.getByText('Only a mark')).toBeVisible()
  await pill.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/pta-pill.png' })
  await page.getByLabel('Cost price').fill('8000')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Purchase saved')).toBeVisible()
  await page.goto('/stock/old')
  await page.getByTestId('ostk-row').getByRole('link').first().click()
  await expect(page.getByTestId('dline-pta-tax')).toContainText('Tax paid')
})
