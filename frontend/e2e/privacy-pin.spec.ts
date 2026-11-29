/** ADR-147 (owner 2026-11-27): the owner's security PIN. Nothing is locked on a new shop; the owner
 *  sets a PIN in Settings, switches on Profit, Khata and Downloads; the lock chip appears, the
 *  profit and a person's khata are masked with the eye, a wrong PIN is refused, the right PIN opens
 *  everything at once, "Lock now" and a page reload close it again. */

import { expect, test } from '@playwright/test'

test.setTimeout(420_000)

function imei(base: string): string {
  const d = base.split('').map(Number)
  let sum = 0
  for (let i = 0; i < d.length; i++) { let x = d[d.length - 1 - i]; if (i % 2 === 0) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return base + ((10 - (sum % 10)) % 10)
}

const SUPER = { phone: '03990000099', password: 'super-secret-1' } // in SUPERUSER_PHONES (backend/.env)

test('owner PIN: set, lock, masked values, unlock, lock now, pages, forgot', async ({ page, request, browser }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Pin Shop', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const post = async (p: string, data: unknown) => { const r = await request.post(`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  const cust = await post('/parties', { name: 'Usman Tariq', phone: '03215550812', kinds: ['customer'] })
  const dealer = await post('/parties', { name: 'Bilal Traders', phone: '03215550811', kinds: ['supplier'] })
  const nokia = (await get('/catalogue/brands')).find((x: { name: string }) => x.name === 'Nokia')
  const model = (await get(`/catalogue/models?brand_id=${nokia.id}`))[0]
  const stamp = String(Date.now()).slice(-4)
  const pur = await post('/purchases', { kind: 'supplier', party_id: dealer.id, paid: 20000, method: 'cash', devices: [{ device: { imei1: imei(`35698${stamp}01811`.slice(0, 14)), brand_id: nokia.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 20000, asking_price: 26000 }] })
  await post('/sales', { party_id: cust.id, devices: [{ device_id: pur.lines[0].device_id, price: 25000 }], paid: 20000 })

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })

  // a new shop: no lock anywhere
  await expect(page.getByTestId('privacy-chip')).toHaveCount(0)
  await expect(page.getByTestId('home-profit-locked')).toHaveCount(0)

  // Settings → Privacy & security: set a PIN, then choose what it locks
  await page.goto('/more/settings')
  const card = page.getByTestId('privacy-card')
  await card.scrollIntoViewIfNeeded()
  await card.getByTestId('privacy-new').fill('4821')
  await card.getByTestId('privacy-again').fill('4822')
  await expect(card.getByRole('button', { name: /Set the PIN/ })).toBeDisabled()
  await card.getByTestId('privacy-again').fill('4821')
  await card.getByRole('button', { name: /Set the PIN/ }).click()
  await expect(card.getByRole('switch', { name: /^Profit/ })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('privacy-chip')).toHaveCount(0) // a PIN alone locks nothing
  await card.getByRole('switch', { name: /^Profit/ }).click()
  await card.getByRole('switch', { name: /^Khata and statements/ }).click()
  await card.getByRole('switch', { name: /^Download, print and share/ }).click()
  // a wrong PIN does not save
  await card.getByTestId('privacy-save-pin').fill('0000')
  await card.getByRole('button', { name: 'Save' }).click()
  await expect(card).toContainText('Wrong PIN')
  await card.getByTestId('privacy-save-pin').fill('4821')
  await card.getByRole('button', { name: 'Save' }).click()
  await expect(card).toContainText('Saved.')
  await page.screenshot({ path: 'test-results/privacy-settings.png', fullPage: false })

  // locked: the chip, the profit masked on the dashboard, no Shop audit in the panel
  const chip = page.getByTestId('privacy-chip')
  await expect(chip).toHaveAttribute('data-state', 'locked', { timeout: 30_000 })
  await page.goto('/')
  await expect(page.getByTestId('home-profit-locked')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('side-panel').getByRole('link', { name: /Shop audit/ })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/privacy-locked-home.png' })

  // a person's page: the khata is locked, taking money is not
  await page.goto(`/parties/${cust.id}`)
  await expect(page.getByTestId('party-closed')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('party-got')).toBeVisible()
  await expect(page.getByTestId('party-tabs')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/privacy-locked-party.png' })

  // the eye asks for the PIN; a wrong one is refused, the right one opens everything
  await page.getByTestId('party-locked').click()
  const ask = page.getByTestId('privacy-ask')
  await ask.getByTestId('privacy-pin').fill('1111')
  await ask.getByRole('button', { name: /Unlock/ }).click()
  await expect(ask).toContainText('Wrong PIN')
  await ask.getByTestId('privacy-pin').fill('4821')
  await ask.getByRole('button', { name: /Unlock/ }).click()
  await expect(chip).toHaveAttribute('data-state', 'open', { timeout: 30_000 })
  await expect(chip).toContainText(/\d:\d\d/)
  await expect(page.getByTestId('party-tabs')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('party-closed')).toHaveCount(0)
  // one unlock opened the other areas too
  await page.getByRole('link', { name: 'Dashboard' }).first().click()
  await expect(page.getByTestId('home-profit-locked')).toHaveCount(0)
  await expect(page.getByTestId('side-panel').getByRole('link', { name: /Shop audit/ })).toBeVisible()
  // what was loaded while open is not kept on the phone
  expect(await page.evaluate(() => (localStorage.getItem('mobileshop.cache') ?? '').includes('profit_today":"'))).toBeFalsy()
  expect(await page.evaluate(() => JSON.stringify(localStorage).includes('X-Unlock') || Object.keys(localStorage).some((k) => /unlock|privacy/i.test(k)))).toBeFalsy()

  // "Lock now" closes it at once
  await chip.click()
  await expect(chip).toHaveAttribute('data-state', 'locked')
  await expect(page.getByTestId('home-profit-locked')).toBeVisible({ timeout: 30_000 })

  // unlock from the chip, then a reload: locked again (the unlock lives in memory only)
  await chip.click()
  await ask.getByTestId('privacy-pin').fill('4821')
  await ask.getByRole('button', { name: /Unlock/ }).click()
  await expect(chip).toHaveAttribute('data-state', 'open', { timeout: 30_000 })
  await page.reload()
  await expect(page.getByTestId('privacy-chip')).toHaveAttribute('data-state', 'locked', { timeout: 60_000 })
  await expect(page.getByTestId('home-profit-locked')).toBeVisible({ timeout: 30_000 })

  // ---- phase 3 (ADR-148): the Settings and Staff pages behind the PIN ----
  await chip.click()
  await ask.getByTestId('privacy-pin').fill('4821')
  await ask.getByRole('button', { name: /Unlock/ }).click()
  await expect(chip).toHaveAttribute('data-state', 'open', { timeout: 30_000 })
  await page.goto('/more/settings')
  await expect(card).toBeVisible({ timeout: 30_000 })
  await card.getByRole('switch', { name: /^Shop settings and Staff/ }).click()
  await card.getByTestId('privacy-save-pin').fill('4821')
  await card.getByRole('button', { name: 'Save' }).click()
  // saving closes the unlock: the page itself is locked now, and so is Staff
  await expect(page.getByTestId('page-locked')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('privacy-card')).toHaveCount(0)
  await page.goto('/more/staff')
  await expect(page.getByTestId('page-locked')).toBeVisible({ timeout: 30_000 })
  await page.screenshot({ path: 'test-results/privacy-page-locked.png' })

  // ---- phase 4 (ADR-148): the PIN is forgotten — ask the provider ----
  await page.getByTestId('page-locked').getByTestId('privacy-masked').click()
  await ask.getByTestId('privacy-forgot-open').click()
  const forgot = page.getByTestId('privacy-forgot')
  await forgot.getByRole('button', { name: /Ask for a reset/ }).click()
  await expect(forgot).toContainText('Your request is with the software provider', { timeout: 30_000 })
  await page.screenshot({ path: 'test-results/privacy-forgot-pending.png' })

  // the provider's control room: the request with the shop, the owner and the phone; approve gives a code once
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const admin = await ctx2.newPage()
  await admin.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await admin.goto('/login')
  await admin.getByLabel('Mobile number').fill(SUPER.phone)
  await admin.getByLabel('Password').fill(SUPER.password)
  await admin.getByRole('button', { name: 'Login' }).click()
  await expect(admin.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  await admin.goto('/control')
  const resets = admin.getByTestId('pin-resets')
  await expect(resets).toBeVisible({ timeout: 60_000 })
  const row = resets.locator('div.flex.flex-wrap', { hasText: ph })
  await expect(row).toContainText('Pin Shop')
  await row.getByTestId('pin-reset-approve').click()
  const codeBox = admin.getByTestId('pin-reset-code')
  await expect(codeBox).toBeVisible({ timeout: 30_000 })
  const code = ((await codeBox.locator('.num').first().innerText()).match(/\d{8}/) ?? [''])[0]
  expect(code).toHaveLength(8)
  await admin.screenshot({ path: 'test-results/privacy-control-code.png' })
  await expect(resets.locator('div.flex.flex-wrap', { hasText: ph })).toHaveCount(0)
  await ctx2.close()

  // the owner types the code and a new PIN; the old PIN is gone, the new one opens
  await page.reload()
  await page.getByTestId('page-locked').getByTestId('privacy-masked').click({ timeout: 60_000 })
  await ask.getByTestId('privacy-forgot-open').click()
  await forgot.getByTestId('privacy-reset-code').fill('00000000')
  await forgot.getByTestId('privacy-reset-new').fill('7755')
  await forgot.getByTestId('privacy-reset-again').fill('7755')
  await forgot.getByRole('button', { name: /Set the PIN/ }).click()
  await expect(forgot).toContainText('Wrong reset code')
  await forgot.getByTestId('privacy-reset-code').fill(code)
  await forgot.getByRole('button', { name: /Set the PIN/ }).click()
  await expect(ask.getByTestId('privacy-pin')).toBeVisible({ timeout: 30_000 })
  await ask.getByTestId('privacy-pin').fill('4821')
  await ask.getByRole('button', { name: /Unlock/ }).click()
  await expect(ask).toContainText('Wrong PIN')
  await ask.getByTestId('privacy-pin').fill('7755')
  await ask.getByRole('button', { name: /Unlock/ }).click()
  await expect(page.getByTestId('privacy-chip')).toHaveAttribute('data-state', 'open', { timeout: 30_000 })
  await expect(page.getByTestId('page-locked')).toHaveCount(0)
  await page.getByTestId('privacy-chip').click() // lock again for the last check

  // Urdu: one language, the lock reads in Urdu
  await page.evaluate(() => localStorage.setItem('locale', 'ur'))
  await page.reload()
  await expect(page.getByTestId('privacy-chip')).toContainText('بند', { timeout: 60_000 })
})

test('a manager under the lock, when the owner switches it on', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const mph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Pin Shop Two', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const send = async (method: 'post' | 'put', p: string, data: unknown) => { const r = await request[method](`/api/v1${p}`, { headers: h, data }); expect(r.ok(), await r.text()).toBeTruthy(); return r.json() }
  await send('post', '/staff', { name: 'Shop Manager', phone: mph, password: 'e2e-secret-1', role: 'manager' })
  await send('put', '/privacy/pin', { pin: '4821' })
  await send('put', '/privacy/areas', { pin: '4821', areas: { profit: true, ledger: true } })
  const login = async () => {
    await page.goto('/login')
    await page.getByLabel('Mobile number').fill(mph.slice(1))
    await page.getByLabel('Password').fill('e2e-secret-1')
    await page.getByRole('button', { name: 'Login' }).click()
    await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  }

  // the owner's PIN alone does not touch a manager
  await login()
  await expect(page.getByTestId('privacy-chip')).toHaveCount(0)
  await expect(page.getByTestId('home-profit-locked')).toHaveCount(0)

  // the owner switches "Also lock managers' logins" on
  expect((await send('put', '/privacy/areas', { pin: '4821', managers: true })).managers).toBe(true)
  await page.evaluate(() => localStorage.clear())
  await login()
  const chip = page.getByTestId('privacy-chip')
  await expect(chip).toHaveAttribute('data-state', 'locked', { timeout: 30_000 })
  await expect(page.getByTestId('home-profit-locked')).toBeVisible({ timeout: 30_000 })
  // the PIN typed here opens it; a manager is not offered "Forgot the PIN?"
  await page.getByTestId('home-profit-locked').click()
  const ask = page.getByTestId('privacy-ask')
  await expect(ask.getByTestId('privacy-pin')).toBeVisible()
  await expect(page.getByTestId('privacy-forgot-open')).toHaveCount(0)
  await ask.getByTestId('privacy-pin').fill('4821')
  await ask.getByRole('button', { name: /Unlock/ }).click()
  await expect(chip).toHaveAttribute('data-state', 'open', { timeout: 30_000 })
  await expect(page.getByTestId('home-profit-locked')).toHaveCount(0)
})
