/** ADR-199: the provider's own profile in the control room — company, person, services and logo —
 *  and that the login card prints what was typed. Needs 03990000099 in SUPERUSER_PHONES. */

import { expect, test } from '@playwright/test'

const SUPER = { phone: '03990000099', password: 'super-secret-1' }
test.setTimeout(180_000)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

test('the provider fills the profile and the login card prints it', async ({ page, request }) => {
  await request.post('/api/v1/auth/signup', { data: { shop_name: 'OOP Admin', owner_name: 'Product Owner', phone: SUPER.phone, password: SUPER.password } })
  const login = await request.post('/api/v1/auth/login', { data: SUPER })
  const auth = { Authorization: `Bearer ${(await login.json()).tokens.access_token}` }
  const before = await (await request.get('/api/v1/admin/profile', { headers: auth })).json()
  const shops = await (await request.get('/api/v1/admin/shops', { headers: auth })).json()

  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(SUPER.phone)
  await page.getByLabel('Password').fill(SUPER.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  await page.goto('/control')
  await page.getByTestId('control-tab-profile').click()
  await expect(page).toHaveURL(/\/control\/profile$/)
  const form = page.getByTestId('provider-profile')
  await expect(form.getByTestId('pprof-email')).toHaveValue(/@/, { timeout: 30_000 })

  try {
    await form.getByTestId('pprof-name').fill('OOP Solutions Test')
    await form.getByTestId('pprof-pname').fill('Abdur Rehman Afzal')
    await form.getByTestId('pprof-sv-en').fill('Websites\nAI receptionist for clinics')
    await form.getByTestId('pprof-logo-input').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG })
    await expect(form.getByTestId('pprof-logo')).toBeVisible({ timeout: 30_000 })
    await form.getByTestId('pprof-save').click()
    await expect(form.getByTestId('pprof-save')).toContainText('Saved', { timeout: 30_000 })
    await form.screenshot({ path: 'test-results/provider-profile.png' })

    const card = await (await request.get(`/api/v1/admin/shops/${shops[0].id}/login-card?lang=en`, { headers: auth })).text()
    for (const word of ['OOP Solutions Test', 'Abdur Rehman Afzal', 'AI receptionist for clinics', 'class="logo" src="data:image/png']) expect(card).toContain(word)

    // an email that is not one is refused, with the server's words
    await form.getByTestId('pprof-email').fill('not-an-email')
    await form.getByTestId('pprof-save').click()
    await expect(form.getByTestId('pprof-save')).not.toContainText('Saved')
  } finally {
    // leave the profile as it was found
    await request.delete('/api/v1/admin/profile/logo', { headers: auth })
    const { logo: _logo, ...body } = before
    await request.put('/api/v1/admin/profile', { headers: auth, data: body })
  }
})
