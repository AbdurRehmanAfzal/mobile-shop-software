/** ADR-151 (shopkeepers 2026-11-29): the price sticker in several designs. Every design is the
 *  server's page; with every tick on, nothing of a sticker is cut off at 60 × 40, 50 × 30 and
 *  38 × 25 mm; the sticker sheet offers the designs and remembers the choice. A picture of each is
 *  saved to test-results/sticker-<design>-<size>.png. */

import { expect, test } from '@playwright/test'

test.setTimeout(300_000)

function imei(base: string): string {
  const d = base.split('').map(Number)
  let sum = 0
  for (let i = 0; i < d.length; i++) { let x = d[d.length - 1 - i]; if (i % 2 === 0) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return base + ((10 - (sum % 10)) % 10)
}

const DESIGNS = ['classic', 'standard', 'grid', 'tag', 'qr', 'showcase']
const ALL = 'shop,name,specs,ram,battery,cycles,price,barcode,imei,condition,pta,date,code'
// the classic sticker is tried with two more lines still (the last four digits, the price in code): its text then prints a little smaller

test('sticker designs: every design fits its sticker; the sheet offers them', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en') })
  const ph = `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Sticker Mobiles', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const get = async (p: string) => (await request.get(`/api/v1${p}`, { headers: h })).json()
  const apple = (await get('/catalogue/brands')).find((x: { name: string }) => x.name === 'Apple')
  const models = await get(`/catalogue/models?brand_id=${apple.id}&q=16 Pro Max`)
  const storage = (await get('/catalogue/storages')).find((x: { name: string }) => /256/.test(x.name))
  const colour = (await get('/catalogue/colours'))[0]
  const stamp = String(Date.now()).slice(-4)
  const code = imei(`35982${stamp}07253`.slice(0, 14))
  const made = await request.post('/api/v1/devices/opening-stock', { headers: h, data: { imei1: code, brand_id: apple.id, model_id: (models[0] ?? (await get(`/catalogue/models?brand_id=${apple.id}`))[0]).id, storage_id: storage?.id, colour_id: colour.id, condition: 'box_pack', pta_status: 'pta_approved', cost_price: 550000, asking_price: 580000, ram_gb: 8, battery_health: 100, battery_cycles: 0 } })
  expect(made.ok(), await made.text()).toBeTruthy()
  const dev = await made.json()

  const shot = await page.context().newPage()
  for (const size of ['60x40', '50x30', '38x25']) {
    for (const d of DESIGNS) {
      const r = await request.get(`/api/v1/labels/devices?ids=${dev.id}&size=${size}&lang=en&fv=2&preview=true&design=${d}&fields=${d === 'classic' ? `${ALL},last4,pcode` : ALL}`, { headers: h })
      expect(r.ok(), `${d} ${size}`).toBeTruthy()
      const html = await r.text()
      expect(html, `${d} ${size}`).toContain('Rs. 580,000')
      await shot.setViewportSize({ width: 420, height: 320 })
      await shot.setContent(html, { waitUntil: 'load' })
      // nothing printed is cut off: every piece of text and the bars lie inside the sticker
      const out = await shot.evaluate(() => {
        const box = document.querySelector('.label')!.getBoundingClientRect()
        const bad: string[] = []
        document.querySelectorAll('.label *').forEach((el) => {
          const kids = el.children.length
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height) return
          if (kids && el.tagName !== 'svg') return // only the leaves: text lines and the code pictures
          if (el.closest('svg') && el.tagName !== 'svg') return
          if (r.bottom > box.bottom + 0.6 || r.top < box.top - 0.6 || r.right > box.right + 0.6 || r.left < box.left - 0.6) bad.push(`${el.className || el.tagName}: ${(el.textContent ?? '').slice(0, 24)}`)
        })
        // and no two lines of text lie on top of each other (the classic sticker did, with every tick on)
        const leaves = [...document.querySelectorAll('.label *')].filter((el) => !el.closest('svg') && el.children.length === 0 && (el.textContent ?? '').trim() && el.getBoundingClientRect().height > 0)
        for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
          const p = leaves[i].getBoundingClientRect(), q = leaves[j].getBoundingClientRect()
          const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top)
          if (x > 2 && y > 2.5) bad.push(`overlap: ${(leaves[i].textContent ?? '').slice(0, 18)} / ${(leaves[j].textContent ?? '').slice(0, 18)}`)
        }
        document.querySelectorAll('.label .bar').forEach((bar) => {
          const q = bar.getBoundingClientRect()
          leaves.forEach((el) => { const p = el.getBoundingClientRect(); const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 2 && y > 2.5) bad.push(`over the bars: ${(el.textContent ?? '').slice(0, 18)}`) })
        })
        return bad
      })
      expect(out, `${d} ${size}: cut off`).toEqual([])
      await shot.locator('.label').first().screenshot({ path: `test-results/sticker-${d}-${size}.png`, scale: 'device' })
    }
  }
  await shot.close()

  // the sticker sheet: the designs as a choice, remembered with the rest
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph.slice(1))
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible({ timeout: 60_000 })
  await page.goto(`/stock/${dev.id}`)
  await page.getByTestId('sticker-more').click()
  const designs = page.getByTestId('label-designs')
  await expect(designs).toBeVisible({ timeout: 30_000 })
  await expect(designs.getByTestId('label-design-classic')).toHaveAttribute('aria-checked', 'true')
  await designs.getByTestId('label-design-showcase').click()
  await expect(designs.getByTestId('label-design-showcase')).toHaveAttribute('aria-checked', 'true')
  await page.screenshot({ path: 'test-results/sticker-sheet.png', fullPage: true })
  await page.getByRole('button', { name: /Remember/ }).click()
  await expect.poll(async () => (await get('/shops/current')).label_prefs?.design, { timeout: 20_000 }).toBe('showcase')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mobileshop.labelPrefs') ?? '{}').design)).toBe('showcase')
})
