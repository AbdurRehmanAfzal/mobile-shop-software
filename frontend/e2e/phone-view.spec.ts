/** The phone view (shopkeepers 2026-12-16, ADR-184): the menu on a phone holds every page of the
 *  laptop's side panel; the top bar is one even row; every row of pills is an even grid, 44 px high;
 *  and no screen slides sideways, down to a 320 px phone, in the three languages. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(600_000)
const ROUTES = ['/', '/more', '/stock/summary', '/stock', '/stock/ledger', '/khata', '/hisaab', '/invoices', '/sale-purchase', '/returns', '/returns/new', '/parties', '/expenses', '/repairs', '/loans', '/accessories', '/accounts', '/reports?tab=profit', '/audit', '/audit/sales', '/audit/products', '/sale/new']

function imei(base: string): string {
  const d = base.split('').map(Number)
  let sum = 0
  for (let i = 0; i < 14; i++) { let x = d[i]; if (i % 2 === 1) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return base + String((10 - (sum % 10)) % 10)
}

async function shop(page: Page, request: import('@playwright/test').APIRequestContext) {
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await (await request.post('/api/v1/auth/signup', { data: { shop_name: 'Al-Madina Mobile Zone & Repair Centre', owner_name: 'Imran Ali', phone: ph, password: 'e2e-secret-1' } })).json()
  const h = { Authorization: `Bearer ${s.tokens.access_token}` }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const b = (await get('/catalogue/brands')).find((x: { name: string }) => x.name === 'Samsung')
  const m = (await get(`/catalogue/models?brand_id=${b.id}`))[0]
  const dealer = await post('/parties', { name: 'Zahid Dealer', phone: '03217775171', kinds: ['supplier'] })
  const ahmed = await post('/parties', { name: 'Muhammad Ahmed Khan', phone: '03007775171', kinds: ['customer'] })
  const t = String(Date.now()).slice(-3)
  const dev = (n: number) => ({ device: { imei1: imei(`3569380361${n}${t}`), brand_id: b.id, model_id: m.id, condition: 'box_pack', pta_status: 'pta_approved', asking_price: 290000 }, cost: 250000 })
  const buy = await post('/purchases', { kind: 'supplier', party_id: dealer.id, devices: [dev(1), dev(2)], paid: 200000 })
  await post('/sales', { party_id: ahmed.id, devices: [{ device_id: buy.lines[0].device_id, price: 270000 }], paid: 30000 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByTestId('profile-button')).toBeVisible({ timeout: 60_000 })
}

test('the phone menu holds every page of the laptop side panel', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await shop(page, request)
  await expect(page.getByTestId('phone-menu-button')).toBeHidden()
  const hrefs = (p: Page, id: string) => p.getByTestId(id).getByRole('link').evaluateAll((a) => a.map((x) => x.getAttribute('href')!))
  const panel = await hrefs(page, 'side-panel')
  expect(panel.length).toBeGreaterThan(14)

  await page.setViewportSize({ width: 360, height: 740 })
  await expect(page.getByTestId('side-panel')).toBeHidden()
  await page.getByTestId('phone-menu-button').click()
  const menu = page.getByTestId('phone-menu')
  await expect(menu).toBeVisible()
  const phone = await hrefs(page, 'phone-menu')
  expect(panel.filter((x) => !phone.includes(x))).toEqual([])
  // every tile is the same width
  const w = await menu.getByRole('link').evaluateAll((a) => a.map((x) => Math.round(x.getBoundingClientRect().width)))
  expect(Math.max(...w) - Math.min(...w)).toBeLessThanOrEqual(1)
  // a tap opens the page and closes the menu
  await menu.getByRole('link', { name: 'Cash & bank' }).click()
  await expect(page).toHaveURL(/\/more\/cash$/)
  await expect(menu).toHaveCount(0)
  // the language is in the menu, and the menu closes outside it and with Esc
  await page.getByTestId('phone-menu-button').click()
  await menu.getByRole('button', { name: 'Roman Urdu' }).click()
  await expect(menu.getByText('Zubaan', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  // the home screen has the panel's work pages as tiles too
  await page.goto('/')
  await expect(page.getByTestId('fast-actions')).toBeVisible()
  const home = await hrefs(page, 'fast-actions')
  for (const to of ['/parties', '/sale-purchase', '/khata', '/stock/summary', '/returns/new', '/repairs', '/invoices', '/expenses', '/reports', '/more']) expect(home).toContain(to)
})

for (const [lang, width] of [['en', 360], ['ur', 390], ['roman', 320]] as const) {
  test(`every screen is even and fits: ${lang}, ${width} px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 740 })
    await shop(page, request)
    await page.evaluate((l) => localStorage.setItem('locale', l), lang)
    for (const r of ROUTES) {
      await page.goto(r)
      await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
      await expect(page.locator('header').first()).toBeVisible({ timeout: 30_000 })
      await expect(page.locator('main .animate-pulse')).toHaveCount(0)
      const m = await page.evaluate(() => {
        const bad: string[] = []
        for (const row of Array.from(document.querySelectorAll('main .pills'))) {
          const b = Array.from(row.children).filter((e) => e.matches('button,a') && !e.hasAttribute('data-help')).map((e) => e.getBoundingClientRect()).filter((x) => x.width > 0)
          if (b.some((x) => x.height < 43.5)) bad.push(`low: ${(row as HTMLElement).innerText.slice(0, 40)}`)
          if (b.length && Math.max(...b.map((x) => x.width)) - Math.min(...b.map((x) => x.width)) > 1) bad.push(`uneven: ${(row as HTMLElement).innerText.slice(0, 40)}`)
        }
        return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, head: Math.round(document.querySelector('header')!.getBoundingClientRect().height), bad }
      })
      expect(m.over, `${r} slides sideways`).toBeLessThanOrEqual(0)
      expect(m.head, `${r} top bar`).toBeLessThanOrEqual(100)
      expect(m.bad, r).toEqual([])
    }
  })
}

// ADR-206: a tablet or a narrow computer window (768–1023 px) uses the whole width — never the
// phone's 448 px column in the middle of a big screen; a computer from 1024 px has the side panel
test('a tablet and a narrow computer window use the whole width; a computer has the side panel', async ({ page, request }) => {
  await shop(page, request)
  for (const w of [820, 1000]) {
    await page.setViewportSize({ width: w, height: 900 })
    await page.goto('/')
    await expect(page.getByTestId('phone-menu-button')).toBeVisible()
    const main = await page.locator('main').first().boundingBox()
    expect(main!.width).toBeGreaterThan(w - 80)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w)
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await expect(page.getByTestId('phone-menu-button')).toBeHidden()
})
