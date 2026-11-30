/** ADR-152 (shopkeepers 2026-11-30): a "please wait" screen while a PDF is made, and a short
 *  message when something is done. The message comes only after the server accepted the write; it
 *  never takes a tap from the page and adds no second piece of text to a screen. */

import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test.setTimeout(240_000)

test('a wait screen while the PDF is made; a message when a change is saved', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const sph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Wait Shop', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const cust = await post('/parties', { name: 'Usman Tariq', phone: '03215550812', kinds: ['customer'] })
  for (let i = 0; i < 12; i++) await post('/payments', { party_id: cust.id, direction: 'out', amount: 1000 + i, purpose: 'lending', allocations: [] })
  await post('/staff', { name: 'Counter Boy', phone: sph, password: 'e2e-secret-1', role: 'salesman' })

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  // reading and logging in say nothing
  await expect(page.getByTestId('toast')).toHaveCount(0)

  // ---- the wait screen: the khata statement as a PDF ----
  await page.goto(`/parties/${cust.id}`)
  await page.getByTestId('pkh-report-open').click()
  await expect(page.getByTestId('pkh-rep-frame')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('busy-overlay')).toHaveCount(0)
  const seen = page.getByTestId('busy-overlay').waitFor({ state: 'visible', timeout: 30_000 })
  const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.getByTestId('pkh-rep-pdf').click()])
  await seen // it was on the screen while the file was being made
  expect(readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe('%PDF-')
  await expect(page.getByTestId('busy-overlay')).toHaveCount(0) // and it is gone when the file is ready
  await page.getByTestId('pkh-rep-close').click()

  // ---- a message when a change is saved ----
  await page.goto('/more/staff')
  await page.getByText('Counter Boy').click()
  const sw = page.getByTestId('access-can_export_share')
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await sw.click()
  const toast = page.getByTestId('toast')
  await expect(toast).toHaveAttribute('data-key', 'toast.saved', { timeout: 20_000 })
  await expect(toast).toHaveAttribute('aria-label', 'Saved')
  await expect(sw).toHaveAttribute('aria-checked', 'false')
  await page.screenshot({ path: 'test-results/toast-saved.png' })
  // it takes no tap from the page, puts no second "Saved" text on it, and leaves by itself
  expect(await toast.evaluate((el) => getComputedStyle(el.parentElement!).pointerEvents)).toBe('none')
  expect(await page.getByText('Saved', { exact: true }).count()).toBe(0)
  await expect(toast).toHaveCount(0, { timeout: 10_000 })
})

test('the wait screen says which step is running', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/login')
  // the overlay is the app's own: drive its store the way the file makers do
  await page.evaluate(async () => {
    const m = await import('/src/lib/busy.ts')
    m.useBusy.setState({ n: 1, step: 'pages', page: 2, pages: 5 })
  })
  const box = page.getByTestId('busy-overlay')
  await expect(box).toContainText('Please wait')
  await expect(page.getByTestId('busy-step')).toHaveText('Making the PDF: page 2 of 5')
  await page.screenshot({ path: 'test-results/busy-overlay.png' })
  await page.evaluate(async () => { const m = await import('/src/lib/busy.ts'); m.useBusy.setState({ n: 0 }) })
  await expect(box).toHaveCount(0)
})
