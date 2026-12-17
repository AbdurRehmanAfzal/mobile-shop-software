import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { Pencil, Printer, Check } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { warrantyLeft } from '@/components/WarrantyChip'
import { ACTS, actOf, actVars, ARROWS, HUES, ICON_ACT, stockTone, type Hue } from './actions'
import { useTheme } from './theme'

const lum = (rgb: string) => {
  const [r, g, b] = rgb.split(' ').map((v) => { const c = Number(v) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const WHITE = '255 255 255'

describe('one colour per action (ADR-187)', () => {
  it('every colour the user can choose is readable, light and dark', () => {
    for (const [name, h] of Object.entries(HUES)) {
      for (const side of ['light', 'dark'] as const) {
        const [fill, text, tint] = h[side]
        expect(contrast(WHITE, fill), `${name} ${side} fill`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(text, tint), `${name} ${side} on its tint`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(text, side === 'light' ? '246 244 239' : '28 34 40'), `${name} ${side} on the page`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
  it('a button reads its action from its icon, and the stylesheet knows the same icons', () => {
    expect(actOf(createElement(Pencil))).toBe('edit')
    expect(actOf(createElement(Printer))).toBe('paper')
    expect(actOf(createElement(Check))).toBeNull()
    const css = readFileSync('src/index.css', 'utf8').split('ADR-187')[1]
    const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
    for (const [icon, act] of Object.entries(ICON_ACT)) {
      const there = new RegExp(`\\.lucide-${kebab(icon)}[,)][^\\n]*--act: var\\(--a-${act}\\)`).test(css)
      expect(there, icon).toBe(!ARROWS.includes(icon))
    }
  })
  it('the user\'s colour is used, kept apart from a status, and reset gives the scheme back', () => {
    const root = document.documentElement.style
    const green = root.getPropertyValue('--a-in-fill')
    expect(green).toBe(HUES.green.light[0])
    useTheme.getState().setLook({ acts: { in: 'pink' } })
    expect(root.getPropertyValue('--a-in-fill')).toBe(HUES.pink.light[0])
    expect(root.getPropertyValue('--t-sell')).toBe(HUES.pink.light[0])
    expect(root.getPropertyValue('--a-ok-fill')).toBe(HUES.green.light[0])
    useTheme.getState().reset()
    expect(root.getPropertyValue('--a-in-fill')).toBe(green)
    expect(actVars({ in: 'gold' as Hue }, false, 'modern')['--a-in-fill']).toBe(green)
  })
  it('a look with its own tiles keeps them until the user picks a colour', () => {
    expect(actVars({}, false, 'lime')['--t-sell']).toBeNull()
    expect(actVars({}, false, 'modern')['--t-sell']).toBe(HUES.green.light[0])
    expect(actVars({ in: 'teal' }, false, 'lime')['--t-sell']).toBe(HUES.teal.light[0])
  })
  it('names every action and colour in three languages', () => {
    for (const lang of ['en', 'ur', 'roman']) {
      const look = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).look
      for (const a of ACTS) expect(look.acts[a].t && look.acts[a].d, `${lang} ${a}`).toBeTruthy()
      for (const h of Object.keys(HUES)) expect(look.hues[h], `${lang} ${h}`).toBeTruthy()
    }
  })
  it('where a phone stands has one colour', () => {
    expect([stockTone('in_stock'), stockTone('sold'), stockTone('faulty'), stockTone('in_repair'), stockTone('transferred')]).toEqual(['ok', 'info', 'bad', 'warn', 'muted'])
  })
  it('counts a warranty on the calendar', () => {
    const now = new Date(2026, 11, 17, 23, 50)
    expect(warrantyLeft('2026-12-17', 7, now)).toBe(7)
    expect(warrantyLeft('2026-12-10', 7, now)).toBe(0)
    expect(warrantyLeft('2026-12-01', 7, now)).toBe(-9)
  })
})
