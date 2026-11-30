/** ADR-157: a shopkeeper opens his own shop from the site and gets the free trial.
 *  Runs only against a server started with SELF_SIGNUP=true (the usual dev server has it off,
 *  so the other specs keep making shops without a trial). */

import { expect, test } from '@playwright/test'

test.setTimeout(120_000)

test('landing → open my shop → a trial shop', async ({ page, request }) => {
  const info = await (await request.get('/api/v1/public/info')).json()
  test.skip(!info.self_signup, 'the server runs without SELF_SIGNUP')
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const src = `e2e${Math.floor(Math.random() * 1e6)}`
  await page.goto(`/welcome?utm_source=${src}`)
  const card = page.getByTestId('self-signup')
  await expect(card).toContainText(`${info.trial_days} days free`)
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/self-signup-landing.png' })
  await page.goto('/login')
  await expect(page.getByTestId('login-signup')).toBeVisible()
  await page.getByTestId('login-signup').click()
  await expect(page).toHaveURL(/\/signup$/)
  await expect(page.getByText(`${info.trial_days} days free. Nothing to pay now.`, { exact: false })).toBeVisible()
  const phone = `0313${Math.floor(1_000_000 + Math.random() * 8_999_999)}`
  await page.getByLabel('Shop name').fill(`Trial Shop ${src}`)
  await page.getByLabel(/Owner|Your name/).first().fill('Trial Owner')
  await page.getByLabel('Mobile number').fill(phone.slice(1))
  await page.getByLabel('Password').fill('secret123')
  await page.screenshot({ path: 'test-results/self-signup-form.png', fullPage: true })
  const sent = page.waitForRequest((r) => r.url().endsWith('/api/v1/auth/signup'))
  await page.getByRole('button', { name: 'Create shop account' }).click()
  expect((await sent).postDataJSON()).toMatchObject({ source: src })
  // inside the new shop: the trial's bar
  await expect(page.getByPlaceholder(/IMEI, phone or person/)).toBeVisible({ timeout: 30_000 })
  // the bar speaks from 7 days before the end: with a trial of 7 days or less, from the first minute
  if (info.trial_days <= 7) {
    const bar = page.getByTestId('plan-bar')
    await expect(bar).toBeVisible({ timeout: 30_000 })
    await expect(bar).toContainText(`Free trial: ${info.trial_days} days left`)
  }
  await page.screenshot({ path: 'test-results/self-signup-in.png' })
})
