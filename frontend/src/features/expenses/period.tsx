/** The period chips of the expenses list and the expense figures (ADR-173). The app only says
 *  which dates it asks the server for; every amount is the server's. */

import { BiInput, useLang } from '@/components/Bilingual'
import { clampRange, isoDay } from '@/lib/format'

export type PeriodKey = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'last' | 'custom'
export interface Range { from: string; to: string }

export function rangeOf(k: PeriodKey): Range | null {
  const now = new Date()
  const day = (d: Date) => isoDay(0, d)
  if (k === 'today') return { from: isoDay(0), to: isoDay(0) }
  if (k === 'yesterday') return { from: isoDay(-1), to: isoDay(-1) }
  if (k === 'week') return { from: isoDay(-((now.getDay() + 6) % 7)), to: isoDay(0) } // from Monday
  if (k === 'month') return { from: day(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDay(0) }
  if (k === 'last') return { from: day(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: day(new Date(now.getFullYear(), now.getMonth(), 0)) }
  return null
}

/** which chip a pair of dates is (so a link with dates lights the right one) */
export function keyOf(from: string, to: string, keys: PeriodKey[]): PeriodKey {
  if (!from && !to) return 'all'
  for (const k of keys) {
    const r = rangeOf(k)
    if (r && r.from === from && r.to === to) return k
  }
  return 'custom'
}

export function PeriodPicker({ keys, from, to, onChange }: { keys: PeriodKey[]; from: string; to: string; onChange: (r: Range) => void }) {
  const { pick, ur, cls } = useLang()
  const active = keyOf(from, to, keys)
  const custom = active === 'custom'
  return (
    <div className="flex flex-col gap-2">
      <div className="pills flex flex-wrap gap-1.5" role="group" aria-label={pick('exst.period.label')} data-testid="exp-period">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={active === k}
            onClick={() => onChange(k === 'all' ? { from: '', to: '' } : k === 'custom' ? { from: from || isoDay(-6), to: to || isoDay(0) } : rangeOf(k)!)}
            className={`tap inline-flex min-h-10 items-center rounded-2xl px-3 font-bold ${active === k ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`}
            data-testid={`exp-period-${k}`}
          >
            {pick(`exst.period.${k}`)}
          </button>
        ))}
      </div>
      {custom ? (
        <div className="grid grid-cols-2 gap-2">
          <BiInput label="report.from" type="date" value={from} max={isoDay(0)} onChange={(e) => onChange(clampRange(e.target.value, to || e.target.value, 'from'))} dir="ltr" data-testid="exp-from" />
          <BiInput label="report.to" type="date" value={to} max={isoDay(0)} onChange={(e) => onChange(clampRange(from || e.target.value, e.target.value, 'to'))} dir="ltr" data-testid="exp-to" />
        </div>
      ) : null}
    </div>
  )
}
