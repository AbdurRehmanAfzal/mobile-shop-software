/** ADR-156: a visit to a public page is counted under the link's source, a request carries it,
 *  and the provider sees both in the control room. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
test.setTimeout(120_000)

test('a visit from a link is counted by its source; the request says where it came from', async ({ page, request }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const src = `e2e${Math.floor(Math.random() * 1e6)}`
  const counted = page.waitForRequest((r) => r.url().endsWith('/api/v1/public/visit') && r.method() === 'POST')
  await page.goto(`/used-mobile-shop-software?utm_source=${src}`)
  expect((await counted).postDataJSON()).toEqual({ path: '/used-mobile-shop-software', source: src })

  // moving on to the main page keeps the source; a reload does not count the page twice
  const again = page.waitForRequest((r) => r.url().endsWith('/api/v1/public/visit'))
  await page.goto('/welcome')
  expect((await again).postDataJSON()).toEqual({ path: '/welcome', source: src })
  let twice = 0
  page.on('request', (r) => { if (r.url().endsWith('/api/v1/public/visit')) twice += 1 })
  await page.reload()
  await expect(page.locator('#start')).toBeVisible()
  expect(twice).toBe(0)

  // the request form sends the source and the page
  const phone = `0312${Math.floor(1_000_000 + Math.random() * 8_999_999)}`
  const form = page.locator('#start form')
  await form.getByLabel('Your name').fill('Visit Test')
  await form.getByLabel('Shop name').fill(`Visit Shop ${src}`)
  await form.getByLabel('Mobile number').fill(phone.slice(1))
  const sent = page.waitForRequest((r) => r.url().endsWith('/api/v1/public/shop-requests'))
  await form.getByRole('button', { name: /Send/ }).click()
  expect((await sent).postDataJSON()).toMatchObject({ source: src, landing: '/welcome' })

  // the provider's control room
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(SUPER.phone)
  await page.getByLabel('Password').fill(SUPER.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 })
  await page.goto('/control/business')
  const row = page.getByTestId(`visit-src-${src}`)
  await expect(row).toBeVisible({ timeout: 30_000 })
  await expect(row).toContainText('2')
  await expect(row).toContainText('1')
  await page.getByTestId('prov-visits').scrollIntoViewIfNeeded()
  await page.getByTestId('prov-visits').screenshot({ path: 'test-results/prov-visits.png' })
  await page.goto('/control')
  await expect(page.getByTestId('req-source').filter({ hasText: src }).first()).toBeVisible({ timeout: 30_000 })
  // leave no open request behind for the other specs
  const mine = page.locator('div').filter({ has: page.getByTestId('req-source').filter({ hasText: src }) }).last()
  await mine.getByRole('button', { name: 'Done', exact: true }).click()
  await page.reload()
  await expect(page.getByTestId('links-card')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('req-source').filter({ hasText: src })).toHaveCount(0)
})
