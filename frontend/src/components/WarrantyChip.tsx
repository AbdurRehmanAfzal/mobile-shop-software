/** A warranty in one colour everywhere (ADR-187): green while it runs, amber in its last week, red when
 *  it is over. Counted on the calendar from the day it was given. */

import { useLang } from './Bilingual'
import { Chip } from './ui'

const DAY = 86_400_000
const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
export const warrantyLeft = (from: string, days: number, now = new Date()) => {
  const [y, m, d] = from.slice(0, 10).split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) + days * DAY - day(now)) / DAY)
}

/** `until`: the day it ends, where the server already worked that out (the warranty-ending list) */
export default function WarrantyChip({ from, days = 0, until }: { from?: string | null; days?: number; until?: string | null }) {
  const { pick } = useLang()
  if (!until && (!from || !days)) return null
  const left = until ? warrantyLeft(until, 0) : warrantyLeft(from!, days)
  const text = pick(left < 0 ? 'warr.over' : left <= 7 ? 'warr.soon' : 'warr.left').replace('{{n}}', String(Math.max(left, 0)))
  return <span data-testid="warranty-chip"><Chip text={{ en: text, ur: text }} tone={left < 0 ? 'bad' : left <= 7 ? 'warn' : 'ok'} /></span>
}
