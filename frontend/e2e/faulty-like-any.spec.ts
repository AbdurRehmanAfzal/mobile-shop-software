/** Shopkeepers 2026-12-18 (ADR-189): a faulty phone does what a good one does. Its page offers
 *  amanat and the hold, the amanat form finds it (saying it is faulty), and when it comes back
 *  from amanat it is faulty again with its faults. */

import { expect, test } from '@playwright/test'

test.setTimeout(150_000)
const phone = () => `039${Math.floor(10_000_000 + Math.random() * 89_999_999)}`

test('a faulty phone is lent like a good one and comes back faulty', async ({ page, request }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
  })
  const ph = phone()
  const s = await request.post('/api/v1/auth/signup', { data: { shop_name: 'Fault Amanat Shop', owner_name: 'Owner', phone: ph, password: 'e2e-secret-1' } })
  const h = { Authorization: `Bearer ${(await s.json()).tokens.access_token}` }
  const brand = await (await request.post('/api/v1/catalogue/brands', { headers: h, data: { name: 'Zeta' } })).json()
  const model = await (await request.post('/api/v1/catalogue/models', { headers: h, data: { brand_id: brand.id, name: 'Zeta 17' } })).json()
  const dealer = (await (await request.post('/api/v1/parties', { headers: h, data: { name: 'Fault Dealer', phone: '03218889999', kinds: ['supplier'] } })).json()).id
  const other = (await (await request.post('/api/v1/parties', { headers: h, data: { name: 'Bilal Mobiles', phone: '03001112222', kinds: ['shop'] } })).json()).id
  const pr = await request.post('/api/v1/purchases', { headers: h, data: { kind: 'supplier', party_id: dealer, devices: [{ device: { imei1: '356938035646662', brand_id: brand.id, model_id: model.id, condition: 'box_pack', pta_status: 'pta_approved' }, cost: 900, asking_price: 1000 }] } })
  expect(pr.ok(), await pr.text()).toBeTruthy()
  const one = (await pr.json()).lines[0].device_id
  const f = await request.post(`/api/v1/devices/${one}/events`, { headers: h, data: { type: 'marked_faulty', data: { faults: ['camera'] } } })
  expect(f.ok(), await f.text()).toBeTruthy()

  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ph)
  await page.getByLabel('Password').fill('e2e-secret-1')
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByPlaceholder("IMEI, phone or person's name")).toBeVisible()

  // its own page: amanat is offered, as for a good phone
  await page.goto(`/stock/${one}`)
  await expect(page.getByTestId('fault-chip').first()).toContainText('Camera')
  await expect(page.getByRole('button', { name: /Give on loan \(amanat\)/ }).first()).toBeAttached()

  // the amanat form finds it and says it is faulty
  await page.goto('/loans')
  await page.getByRole('button', { name: /Give a phone on amanat/ }).first().click()
  await expect(page.getByText('356938035646662').first()).toBeVisible()
  await expect(page.getByTestId('fault-chip').first()).toContainText('Camera')

  // lent and returned: faulty again, with its faults
  const loan = await request.post('/api/v1/loans', { headers: h, data: { device_id: one, party_id: other } })
  expect(loan.ok(), await loan.text()).toBeTruthy()
  expect((await (await request.get(`/api/v1/devices/${one}`, { headers: h })).json()).status).toBe('on_loan')
  const back = await request.post(`/api/v1/loans/${(await loan.json()).id}/return`, { headers: h, data: {} })
  expect(back.ok(), await back.text()).toBeTruthy()
  await page.goto(`/stock/${one}`)
  await expect(page.getByTestId('fault-chip').first()).toContainText('Camera')
  const d = await (await request.get(`/api/v1/devices/${one}`, { headers: h })).json()
  expect(d.status).toBe('faulty')
  expect(d.faults).toEqual(['camera'])
})
