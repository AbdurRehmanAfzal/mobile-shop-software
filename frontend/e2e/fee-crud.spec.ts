/** ADR-205: a customer on its own page with tabs; a payment recorded for a package and any number
 *  of months, corrected and undone with its reason; the shop picks "other months", changes its
 *  payment while it waits, and after the approval sees the thank-you with what it paid, what it
 *  saved and the days it covers. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test, type Page } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(240_000)

async function login(page: Page, ph: string, pw: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByTestId('home-overview').or(page.getByText('Super admin').first())).toBeVisible({ timeout: 30_000 })
}

test('fees: any months, correct, undo, change while waiting, the thank-you', async ({ page, request, browser }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const owner = phone()
  const shopName = `Fee Shop ${owner.slice(-4)}`
  expect((await request.post('/api/v1/auth/signup', { data: { shop_name: shopName, owner_name: 'Fee Owner', phone: owner, password: 'owner1234' } })).ok()).toBeTruthy()

  // the provider: the customer's own page, its tabs, the fees tab
  await page.setViewportSize({ width: 1366, height: 900 })
  await login(page, SUPER.phone, SUPER.password)
  await page.goto('/control')
  await page.getByPlaceholder('Search').fill(shopName)
  await page.getByRole('button', { name: new RegExp(shopName) }).first().click()
  await expect(page.getByTestId('shop-console')).toBeVisible()
  await expect(page).toHaveURL(/\/control\/shops\/[0-9a-f-]{36}/)
  await page.screenshot({ path: 'test-results/shop-console-summary.png' })
  await page.getByTestId('shopc-tab-fees').click()
  await expect(page).toHaveURL(/tab=fees/)

  // a payment for Pro and 5 months: the server's price fills the amount
  const rec = page.getByTestId('record-pay')
  await rec.getByTestId('fo-plan-pro').click()
  await rec.getByTestId('fo-months').fill('5')
  await expect(rec.getByTestId('fo-quote')).toContainText('5 months')
  await expect(rec.getByTestId('pay-amount')).toHaveValue('25000')
  await rec.getByTestId('record-payment').click()
  const hist = page.getByTestId('fee-history')
  await expect(hist.getByTestId('fee-history-row')).toHaveCount(1, { timeout: 20_000 })
  await expect(hist.getByTestId('fee-history-row').first()).toContainText('5 months')
  await page.screenshot({ path: 'test-results/shop-console-fees.png', fullPage: true })

  // entered wrong: it was 6 months — corrected, the old one kept as taken back
  await hist.getByTestId('fh-correct').first().click()
  const fix = page.getByTestId('fee-correct')
  await fix.getByTestId('fo-months-6').click()
  await fix.getByTestId('fc-reason').fill('he paid six months')
  await page.screenshot({ path: 'test-results/fee-correct.png' })
  await fix.getByTestId('fc-save').click()
  await expect(hist.getByTestId('fee-history-row')).toHaveCount(2, { timeout: 20_000 })
  await expect(hist.getByTestId('fee-history-row').first()).toContainText('6 months')
  await expect(hist.getByText('Taken back')).toBeVisible()
  await expect(hist.getByText(/^Corrects SUB-/)).toBeVisible()

  // the words of a payment: fixed in place
  await hist.getByTestId('fh-edit').first().click()
  await page.getByTestId('fe-reference').fill('TX-205')
  await page.getByTestId('fe-save').click()
  await expect(hist.getByTestId('fee-history-row').first()).toContainText('TX-205')

  // undone: the shop gets back what it had; the row stays
  await hist.getByTestId('fh-void').first().click()
  await page.getByTestId('fv-reason').fill('typed for the wrong shop')
  await page.getByTestId('fv-save').click()
  await expect(hist.getByText('Taken back')).toHaveCount(2, { timeout: 20_000 })

  // the shop: other months, changed while it waits
  const shop = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await shop.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await login(shop, owner, 'owner1234')
  await shop.goto('/more/fees')
  await shop.getByTestId('pick-pkg-pro').click()
  await shop.getByTestId('pick-term-other').click()
  await shop.getByTestId('pick-quick-3').click()
  await expect(shop.getByTestId('pick-total')).toContainText('15,000')
  await shop.getByTestId('pick-custom').screenshot({ path: 'test-results/fees-other-months.png' })
  await shop.getByRole('button', { name: 'Cash', exact: true }).click()
  await shop.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(shop.getByTestId('fee-change')).toBeVisible({ timeout: 20_000 })
  await shop.getByTestId('fee-change').click()
  const sheet = shop.getByTestId('fee-change-sheet')
  await sheet.getByTestId('pick-term-other').click()
  await sheet.getByTestId('pick-quick-4').click()
  await expect(sheet.getByTestId('fee-change-amount')).toHaveValue('20000')
  await sheet.getByTestId('fee-change-save').click()
  await expect(shop.getByText('4 months').first()).toBeVisible({ timeout: 20_000 })

  // the provider approves it; the shop's thank-you says it all
  await page.reload()
  const wait = page.getByTestId('fee-history-row').filter({ hasText: 'Being checked' })
  await expect(wait).toHaveCount(1, { timeout: 20_000 })
  await wait.getByTestId('fh-approve').click()
  await expect(page.getByTestId('fee-history-row').filter({ hasText: 'Being checked' })).toHaveCount(0, { timeout: 20_000 })

  await shop.goto('/')
  const thanks = shop.getByTestId('plan-thanks')
  await expect(thanks).toBeVisible({ timeout: 30_000 })
  await expect(thanks.getByTestId('thanks-paid')).toContainText('20,000')
  await expect(thanks.getByTestId('thanks-valid')).toBeVisible()
  await expect(thanks.getByTestId('thanks-next')).toBeVisible()
  await expect(thanks.getByTestId('thanks-upgrade')).toBeVisible()
  await shop.waitForTimeout(600)
  await shop.screenshot({ path: 'test-results/fee-thanks.png' })
  await thanks.getByTestId('plan-thanks-ok').click()
  await expect(thanks).toHaveCount(0)
  await shop.close()
})
