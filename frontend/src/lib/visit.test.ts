import { describe, expect, it } from 'vitest'
import { sourceFrom } from './visit'

describe('the source of a visit (ADR-156)', () => {
  const own = 'mobileshop.oopsolutions.com'
  it('takes the link’s utm_source first', () => {
    expect(sourceFrom('?utm_source=Facebook&utm_medium=social', 'https://www.google.com/', own)).toBe('facebook')
    expect(sourceFrom('?utm_source=whatsapp_status', '', own)).toBe('whatsapp_status')
  })
  it('falls back to the kind of site the visitor came from', () => {
    expect(sourceFrom('', 'https://l.facebook.com/l.php?u=x', own)).toBe('facebook')
    expect(sourceFrom('', 'https://www.google.com.pk/', own)).toBe('google')
    expect(sourceFrom('', 'https://gemini.google.com/app', own)).toBe('gemini')
    expect(sourceFrom('', 'https://chatgpt.com/', own)).toBe('chatgpt')
    expect(sourceFrom('', 'https://some-forum.pk/thread/1', own)).toBe('other-site')
  })
  it('is direct with no referrer, with our own pages, or a name that is not a name', () => {
    expect(sourceFrom('', '', own)).toBe('direct')
    expect(sourceFrom('', `https://${own}/welcome`, own)).toBe('direct')
    expect(sourceFrom('?utm_source=<b>', '', own)).toBe('direct')
    expect(sourceFrom('', 'not a url', own)).toBe('direct')
  })
})
