/** ADR-191 (shopkeepers 2026-12-18): a wrong entry in Cash & bank is corrected or deleted where it
 *  is seen. A move between accounts and the owner's own money are corrected from the account's
 *  book; a payment and an expense open their own live correction; a day's entries carry the same
 *  buttons; nothing slides sideways on a phone. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(300_000)
test.use({ actionTimeout: 20_000 })

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)

test('cash & bank: every entry can be corrected and deleted from its line', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Cash Fix', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const bal = async (id: string) => Number((await get('/ledger/accounts')).find((a: { id: string }) => a.id === id).balance)
  const ubl = await post('/ledger/accounts', { kind: 'bank', name: 'UBL', opening_balance: 0 })
  const mcb = await post('/ledger/accounts', { kind: 'bank', name: 'MCB', opening_balance: 0 })
  const cash = (await get('/ledger/accounts')).find((a: { is_default: boolean }) => a.is_default)
  const ali = await post('/parties', { name: 'Ali Saleh', phone: '03215551311', kinds: ['customer'] })
  await post('/cash-days/owner-money', { account_id: cash.id, amount: 50000 })
  await post('/ledger/transfers', { from_account_id: cash.id, to_account_id: ubl.id, amount: 5000 })
  await post('/payments', { party_id: ali.id, direction: 'in', amount: 700 })
  const cat = (await get('/expenses/categories'))[0]
  await post('/expenses', { category_id: cat.id, amount: 300, cash_account_id: cash.id, description: 'Tea for the shop' })

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })

  // the cash book: every line of today has its own buttons
  await page.goto(`/more/cash?tab=book&account=${cash.id}`)
  const rows = page.getByTestId('cashx-rows')
  await expect(rows.getByTestId('cd-entry-actions')).toHaveCount(4)
  await fits(page)
  await page.screenshot({ path: 'test-results/cash-crud-book.png', fullPage: true })

  // 1. the move was 3,000 and it went to MCB
  await rows.getByTestId('cashx-row').filter({ hasText: 'UBL' }).getByTestId('cd-entry-edit').click()
  const mv = page.getByTestId('cd-fix-move')
  await expect(mv.getByTestId('cd-fix-amount')).toHaveValue('5000')
  await mv.getByTestId('cd-fix-to').getByRole('button', { name: 'MCB' }).click()
  await mv.getByTestId('cd-fix-amount').fill('3000')
  await expect(mv.getByTestId('cd-fix-save')).toBeDisabled() // a reason is asked
  await mv.getByTestId('cd-fix-reason').fill('wrong bank')
  await page.screenshot({ path: 'test-results/cash-crud-move.png' })
  await mv.getByTestId('cd-fix-save').click()
  await expect(mv).toBeHidden()
  expect(await bal(ubl.id)).toBe(0)
  expect(await bal(mcb.id)).toBe(3000)
  expect(await bal(cash.id)).toBe(50000 - 3000 + 700 - 300)

  // 2. his own money was 20,000, not 50,000
  await rows.getByTestId('cashx-row').filter({ hasText: "Owner" }).filter({ hasNotText: 'Taken back' }).first().getByTestId('cd-entry-edit').click()
  const own = page.getByTestId('cd-fix-owner')
  await expect(own.getByTestId('cd-fix-amount')).toHaveValue('50000')
  await own.getByTestId('cd-fix-amount').fill('20000')
  await own.getByTestId('cd-fix-reason').fill('one figure wrong')
  await own.getByTestId('cd-fix-save').click()
  await expect(own).toBeHidden()
  expect(await bal(cash.id)).toBe(20000 - 3000 + 700 - 300)

  // 3. a payment opens its own correction, an expense its own form
  await rows.getByTestId('cashx-row').filter({ hasText: 'Ali Saleh' }).first().getByTestId('bill-edit').click()
  await expect(page.getByRole('spinbutton').first()).toHaveValue('700')
  await page.keyboard.press('Escape')
  await rows.getByTestId('cashx-row').filter({ hasText: 'Expense' }).getByTestId('bill-edit').click()
  await expect(page).toHaveURL(/\/expenses/)
  await expect(page.getByText('Edit expense')).toBeVisible()
  await expect(page.getByTestId('exp-save')).toBeVisible()

  // 4. the day's page: the same buttons on each entry, and a move is undone from there
  await page.goto('/more/cash?tab=days')
  await page.getByTestId('cd-day-card').first().click()
  const day = page.getByTestId('cd-day-entries')
  await expect(day.getByTestId('cd-entry-actions').first()).toBeVisible()
  await fits(page)
  await page.screenshot({ path: 'test-results/cash-crud-day.png', fullPage: true })
  await day.getByTestId('cd-entry').filter({ has: page.getByTestId('cd-entry-edit') }).filter({ hasText: 'MCB' }).first().getByTestId('row-delete').click()
  await page.getByLabel('Why?').fill('not moved at all')
  await page.getByRole('button', { name: 'Undo this move' }).click()
  await expect.poll(() => bal(mcb.id)).toBe(0)
  expect((await get('/reports/trial-balance')).balanced).toBe(true)
})
