import { describe, expect, it } from 'vitest'
import { messageUrl, pdfUrl, waLink, type WaDoc } from './wa'

const report = { path: '/api/v1/exports/sales?date_from=2026-12-01', name: 'sales', formats: ['pdf', 'xlsx', 'csv'] }

describe('what is sent on WhatsApp (ADR-180)', () => {
  it('asks the server for the message of a document', () => {
    expect(messageUrl({ kind: 'sale', id: 'a1' }, 'roman', false)).toBe('/api/v1/share/message?kind=sale&id=a1&lang=roman')
  })
  it('leaves cost and profit out of a report unless they are asked for', () => {
    expect(messageUrl(report, 'en', false)).toContain('&rmsg=en&rnocost=1')
    expect(messageUrl(report, 'en', true)).not.toContain('rnocost')
    expect(pdfUrl(report, 'ur', false)).toBe('/api/v1/exports/sales?date_from=2026-12-01&format=pdf&lang=ur&rnocost=1')
  })
  it('a Roman Urdu reader gets the English page with the Roman message', () => {
    expect(messageUrl(report, 'roman', false)).toContain('lang=en&rmsg=roman')
  })
  it('only documents with a printed page offer the PDF', () => {
    const has = (kind: WaDoc) => pdfUrl({ kind, id: 'x' }, 'en', false) !== null
    expect(['sale', 'return', 'payment', 'repair'].every((k) => has(k as WaDoc))).toBe(true)
    expect(['purchase', 'party', 'loan', 'lab', 'plan', 'item'].some((k) => has(k as WaDoc))).toBe(false)
    expect(pdfUrl({ ...report, formats: ['csv'] }, 'en', false)).toBeNull()
  })
  it('opens the person, or the list of chats without a number', () => {
    expect(waLink('03001234567', 'a b')).toBe('https://wa.me/923001234567?text=a%20b')
    expect(waLink('+971501234567', 'x')).toContain('wa.me/971501234567?')
    expect(waLink(null, 'x')).toBe('https://wa.me/?text=x')
  })
})
