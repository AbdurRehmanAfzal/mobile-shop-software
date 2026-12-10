/** ADR-174 (shopkeepers 2026-12-10): a phone entered as old stock is found wherever a search is
 *  — also among the bills, where it has none — and its cost is corrected from "Edit all details",
 *  where a shopkeeper looks for it. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
const IMEI = '490154203237518'
test.setTimeout(180_000)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
})

async function signup(page: Page) {
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Old Stock Search')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()
}

test('an old-stock phone is found in every search, and its cost is corrected from the edit form', async ({ page }) => {
  await signup(page)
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

  // the home search, by the whole IMEI and by its last digits
  for (const words of [IMEI, '7518']) {
    await page.goto('/')
    await page.getByPlaceholder("IMEI, phone or person's name").fill(words)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/stock\?q=/)
    await expect(page.getByText(IMEI).first()).toBeVisible()
  }

  // the sale's own search
  await page.goto('/sale/new')
  await page.getByPlaceholder('IMEI, model, brand, name or phone').first().fill(IMEI)
  await expect(page.getByText(IMEI).first()).toBeVisible()

  // among the bills it has none — it is shown apart, and opens its own page
  await page.goto('/invoices')
  await page.getByPlaceholder('Bill no, name, phone or IMEI').fill(IMEI)
  const hits = page.getByTestId('old-stock-hits')
  await expect(hits).toContainText('Old stock (no bill)')
  await expect(hits.getByTestId('old-stock-hit')).toHaveCount(1)
  await expect(hits).toContainText(IMEI)
  await expect(hits).toContainText('In the shop')
  await page.screenshot({ path: 'test-results/old-stock-in-invoices.png', fullPage: true })
  // other words: nothing of old stock is shown
  await page.getByPlaceholder('Bill no, name, phone or IMEI').fill('999999999')
  await expect(page.getByTestId('old-stock-hits')).toHaveCount(0)

  // purchases by brand and model: old stock is not a purchase, but the search says where it is
  await page.goto('/audit/sales?view=models')
  await page.getByTestId('trade-units-q').fill(IMEI)
  await expect(page.getByTestId('old-stock-hits')).toContainText(IMEI)

  // "Edit all details" says the cost and corrects it
  await page.goto('/invoices')
  await page.getByPlaceholder('Bill no, name, phone or IMEI').fill(IMEI)
  await page.getByTestId('old-stock-hit').click()
  await expect(page).toHaveURL(/\/stock\/[0-9a-f-]{36}/)
  await page.getByRole('button', { name: 'Edit all details' }).click()
  const editCost = page.getByTestId('edit-cost')
  await expect(editCost).toContainText('8,000')
  await page.screenshot({ path: 'test-results/old-stock-edit-cost.png' })
  await editCost.click()
  const sheet = page.getByTestId('cost-sheet')
  await expect(sheet).toBeVisible()
  await page.getByTestId('cost-new').fill('800')
  await sheet.getByLabel('Reason').fill('one zero too many')
  await page.getByTestId('cost-save').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('dline-cost')).toContainText('800')
})
