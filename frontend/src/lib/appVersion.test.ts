import { describe, expect, it } from 'vitest'
import { APP_BUILD, isNewer } from './appVersion'

describe('the app\'s build mark (ADR-153)', () => {
  it('is a short hash of the sources, set at build time', () => {
    expect(APP_BUILD).toMatch(/^[0-9a-f]{12}$/)
  })
  it('offers an update only when the site names another build', () => {
    expect(isNewer('aaaaaaaaaaaa', 'bbbbbbbbbbbb')).toBe(true)
    expect(isNewer('aaaaaaaaaaaa', 'aaaaaaaaaaaa')).toBe(false)
    // offline, an older site without the file, or a page that is not the file: no offer
    expect(isNewer('aaaaaaaaaaaa', null)).toBe(false)
    expect(isNewer('aaaaaaaaaaaa', undefined)).toBe(false)
    expect(isNewer('aaaaaaaaaaaa', '')).toBe(false)
    expect(isNewer('aaaaaaaaaaaa', 123)).toBe(false)
    expect(isNewer('', 'bbbbbbbbbbbb')).toBe(false)
  })
})
