/** ADR-169 (shopkeepers 2026-12-04): two partners run a shop — each expense is marked with the
 *  partner whose it is, and each partner has his figures and his ledger. */

import { expect, test, type Page } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
})

async function signup(page: Page) {
  await page.goto('/signup')
  await page.getByLabel('Shop name', { exact: true }).fill('Two Partners Shop')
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

async function spend(page: Page, category: string, amount: string, partner: string) {
  await page.getByRole('button', { name: 'New expense' }).click()
  await page.getByRole('button', { name: category, exact: true }).click()
  await page.getByTestId('exp-partner').getByRole('button', { name: partner, exact: true }).click()
  await page.getByLabel('Amount').fill(amount)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('exp-partner')).toHaveCount(0)
}

test('partners: who spent, who took, and a ledger for each', async ({ page }) => {
  await signup(page)
  // a shop without partners: the expense form asks nothing about partners
  await page.goto('/expenses')
  await page.getByRole('button', { name: 'New expense' }).click()
  await expect(page.getByLabel('Amount')).toBeVisible()
  await expect(page.getByTestId('exp-partner')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByTestId('exp-partners').click()
  await expect(page).toHaveURL(/\/partners$/)
  await addPartner(page, 'Ali', '60')
  await addPartner(page, 'Bilal', '40')

  await page.goto('/expenses')
  await spend(page, 'Tea & refreshments', '300', 'Ali')
  await spend(page, 'Owner drawing', '6000', 'Ali')
  await spend(page, 'Owner drawing', '1000', 'Bilal')
  // the list can be narrowed to one partner's expenses
  await page.getByTestId('exp-by-partner').getByRole('button', { name: 'Bilal', exact: true }).click()
  await expect(page.getByText('· Bilal')).toHaveCount(1)
  await expect(page.getByText('· Ali')).toHaveCount(0)

  await page.goto('/partners')
  const ali = page.getByTestId('ptn-card').filter({ hasText: 'Ali' })
  await expect(ali.getByTestId('ptn-spent')).toContainText('300')
  await expect(ali.getByTestId('ptn-took')).toContainText('6,000')
  // 7,000 taken in all: by 60 / 40 Ali's share is 4,200 — he took 1,800 more
  await expect(ali.getByTestId('ptn-fair')).toContainText('1,800')
  await expect(page.getByTestId('ptn-card').filter({ hasText: 'Bilal' }).getByTestId('ptn-fair')).toContainText('less')
  await page.screenshot({ path: 'test-results/partners.png', fullPage: true })

  await ali.getByTestId('ptn-ledger').click()
  await expect(page.getByTestId('pled-row')).toHaveCount(2)
  await expect(page.getByTestId('pled-took')).toContainText('6,000')
  await expect(page.getByTestId('pled-table')).toContainText('Tea & refreshments')
  await page.screenshot({ path: 'test-results/partner-ledger.png', fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // a partner with expenses is removed from the list to pick from, his ledger stays
  await page.goto('/partners')
  await page.getByTestId('ptn-card').filter({ hasText: 'Bilal' }).getByTestId('ptn-remove').click()
  await page.getByTestId('ptn-remove-yes').click()
  await expect(page.getByText('Earlier partners')).toBeVisible()
  await page.goto('/expenses')
  await page.getByRole('button', { name: 'New expense' }).click()
  await expect(page.getByTestId('exp-partner').getByRole('button', { name: 'Bilal', exact: true })).toHaveCount(0)
})
