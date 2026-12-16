/** ADR-172 (owner 2026-12-06): the control room shows the backup of the whole software, takes one
 *  now and downloads it. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
test.setTimeout(300_000)

test('back up the whole software now and download it', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(SUPER.phone)
  await page.getByLabel('Password').fill(SUPER.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByTestId('home-overview').or(page.getByText('Super admin').first())).toBeVisible({ timeout: 20_000 })
  await page.goto('/admin')

  const card = page.getByTestId('backups-card')
  await expect(card).toBeVisible({ timeout: 30_000 })
  await expect(card).toContainText('Backup of the whole software')
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 240_000 }), page.getByTestId('backup-now').click()])
  expect(dl.suggestedFilename()).toMatch(/^db-\d{8}-\d{6}-now\.(db|dump)$/)
  await expect(card.getByTestId('backup-saved')).toBeVisible()
  await expect(card.getByTestId('backups-last')).toContainText('hours ago')
  await expect(card.getByTestId('backups-stale')).toHaveCount(0)
  await expect(card.getByTestId('backup-row').first()).toContainText('Database (all shops) · taken here')
  // ADR-182: only the newest files stand open; older ones wait behind one button
  expect(await card.getByTestId('backup-row').count()).toBeLessThanOrEqual(2)
  const older = card.getByTestId('backups-older')
  if (await older.count()) {
    await expect(card.getByTestId('backup-night')).toHaveCount(0)
    await older.click()
    await expect(card.getByTestId('backup-night').first()).toBeVisible()
  }
  await card.scrollIntoViewIfNeeded()
  await card.screenshot({ path: 'test-results/admin-backups.png' })
})
