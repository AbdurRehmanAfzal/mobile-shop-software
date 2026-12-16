/** Repairs in one place (shopkeepers 2026-12-16, ADR-181): a customer's laptop and the shop's own phone
 *  start from two buttons; the tiles say where each unit is; customers, labs and the shop's people,
 *  len-den with the way it was paid, and the statistics are tabs of the same screen. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(400_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

function imei(base: string): string {
  const d = base.split('').map(Number)
  let sum = 0
  for (let i = 0; i < 14; i++) { let x = d[i]; if (i % 2 === 1) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return base + String((10 - (sum % 10)) % 10)
}

/** nothing may push the page sideways on a narrow phone */
async function fits(page: Page, name: string) {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.waitForTimeout(300)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(over, name).toBeLessThanOrEqual(1)
  await page.screenshot({ path: `test-results/hub-${name}-360.png`, fullPage: true })
  await page.setViewportSize({ width: 1280, height: 800 })
}

test('repairs: two ways to start, where each unit is, who repairs, len-den and statistics', async ({ page, request }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
    window.open = () => null
  })
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Hub Mobiles', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const brands = await (await request.get('/api/v1/catalogue/brands', { headers: h })).json()
  const b = brands.find((x: { name: string }) => x.name === 'Nokia')
  const ms = await (await request.get(`/api/v1/catalogue/models?brand_id=${b.id}`, { headers: h })).json()
  const dealer = await post('/parties', { name: 'Hub Dealer', phone: '03217775161', kinds: ['supplier'] })
  const lab = await post('/parties', { name: 'Zain Lab', phone: '03004445161', kinds: ['technician'] })
  await post('/parties', { name: 'Ahmed Hub', phone: '03007775161', kinds: ['customer'] })
  const im = imei(`35693803611${String(Date.now()).slice(-3)}`)
  await post('/purchases', { kind: 'supplier', party_id: dealer.id, devices: [{ device: { imei1: im, brand_id: b.id, model_id: ms[0].id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 10000 }] })

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })

  // 1. a customer's laptop, the advance paid online
  await page.goto('/repairs')
  await expect(page.getByTestId('repair-view-open')).toContainText('0')
  await page.getByTestId('repair-start-customer').click()
  await page.getByPlaceholder('Name, phone or CNIC').fill('Ahmed')
  await page.getByRole('button', { name: /Ahmed Hub/ }).first().click()
  await page.getByTestId('repair-kind').getByRole('button', { name: 'Laptop' }).click()
  await page.getByLabel('Laptop name (e.g. Dell Latitude 5490)').fill('Dell Latitude 5490')
  await page.getByRole('button', { name: 'Battery', exact: true }).first().click()
  await page.getByTestId('repair-who-shop').click()
  await page.getByLabel('Likely cost').fill('5000')
  await page.getByLabel('Advance taken').fill('1000')
  await page.getByTestId('part-pay').getByRole('button', { name: /Online/ }).click()
  await page.getByTestId('part-pay').getByRole('button', { name: 'Easypaisa', exact: true }).click()
  await fits(page, 'new-customer')
  await page.getByTestId('repair-save').click()
  await expect(page).toHaveURL(/\/repairs\/[0-9a-f-]{36}$/)
  const job = page.url().split('/').pop()!
  const overlay = page.getByTestId('print-overlay')
  await overlay.waitFor({ timeout: 4000 }).catch(() => undefined)
  if (await overlay.count()) await overlay.getByRole('button', { name: 'Close' }).click()

  // what was written is corrected
  await page.getByTestId('repair-edit-open').click()
  await page.getByTestId('repair-edit').getByLabel('Laptop name').or(page.getByTestId('repair-edit').getByLabel('Name and model')).fill('Dell Latitude 5500')
  await page.getByTestId('repair-edit').getByLabel('Likely cost').fill('6000')
  await page.getByTestId('repair-edit').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Dell Latitude 5500').first()).toBeVisible()
  await expect(page.getByTestId('repair-person-money')).toBeVisible()

  // 2. the shop's own phone, to a lab
  await page.goto('/repairs')
  await page.getByTestId('repair-start-own').click()
  await page.getByTestId('repair-own-picker').getByRole('textbox').fill(im)
  await page.getByTestId('repair-own-picker').getByRole('button', { name: /Nokia/ }).first().click()
  await expect(page.getByTestId('repair-own-phone')).toContainText('Nokia')
  await page.getByRole('button', { name: 'Screen / display', exact: true }).first().click()
  await page.getByTestId('repair-who-lab').click()
  await page.getByTestId('repair-lab-box').getByPlaceholder('Name, phone or CNIC').fill('Zain')
  await page.getByRole('button', { name: /Zain Lab/ }).first().click()
  await fits(page, 'new-own')
  await page.getByTestId('repair-save').click()
  await expect(page.getByTestId('at-lab')).toContainText('Zain Lab')

  // the board: where each one is
  await page.goto('/repairs')
  await expect(page.getByTestId('repair-view-open')).toContainText('2')
  await expect(page.getByTestId('repair-view-lab')).toContainText('1')
  await fits(page, 'jobs')
  await page.screenshot({ path: 'test-results/hub-jobs.png', fullPage: true })
  await page.getByTestId('repair-view-lab').click()
  await expect(page.getByTestId('repair-list')).toContainText('Nokia')
  await expect(page.getByTestId('repair-list')).not.toContainText('Dell')

  // back from the lab: 3,000, 1,000 of it paid online
  await page.getByTestId('repair-list').getByText(/Nokia/).first().click()
  await page.getByTestId('at-lab').getByRole('button', { name: 'Back from lab' }).click()
  await page.getByLabel("Lab's charge").fill('3000')
  await page.getByLabel('Paid to the lab now').fill('1000')
  await page.getByTestId('part-pay').getByRole('button', { name: /Online/ }).click()
  await page.getByTestId('part-pay').getByRole('button', { name: 'JazzCash', exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('lab-trips')).toContainText('Zain Lab')

  // the laptop is given back with 2,000 left on udhaar
  await request.patch(`/api/v1/repairs/${job}`, { headers: h, data: { labour: 6000 } })
  await post(`/repairs/${job}/status`, { status: 'repaired' })
  await page.goto(`/repairs/${job}`)
  await page.getByRole('button', { name: 'Give back to customer' }).click()
  await page.getByLabel('Taken now').fill('3000')
  await page.getByRole('button', { name: 'Give back to customer' }).last().click()
  await expect(page.getByTestId('repair-take')).toBeVisible()
  await expect(page.getByTestId('repair-person-money')).toContainText('2,000')
  await fits(page, 'job')

  // customers
  await page.goto('/repairs?tab=customers')
  await expect(page.getByTestId('repair-customers')).toContainText('Ahmed Hub')
  await expect(page.getByTestId('repair-customers')).toContainText('2,000')
  await fits(page, 'customers')
  await page.getByTestId('repair-customers').getByText('Ahmed Hub').click()
  await expect(page.getByTestId('repair-customer')).toContainText('Dell Latitude 5500')
  await fits(page, 'customer-sheet')

  // labs and people (the old address opens the same tab)
  await page.goto('/repairs/labs')
  await expect(page).toHaveURL(/tab=labs/)
  await expect(page.getByTestId('labs')).toContainText('2,000')
  await expect(page.getByTestId('repair-staff')).toContainText('Owner')
  await fits(page, 'labs')

  // len-den: take from the customer, pay the lab, both from their rows
  await page.getByTestId('repair-tab-money').click()
  await expect(page.getByTestId('repair-owed-customer')).toContainText('2,000')
  await expect(page.getByTestId('repair-owed-lab')).toContainText('2,000')
  await expect(page.getByTestId('repair-entries')).toContainText('JazzCash')
  await fits(page, 'money')
  await page.getByTestId('repair-take').click()
  await page.getByTestId('sheet-panel').locator('button[type=submit]').click()
  await page.getByTestId('sheet-panel').getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('repair-owed-customer')).toContainText('0')
  await page.getByTestId('repair-owed-lab').click()
  await page.getByTestId('repair-pay').click()
  await page.getByTestId('sheet-panel').locator('button[type=submit]').click()
  await page.getByTestId('sheet-panel').getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('repair-owed-list')).toHaveCount(0)
  const labNow = await (await request.get(`/api/v1/parties/${lab.id}`, { headers: h })).json()
  expect(Number(labNow.balance)).toBe(0)

  // statistics on the screen, the sheets below them
  await page.getByTestId('repair-tab-stats').click()
  await expect(page.getByTestId('repair-stats')).toContainText('6,000')
  await expect(page.getByTestId('repair-kinds')).toBeVisible()
  await expect(page.getByTestId('repair-reports')).toBeVisible()
  await fits(page, 'stats')
  await page.screenshot({ path: 'test-results/hub-stats.png', fullPage: true })

  // Urdu and Roman Urdu: every tab fits, and no text key shows through
  for (const lang of ['ur', 'roman']) {
    await page.evaluate((l) => localStorage.setItem('locale', l), lang)
    await page.addInitScript((l) => localStorage.setItem('locale', l), lang)
    for (const tab of ['jobs', 'customers', 'labs', 'money', 'stats']) {
      await page.goto(`/repairs?tab=${tab}`)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('main')).not.toContainText(/rhub\.|repair\.[a-z]/)
      await fits(page, `${tab}-${lang}`)
    }
  }
})
