/** shopkeepers 2026-12-03: the "+ New colour" box in Add stock was squeezed by its buttons and the
 *  typed name could not be seen; the add-stock panel is wider on a computer. */

import { expect, test } from '@playwright/test'

const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

for (const [name, width, min, panel] of [['phone', 390, 140, 0], ['computer', 1280, 140, 600]] as const) {
  test(`a new colour's name has room to be read (${name})`, async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/signup')
    await page.getByLabel('Shop name', { exact: true }).fill('Quick Add Shop')
    await page.getByLabel('Your name').fill('Owner')
    await page.getByLabel('Mobile number').fill(phone())
    await page.getByLabel('Password').fill('e2e-secret-1')
    await page.getByRole('button', { name: /Create shop account/ }).click()
    await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()
    await page.goto('/stock/opening')
    await page.getByRole('button', { name: 'Add device' }).click()
    if (panel) expect((await page.getByTestId('sheet-panel').boundingBox())!.width).toBeGreaterThan(panel)
    await page.getByRole('button', { name: 'New colour' }).click()
    const box = page.getByTestId('quick-add-input')
    await box.fill('Midnight Green')
    expect((await box.boundingBox())!.width).toBeGreaterThan(min)
    await box.scrollIntoViewIfNeeded()
    // Save stays inside the box
    const outer = (await page.getByTestId('quick-add').boundingBox())!
    const save = (await page.getByTestId('quick-add-save').boundingBox())!
    expect(save.x + save.width).toBeLessThanOrEqual(outer.x + outer.width)
    expect(save.width).toBeGreaterThan(50)
    if (process.env.SP) await page.screenshot({ path: `${process.env.SP}/quickadd-${name}.png` })
    // the name is saved and picked
    await page.getByTestId('quick-add-save').click()
    await expect(page.locator('select').filter({ has: page.locator('option', { hasText: 'Midnight Green' }) })).toHaveValue(/.+/)
    // nothing runs off the side
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
