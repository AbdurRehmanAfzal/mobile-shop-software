/** The eye in the top bar and its menu (ADR-167): what to hide on this screen while someone is
 *  looking on. A change empties what was loaded and asks the server again with the new choice, so
 *  nothing that was on the screen stays in memory. */

import { useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff } from 'lucide-react'
import { BiButton, BiLabel, useLang } from './Bilingual'
import Help from './Help'
import { BtnText, Sheet } from './ui'
import { canDo, useAuth } from '@/lib/auth'
import { HIDE_AREAS, hideOn, useHide, type HideArea } from '@/lib/hide'

const CAP_OF: Record<HideArea, 'view_cost' | 'view_ledger' | 'view_dealer_totals'> = { cost: 'view_cost', ledger: 'view_ledger', dealer_totals: 'view_dealer_totals' }

/** the small "masked" value used where the app itself hides a figure (asking prices) */
export function Dots() {
  return <span className="num tracking-widest text-muted" dir="ltr" data-testid="hide-dots">••••</span>
}

export default function ScreenHide() {
  const { pick, ur, cls } = useLang()
  const qc = useQueryClient()
  const { areas, asking, menu, setMenu, set } = useHide()
  const user = useAuth((s) => s.me?.user)
  const on = hideOn({ areas, asking })
  // only what this login could see in the first place is offered (the eye never gives more)
  const mine = HIDE_AREAS.filter((a) => {
    const caps = user?.caps
    if (caps) return caps.includes(CAP_OF[a]) || (user?.locked ?? []).includes(CAP_OF[a])
    return canDo(user ? { ...user, caps: undefined } : user, CAP_OF[a])
  })

  const apply = (next: HideArea[], ask: boolean) => {
    const changed = next.join() !== areas.join()
    set(next, ask)
    if (changed) void qc.resetQueries() // what was loaded is dropped and asked for again
  }
  const toggle = (a: HideArea) => apply(areas.includes(a) ? areas.filter((x) => x !== a) : [...areas, a], asking)
  const row = (key: string, checked: boolean, onChange: () => void, testid: string) => (
    <label className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-3 py-2 ${checked ? 'border-ink bg-ground' : 'border-line bg-surface'}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="h-6 w-6 accent-[rgb(var(--ink))]" data-testid={testid} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={ur ? cls('md') : 'text-[15px] font-bold'}>{pick(`hide.a.${key}.t`)}</span>
        <span className={`text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick(`hide.a.${key}.d`)}</span>
      </span>
      {checked ? <EyeOff size={18} className="shrink-0" /> : <Eye size={18} className="shrink-0 text-muted" />}
    </label>
  )

  return (
    <>
      <button type="button" aria-label={pick('hide.title')} aria-pressed={on} onClick={() => setMenu(true)} className={`tap phone-head flex min-h-14 min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border px-1.5 py-1 ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`} data-testid="hide-eye">
        {on ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
        <BtnText k={on ? 'hide.short.on' : 'hide.short.off'} />
      </button>
      <Sheet open={menu} onClose={() => setMenu(false)} title="hide.title">
        <div className="flex flex-col gap-2" data-testid="hide-menu">
          <span className="flex items-center gap-1"><BiLabel text="hide.hint" size="sm" tone="text-muted" /><Help term="hide" size="sm" /></span>
          {mine.map((a) => <div key={a}>{row(a, areas.includes(a), () => toggle(a), `hide-${a}`)}</div>)}
          {row('asking', asking, () => apply(areas, !asking), 'hide-asking')}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <BiButton text="hide.all" icon={<EyeOff size={20} />} variant="secondary" size="md" full onClick={() => apply([...mine], true)} data-testid="hide-all" />
            <BiButton text="hide.none" icon={<Eye size={20} />} variant="secondary" size="md" full onClick={() => apply([], false)} data-testid="hide-none" />
          </div>
          <BiLabel text="hide.note" size="sm" tone="text-muted" />
          <BiButton text="common.done" full onClick={() => setMenu(false)} data-testid="hide-done" />
        </div>
      </Sheet>
    </>
  )
}
