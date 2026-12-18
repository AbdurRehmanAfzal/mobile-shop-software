/** Shopkeepers 2026-12-18 (ADR-190): the receipt of a payment or a len-den entry can be printed
 *  at any time — from the person's khata — on the 80 mm slip or an A4 page, and it follows the
 *  design the shop chose for its bills. */

import { expect, test } from '@playwright/test'

test.setTimeout(150_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

test('a len-den entry has its receipt later, on both papers, in the shop\'s design', async ({ page, request }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Receipt Shop', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const ali = (await (await request.post('/api/v1/parties', { headers: h, data: { name: 'Ali Raza', phone: '03211112222', kinds: ['customer'] } })).json()).id
  const lent = await request.post('/api/v1/payments', { headers: h, data: { party_id: ali, direction: 'out', amount: 12500, purpose: 'lending', notes: 'till Friday' } })
  expect(lent.ok(), await lent.text()).toBeTruthy()
  const pid = (await lent.json()).id
  const pref = await request.patch('/api/v1/shops/current', { headers: h, data: { print_prefs: { design_a4: 'navy', design_80: 'sharp' } } })
  expect(pref.ok(), await pref.text()).toBeTruthy()

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 20_000 })

  // the entry of some days ago: its receipt is one tap away, and asks which paper
  await page.goto(`/parties/${ali}?tab=lenden`)
  await page.getByTestId('lending-entries').getByTestId('pay-receipt-open').first().click()
  await expect(page.getByTestId('pay-receipt-80')).toBeVisible()
  await expect(page.getByTestId('pay-receipt-a4')).toBeVisible()
  await page.screenshot({ path: 'test-results/pay-receipt-sheet.png' })

  // both pages are the server's, in the chosen design
  for (const [format, mark, w] of [['a4', 'class="band', 820], ['thermal', 'class="meta"', 330]] as const) {
    for (const lang of ['en', 'ur']) {
      const html = await (await request.get(`/api/v1/payments/${pid}/receipt?format=${format}&lang=${lang}`, { headers: h })).text()
      expect(html).toContain(mark)
      expect(html).toContain('12,500')
      expect(html).toContain('Ali Raza')
      const p2 = await page.context().newPage()
      await p2.setViewportSize({ width: w, height: 900 })
      await p2.setContent(html)
      await p2.waitForTimeout(lang === 'ur' ? 1500 : 200)
      await p2.screenshot({ path: `test-results/pay-receipt-${format}-${lang}.png`, fullPage: true })
      await p2.close()
    }
  }
})
