/** ADR-188 (shopkeepers 2026-12-17): cash & bank in the shopkeeper's own words. The opening money of
 *  every account with its history, old udhaar typed as "Money paid" moved out of the cash, closing a
 *  day account by account, a day of the paper notebook, the day's page, the list as cards and as a
 *  table, the daily hisaab, his own money; Urdu, phone width; a salesman sees none of it. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(300_000)
test.use({ actionTimeout: 20_000 })

const iso = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/cd-${name}.png`, fullPage: true })
async function login(page: Page, phone: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(phone.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
}

test('cash & bank day by day', async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'UK Days', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const ali = await post('/parties', { name: 'Ali Saleh', phone: '03215551311', kinds: ['customer'] })
  const hassan = await post('/parties', { name: 'Hassan Gol', phone: '03215551312', kinds: ['customer'] })
  await post('/ledger/accounts', { kind: 'bank', name: 'UBL', opening_balance: 0 })
  // the shop's own mistake: old dues typed as money paid, and 41,000 really received
  await post('/payments', { party_id: ali.id, direction: 'out', amount: 33000 })
  await post('/payments', { party_id: hassan.id, direction: 'out', amount: 122000 })
  await post('/payments', { party_id: ali.id, direction: 'in', amount: 41000 })
  const owes = async (id: string) => Number((await get(`/parties/${id}`)).balance)
  const before = [await owes(ali.id), await owes(hassan.id)]

  await login(page, ph)
  await page.goto('/more/cash')
  await expect(page.getByTestId('cd-sum-now')).toContainText('114,000')
  await expect(page.getByTestId('cd-below')).toBeVisible()

  // the opening money of two accounts in one go, then its history
  await page.getByTestId('cd-do-opening').click()
  const open = page.getByTestId('cd-opening-sheet')
  await open.getByRole('spinbutton', { name: 'Cash', exact: true }).fill('86000')
  await open.getByRole('spinbutton', { name: 'UBL' }).fill('6000')
  await expect(page.getByTestId('cd-opening-total')).toContainText('92,000')
  await page.getByTestId('cd-opening-save').click()
  await expect(page.getByTestId('cd-opening-history')).toContainText('86,000')
  await shot(page, 'opening')
  await page.keyboard.press('Escape')

  // since the start: the 86,000 and the 41,000 stand in plus beside what went out
  await page.getByTestId('cd-span-start').click()
  await expect(page.getByTestId('cd-sum-opening')).toContainText('92,000')
  await expect(page.getByTestId('cd-sum-in')).toContainText('41,000')
  await expect(page.getByTestId('cd-sum-out')).toContainText('155,000')
  await expect(page.getByTestId('cd-sum-now')).toContainText('−')
  await shot(page, 'today-below')

  // old udhaar out of the cash: the server's preview, then the move; nobody's khata changes
  await page.getByTestId('cd-open-dues').click()
  await expect(page.getByTestId('cd-due')).toHaveCount(2)
  await page.getByTestId('cd-dues-all').check()
  await expect(page.getByTestId('cd-due-after')).toContainText('127,000')
  await shot(page, 'dues')
  await page.getByTestId('cd-dues-save').click()
  await expect(page.getByTestId('cd-dues-done')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('cd-sum-now')).toContainText('133,000')
  await expect(page.getByTestId('cd-below')).toHaveCount(0)
  expect([await owes(ali.id), await owes(hassan.id)]).toEqual(before)

  // close the day, each account on its own line
  await page.getByTestId('cd-do-close').click()
  const close = page.getByTestId('cd-close-sheet')
  await expect(close.getByTestId('cd-count')).toHaveCount(2)
  await close.getByRole('spinbutton', { name: 'Cash', exact: true }).fill('126500')
  await close.getByTestId('cd-same').click()
  await expect(page.getByTestId('cd-close-total')).toContainText('132,500')
  await expect(close).toContainText('Short')
  await shot(page, 'close')
  await page.getByTestId('cd-close-save').click()
  await expect(page.getByTestId('cd-close-done')).toContainText('500')
  await page.getByTestId('cd-close-done').getByRole('button', { name: 'Done' }).click()

  // two days of the notebook: the second starts from the first one's night
  await page.getByTestId('cd-do-notebook').click()
  await page.getByTestId('cd-notebook-date').fill(iso(40))
  await page.getByTestId('cd-note-opening').first().getByRole('spinbutton').fill('20000')
  await page.getByTestId('cd-note-add-in').click()
  await page.getByTestId('cd-note-in').getByPlaceholder('From whom').fill('Ali')
  await page.getByTestId('cd-note-in').getByRole('spinbutton').fill('15000')
  await page.getByTestId('cd-note-add-out').click()
  await page.getByTestId('cd-note-out').getByPlaceholder('To whom').fill('Rent')
  await page.getByTestId('cd-note-out').getByRole('spinbutton').fill('5000')
  await page.getByTestId('cd-note-closing').first().getByRole('spinbutton').fill('30000')
  await shot(page, 'notebook')
  await page.getByTestId('cd-notebook-next').click()
  await expect(page.getByTestId('cd-notebook-date')).toHaveValue(iso(39))
  await expect(page.getByTestId('cd-note-opening').first().getByRole('spinbutton')).toHaveValue('30000')
  await page.keyboard.press('Escape')

  // day by day: cards, table, a day's page
  await page.getByTestId('cd-tab-days').click()
  await expect(page.getByTestId('cd-n-closed')).toHaveText('1')
  await expect(page.getByTestId('cd-n-notebook')).toHaveText('1')
  await page.getByTestId('cd-only-all').click()
  await expect(page.getByTestId('cd-day-card')).toHaveCount(2)
  await shot(page, 'days')
  await page.getByRole('radio', { name: 'Table' }).click()
  const table = page.getByTestId('lv-table-cash-days')
  for (const w of [1366, 1024, 360]) { await page.setViewportSize({ width: w, height: 900 }); await expect(table).toContainText('133,000'); await fits(page); await table.screenshot({ path: `test-results/cd-table-${w}.png` }) }
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.getByRole('radio', { name: 'Cards' }).click()
  await page.getByTestId('cd-day-card').first().click()
  await expect(page.getByTestId('cd-day')).toContainText('Short')
  await expect(page.getByTestId('cd-day-sum-in')).toContainText('41,000')
  await shot(page, 'day')
  await page.getByTestId('cd-day-reopen').click()
  await page.getByLabel('Why?').fill('counted wrong')
  await page.getByRole('button', { name: 'Open this day again' }).last().click()
  await expect(page.getByTestId('cd-day-reopen')).toHaveCount(0)

  // the accounts and their book: the opening money is a line of it; his own money goes in and out
  await page.goto('/more/cash?tab=book')
  await expect(page.getByTestId('cashx-opening')).toContainText('86,000')
  await page.getByTestId('cashx-manual').click()
  await page.getByTestId('cashx-manual-in').click()
  await page.getByTestId('cd-owner-amount').fill('5000')
  await page.getByTestId('cd-owner-save').click()
  await expect(page.getByTestId('cd-owner-money')).toContainText('5,000')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('cashx-book-balance')).toContainText('132,000')
  await shot(page, 'book')

  // the daily hisaab carries the same day
  await page.goto('/hisaab')
  await expect(page.getByTestId('cd-hisaab-sum-now')).toContainText('138,000')
  await shot(page, 'hisaab')

  // phone width, Urdu and dark
  await page.setViewportSize({ width: 360, height: 780 })
  for (const p of ['/more/cash', '/more/cash?tab=days', '/more/cash?tab=book', '/hisaab']) { await page.goto(p); await page.waitForLoadState('networkidle'); await fits(page) }
  await page.goto('/more/cash'); await expect(page.getByTestId('cd-sum')).toBeVisible(); await shot(page, 'phone-today')
  await page.evaluate(() => localStorage.setItem('locale', 'ur'))
  await page.goto('/more/cash?tab=days')
  await expect(page.getByTestId('cd-tab-days')).toContainText('دن بہ دن')
  await fits(page); await shot(page, 'phone-days-ur')
  await page.goto('/more/cash'); await page.getByTestId('cd-do-close').click(); await expect(page.getByTestId('cd-count').first()).toBeVisible(); await fits(page); await page.screenshot({ path: 'test-results/cd-phone-close-ur.png' })
})

test('a salesman sees no opening, days or owner money', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const n = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const [o, sm] = [n(), n()]
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Days S', owner_name: 'Owner', phone: o, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const r = await request.post('/api/v1/staff', { headers: h, data: { name: 'Sales', phone: sm, password: 'e2e-secret-1', role: 'salesman' } })
  expect(r.ok(), await r.text()).toBeTruthy()
  await login(page, sm)
  await page.goto('/more/cash')
  await expect(page.getByTestId('cashx-accounts')).toBeVisible()
  await expect(page.getByTestId('cd-tab-today')).toHaveCount(0)
})
