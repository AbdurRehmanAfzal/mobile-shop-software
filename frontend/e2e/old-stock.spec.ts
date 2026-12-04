/** ADR-168 (shopkeepers 2026-12-04): a unit entered as old stock with a wrong cost is corrected,
 *  and what was entered as old stock has a screen of its own — reached from the stock tabs and
 *  from the invoices page, where a shopkeeper looked for it. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const IMEI = '490154203237518'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
})

async function signup(page: Page) {
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Old Stock Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()
}

test('old stock: the list, a corrected cost, the way in from the invoices, and the delete', async ({ page }) => {
  await signup(page)
  // entered with one zero too many
  await page.goto('/stock/opening')
  await page.getByRole('button', { name: 'Add device' }).click()
  await page.getByLabel('IMEI', { exact: true }).fill(IMEI)
  await page.getByRole('button', { name: 'Nokia', exact: true }).click()
  await page.getByRole('button', { name: /^105/ }).first().click()
  await page.getByLabel('Cost price').fill('8000')
  await page.getByLabel('Asking price').fill('9000')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Purchase saved')).toBeVisible()

  // no bill for it: the invoices page says where it is
  await page.goto('/invoices')
  await page.getByTestId('inv-old-stock').click()
  await expect(page).toHaveURL(/\/stock\/old$/)

  // the list: one entry, in the shop, at the cost typed
  await expect(page.getByTestId('stock-tabs').getByRole('link', { name: 'Old stock' })).toBeVisible()
  await expect(page.getByTestId('ostk-entries')).toContainText('1')
  await expect(page.getByTestId('ostk-cost')).toContainText('8,000')
  const row = page.getByTestId('ostk-row')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText(IMEI)
  await expect(row).toContainText('In the shop')

  // correct the cost: stock against capital, no seller and no cash asked
  await row.getByTestId('ostk-cost-fix').click()
  const sheet = page.getByTestId('cost-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.getByTestId('cost-mode')).toHaveCount(0)
  await page.getByTestId('cost-new').fill('800')
  await expect(page.getByTestId('cost-effect')).toContainText('7,200')
  await sheet.getByLabel('Reason').fill('one zero too many')
  await page.getByTestId('cost-save').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('dline-cost')).toContainText('800')

  await page.goto('/stock/old')
  await expect(page.getByTestId('ostk-cost')).toContainText('800')
  await expect(page.getByTestId('ostk-corrected')).toContainText('8,000')
  await page.screenshot({ path: 'test-results/old-stock.png', fullPage: true })

  // the filters ask the server
  await page.getByTestId('ostk-state-sold').click()
  await expect(page.getByTestId('ostk-row')).toHaveCount(0)
  await page.getByTestId('ostk-state-all').click()
  await expect(page.getByTestId('ostk-row')).toHaveCount(1)

  // edit details and delete hand over to the unit's own page
  await page.getByTestId('ostk-edit').click()
  await expect(page).toHaveURL(/\/stock\/[0-9a-f-]{36}\?edit=1$/)
  await page.goto('/stock/old')
  await page.getByTestId('ostk-delete').click()
  await expect(page).toHaveURL(/\/stock\/[0-9a-f-]{36}/)
  await page.getByLabel('Why?').fill('typed by mistake')
  await page.getByRole('button', { name: 'Remove old-stock entry' }).click()
  await expect(page.getByRole('button', { name: 'Remove old-stock entry' })).toHaveCount(0)
  await page.goto('/stock/old')
  await expect(page.getByTestId('ostk-entries')).toContainText('0')
  await page.getByTestId('ostk-state-removed').click()
  await expect(page.getByTestId('ostk-row')).toContainText('Deleted')
})
