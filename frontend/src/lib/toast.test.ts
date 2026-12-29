import { beforeEach, describe, expect, it } from 'vitest'
import { announce, useToasts } from './toast'

const ID = '6a73a508-1047-4868-948e-a506e519ddff'
const said = () => useToasts.getState().items.map((t) => t.key)

describe('announce (ADR-152): what a finished write says', () => {
  beforeEach(() => useToasts.setState({ items: [] }))

  it('says nothing for reading, previews, checks, the login and the PIN lock', () => {
    announce('GET', '/api/v1/sales')
    announce('POST', '/api/v1/auth/link')
    announce('POST', '/api/v1/auth/refresh')
    announce('POST', '/api/v1/returns/sale/preview')
    announce('POST', `/api/v1/returns/${ID}/replace/preview`)
    announce('POST', '/api/v1/labels/price-code/preview')
    announce('POST', '/api/v1/barcodes/check')
    announce('POST', '/api/v1/privacy/unlock')
    announce('POST', '/api/v1/sales/held')
    announce('POST', '/api/v1/files?purpose=logo')
    announce('POST', `/api/v1/payments/lending/${ID}/remind`)
    announce('PUT', '/api/v1/me/pin')
    expect(said()).toEqual([])
  })

  it('names the work that was done', () => {
    const cases: [string, string, string][] = [
      ['POST', '/api/v1/sales', 'toast.sale'],
      ['POST', '/api/v1/purchases', 'toast.purchase'],
      ['POST', '/api/v1/devices/opening-stock', 'toast.stock'],
      ['POST', '/api/v1/accessories', 'toast.item'],
      ['POST', `/api/v1/accessories/${ID}/adjust`, 'toast.stockChanged'],
      ['POST', '/api/v1/payments', 'toast.payment'],
      ['POST', `/api/v1/payments/settle/${ID}`, 'toast.payment'],
      ['POST', '/api/v1/payments/split', 'toast.payment'], // ADR-211
      ['POST', '/api/v1/expenses', 'toast.expense'],
      ['POST', '/api/v1/returns/sale', 'toast.return'],
      ['POST', '/api/v1/exchanges', 'toast.exchange'],
      ['POST', '/api/v1/repairs', 'toast.repair'],
      ['POST', '/api/v1/parties', 'toast.person'],
      ['POST', `/api/v1/sales/${ID}/void`, 'toast.undone'],
      ['POST', `/api/v1/payments/${ID}/void`, 'toast.undone'],
      ['POST', `/api/v1/transfers/${ID}/undo`, 'toast.undone'],
      ['POST', `/api/v1/sales/${ID}/replace`, 'toast.corrected'],
      ['PATCH', '/api/v1/shops/current', 'toast.settings'],
      ['PUT', '/api/v1/privacy/areas', 'toast.settings'],
      ['DELETE', `/api/v1/parties/${ID}`, 'toast.deleted'],
      ['PATCH', `/api/v1/parties/${ID}`, 'toast.saved'],
      ['PATCH', `/api/v1/staff/${ID}`, 'toast.saved'],
    ]
    for (const [m, p, key] of cases) {
      useToasts.setState({ items: [] })
      announce(m, p)
      expect(said(), `${m} ${p}`).toEqual([key])
    }
  })

  it('keeps at most three, and the same message once', () => {
    for (const p of ['/api/v1/sales', '/api/v1/sales', '/api/v1/payments', '/api/v1/expenses', '/api/v1/parties']) announce('POST', p)
    expect(said()).toEqual(['toast.payment', 'toast.expense', 'toast.person'])
  })
})
