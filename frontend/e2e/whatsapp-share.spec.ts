/** ADR-180 (shopkeepers 2026-12-15): a WhatsApp button wherever something is shared — a bill, a
 *  payment, a khata, a return, a phone on amanat, a repair, an item and every report — with its own
 *  ready message, in the reader's language, to the person or to a chat picked in WhatsApp. */

import { expect, test, type Page } from '@playwright/test'

test.setTimeout(240_000)
const phone = () => `038${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

async function login(page: Page, ph: string, pw: string) {
  await page.addInitScript(() => {
    localStorage.setItem('locale', 'en')
    // what would be opened outside the app is kept, not opened
    const w = window as unknown as { opened: string[]; open: unknown }
    w.opened = []
    w.open = (u: string) => { w.opened.push(u); return null }
  })
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill(pw)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
}
const opened = async (page: Page) => decodeURIComponent((await page.evaluate(() => (window as unknown as { opened: string[] }).opened.slice(-1)[0] ?? '')).replace(/\+/g, ' '))

test('the ready message of a bill, a khata, a payment and a report', async ({ page, request }) => {
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Share Shop', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const post = async (url: string, data: unknown) => {
    const r = await request.post(url, { headers: h, data })
    expect(r.ok(), await r.text()).toBeTruthy()
    return r.json()
  }
  const ahmed = await post('/api/v1/parties', { kinds: ['customer'], name: 'Ahmed Raza', phone: '03001239999' })
  const item = await post('/api/v1/accessories', { name: 'Fast charger', price: 1500 })
  await post(`/api/v1/accessories/${item.id}/adjust`, { qty_delta: 10, unit_cost: 900, note: 'opening' })
  const bill = await post('/api/v1/sales', { party_id: ahmed.id, misc: [{ accessory_id: item.id, description: 'Fast charger', qty: 2, unit_price: 1500 }], paid: 1000 })
  const pay = await post('/api/v1/payments', { party_id: ahmed.id, direction: 'in', amount: 500 })

  await login(page, ph, 'e2e-secret-1')
  const text = page.getByTestId('wa-text')

  // a bill: what was bought, paid and left — never the cost
  await page.goto(`/sales/${bill.id}`)
  await page.getByTestId('wa-open').first().click()
  await expect(text).toHaveValue(/Fast charger × 2 — Rs\. 3,000/)
  await expect(text).toHaveValue(/Ahmed Raza/)
  await expect(text).not.toHaveValue(/900|profit/i)
  await page.screenshot({ path: 'test-results/wa-bill.png' })
  // another language, a word of one's own, and the person's own chat
  await page.getByTestId('wa-lang-roman').click()
  await expect(text).toHaveValue(/Aap ka bill/)
  await text.fill(`${await text.inputValue()}\nKal tak`)
  await page.getByTestId('wa-send').click()
  let url = await opened(page)
  expect(url).toContain('https://wa.me/923001239999?text=*Share Shop*')
  expect(url).toContain('Kal tak')
  await expect(page.getByTestId('wa-sheet')).toHaveCount(0)

  // the khata list: one tap on a person, or another chat
  await page.goto('/khata')
  await expect(page.getByText('Ahmed Raza')).toBeVisible()
  await page.getByTestId('wa-open').last().click()
  await expect(text).toHaveValue(/Your balance with us is \*Rs\. 1,500\*/)
  await page.getByTestId('wa-to-choose').click()
  await page.getByTestId('wa-send').click()
  url = await opened(page)
  expect(url).toContain('https://wa.me/?text=')

  // the lists: payments and the bills centre
  await page.goto('/payments')
  await page.getByTestId('wa-open').first().click()
  await expect(text).toHaveValue(new RegExp(`We received \\*Rs\\. 500\\* from you[\\s\\S]*${pay.no}`))
  await page.keyboard.press('Escape')
  await page.goto(`/accessories/${item.id}`)
  await page.getByTestId('wa-open').first().click()
  await expect(text).toHaveValue(/Fast charger[\s\S]*Price: Rs\. 1,500/)
  await expect(page.getByTestId('wa-to-person')).toHaveCount(0)
  await page.keyboard.press('Escape')

  // a report: its own figures (the pieces added by an adjustment count as income); cost and profit only when ticked; the other ways are still there
  await page.goto('/hisaab')
  await page.getByTestId('wa-open').first().click()
  await expect(text).toHaveValue(/Hisaab[\s\S]*Total sold: Rs\. 3,000/)
  await expect(text).not.toHaveValue(/Profit/)
  await page.getByTestId('wa-cost').check()
  await expect(text).toHaveValue(/Profit: Rs\. 10,200/)
  await page.screenshot({ path: 'test-results/wa-report.png' })
  await page.getByTestId('wa-other').click()
  await expect(page.getByText('Share this report')).toBeVisible()
  await page.keyboard.press('Escape')

  // the PDF goes with it (a computer cannot share files: it is downloaded and said so)
  await page.goto(`/sales/${bill.id}`)
  await page.getByTestId('wa-open').first().click()
  await expect(text).toHaveValue(/Fast charger/)
  const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByTestId('wa-pdf').click()])
  expect(pdf.suggestedFilename()).toMatch(/^sale-.*\.pdf$/)
  await expect(page.getByText('This device cannot share files, so it was downloaded instead.')).toBeVisible()
})

test('the buttons fit a small phone', async ({ page, request }) => {
  const ph = phone()
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'Small Shop', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  await page.setViewportSize({ width: 360, height: 740 })
  await login(page, ph, 'e2e-secret-1')
  for (const [k, path] of Object.entries({ khata: '/khata', reports: '/reports', sales: '/sales', expenses: '/expenses', day: '/hisaab' })) {
    await page.goto(path)
    await expect(page.getByTestId('wa-open').first(), path).toBeVisible({ timeout: 20_000 })
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(over, path).toBeLessThanOrEqual(1)
    await page.screenshot({ path: `test-results/wa-360-${k}.png` })
  }
})
