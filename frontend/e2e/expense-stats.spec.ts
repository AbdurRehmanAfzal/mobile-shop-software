/** ADR-173 (shopkeepers 2026-12-09): a category of the shop's own, one expense divided between
 *  partners, a wrong entry corrected, the list filtered, and the figures page. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
test.setTimeout(180_000)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
})

async function signup(page: Page) {
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Figures Shop')
  await page.getByLabel('Your name').fill('Owner')
  await page.getByLabel('Mobile number').fill(phone())
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: /Create shop account/ }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()
}

async function addPartner(page: Page, name: string, share: string) {
  await page.getByTestId('ptn-add').click()
  await page.getByTestId('ptn-name').fill(name)
  await page.getByTestId('ptn-share').fill(share)
  await page.getByTestId('ptn-save').click()
  await expect(page.getByTestId('ptn-card').filter({ hasText: name })).toBeVisible()
}

test('own category, an expense divided between partners, filters and the figures', async ({ page }) => {
  await signup(page)
  await page.goto('/partners')
  await addPartner(page, 'Ali', '60')
  await addPartner(page, 'Bilal', '40')

  // a category of the shop's own, from the page itself
  await page.goto('/expenses')
  await page.getByTestId('exp-categories').click()
  await page.getByTestId('exp-cat-name').fill('Shop cleaning')
  await page.getByTestId('exp-cat-add').click()
  await expect(page.getByTestId('exp-cat-row').filter({ hasText: 'Shop cleaning' })).toBeVisible()
  await page.keyboard.press('Escape')

  // an expense in it
  await page.getByTestId('exp-new').click()
  await page.getByRole('button', { name: 'Shop cleaning', exact: true }).click()
  await page.getByTestId('exp-amount').fill('800')
  await page.getByTestId('exp-save').click()
  await expect(page.getByTestId('exp-row')).toHaveCount(1)

  // rent 50,000: 30,000 is Ali's, 20,000 is Bilal's
  await page.getByTestId('exp-new').click()
  await page.getByRole('button', { name: 'Shop rent', exact: true }).click()
  await page.getByTestId('exp-amount').fill('50000')
  await page.getByTestId('exp-split').click()
  await expect(page.getByTestId('exp-part-Ali')).toHaveValue('25000') // equal parts to start with
  await page.getByTestId('exp-split-share').click()
  await expect(page.getByTestId('exp-part-Ali')).toHaveValue('30000') // 60 / 40
  await expect(page.getByTestId('exp-part-Bilal')).toHaveValue('20000')
  await page.getByTestId('exp-part-Bilal').fill('15000')
  await expect(page.getByTestId('exp-split-left')).toContainText('5,000')
  await expect(page.getByTestId('exp-save')).toBeDisabled() // the parts must add up
  await page.getByTestId('exp-part-Bilal').fill('20000')
  await expect(page.getByTestId('exp-split-left')).toContainText('The parts add up')
  await page.screenshot({ path: 'test-results/expense-split.png', fullPage: true })
  await page.getByTestId('exp-save').click()
  await expect(page.getByTestId('exp-row').filter({ hasText: 'Ali 30,000 + Bilal 20,000' })).toBeVisible()

  // entered by mistake: the amount is corrected from the row (the old entry stays, struck out)
  await page.getByTestId('exp-row').filter({ hasText: 'Shop cleaning' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).last().click()
  await page.getByTestId('exp-amount').fill('900')
  await page.getByTestId('exp-save').click()
  await expect(page.getByTestId('exp-row').filter({ hasText: 'Shop cleaning' })).toHaveCount(2)

  // the list by category and by period
  await page.getByTestId('exp-cat-filter').selectOption({ label: 'Shop rent' })
  await expect(page.getByTestId('exp-row')).toHaveCount(1)
  await page.getByTestId('exp-cat-filter').selectOption({ label: 'All categories' })
  await page.getByTestId('exp-period-yesterday').click()
  await expect(page.getByText('No expense in this period')).toBeVisible()
  await page.getByTestId('exp-period-today').click()
  await expect(page.getByTestId('exp-row')).toHaveCount(3)

  // the figures
  await page.getByTestId('exp-stats').click()
  await expect(page).toHaveURL(/\/expenses\/stats/)
  await expect(page.getByTestId('exst-spent')).toContainText('50,900')
  await expect(page.getByTestId('exst-count')).toHaveText('2') // the cancelled one is not counted
  await expect(page.getByTestId('exst-top-cat')).toContainText('Shop rent')
  await expect(page.getByTestId('exst-top-partner')).toContainText('Ali')
  const cats = page.getByTestId('exst-cat-row')
  await expect(cats).toHaveCount(2)
  await expect(cats.first()).toContainText('Shop rent')
  await expect(cats.first()).toContainText('98.2%')
  const who = page.getByTestId('exst-partner-row')
  await expect(who.nth(0)).toContainText('Ali')
  await expect(who.nth(0)).toContainText('30,000')
  await expect(who.nth(1)).toContainText('Bilal')
  await expect(who.nth(2)).toContainText('No partner marked')
  await expect(page.getByTestId('exst-quick-today')).toContainText('50,900')
  await page.screenshot({ path: 'test-results/expense-stats.png', fullPage: true })

  // one partner only: his parts
  await page.getByTestId('exst-partner').getByRole('button', { name: 'Bilal', exact: true }).click()
  await expect(page.getByTestId('exst-spent')).toContainText('20,000')
  // and back to exactly those entries
  await page.getByTestId('exst-see-entries').click()
  await expect(page).toHaveURL(/\/expenses\?/)
  await expect(page.getByTestId('exp-row')).toHaveCount(1)

  // Bilal's ledger shows his part of the divided rent
  await page.goto('/partners')
  await page.getByTestId('ptn-card').filter({ hasText: 'Bilal' }).getByRole('link').first().click()
  await expect(page.getByText('his part of 50,000')).toBeVisible()
})
