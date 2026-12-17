import { expect, test } from '@playwright/test'

/** ADR-187: one colour per action and one icon style; the user changes a colour under Appearance */
test('the colours of the actions: the scheme, a colour of one\'s own, and back', async ({ page, request }) => {
  test.setTimeout(150_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('locale', 'en'))
  const phone = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await (await request.post('/api/v1/auth/signup', { data: { shop_name: 'Colour Shop', owner_name: 'Owner', phone, password: 'e2e-secret-1' } })).json()
  const h = { Authorization: `Bearer ${s.tokens.access_token}` }
  const who = await (await request.post('/api/v1/parties', { headers: h, data: { name: 'Ahmed', phone: '03007775171', kinds: ['customer'] } })).json()
  await request.post('/api/v1/payments', { headers: h, data: { party_id: who.id, direction: 'out', amount: 5000, method: 'cash', purpose: 'lending' } })
  await page.goto('/login')
  await page.locator('input').first().fill(phone.slice(1))
  await page.locator('input[type=password]').first().fill('e2e-secret-1')
  await page.locator('input[type=password]').first().press('Enter')
  await expect(page.getByTestId('profile-button')).toBeVisible({ timeout: 60_000 })

  const bg = (id: string) => page.getByTestId(id).evaluate((e) => getComputedStyle(e).backgroundColor)
  await page.goto('/khata')
  const dock = page.getByTestId('money-dock').locator('button')
  await expect(dock).toHaveCount(2)
  const colours = () => dock.evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor))
  expect(await colours()).toEqual(['rgb(21, 125, 60)', 'rgb(200, 38, 38)']) // received green, paid red

  // every icon is the same line, never filled
  for (const path of ['/khata', `/parties/${who.id}`, '/stock', '/more']) {
    await page.goto(path)
    await expect(page.locator('main svg.lucide').first()).toBeVisible()
    const styles = await page.locator('main svg.lucide').evaluateAll((els) => [...new Set(els.map((e) => `${getComputedStyle(e).strokeWidth} ${getComputedStyle(e).fill}`))])
    expect(styles, path).toEqual(['2px none'])
  }

  await page.goto('/more/appearance')
  await page.getByTestId('look-act-in').click()
  await page.getByTestId('look-act-in-pink').click()
  await expect(page.getByTestId('look-act-in-now')).toHaveText('Pink')
  expect(await bg('look-act-in-now')).toBe('rgb(190, 24, 93)')
  await page.goto('/khata') // kept on this device, and used where the action is
  await expect(dock).toHaveCount(2)
  expect(await colours()).toEqual(['rgb(190, 24, 93)', 'rgb(200, 38, 38)'])

  await page.goto('/more/appearance')
  await page.getByTestId('look-reset').click()
  await expect(page.getByTestId('look-act-in-now')).toHaveText('Green')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
})
