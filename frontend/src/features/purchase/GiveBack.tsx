/** ADR-213 (shopkeepers 2026-12-30): on a new purchase from a dealer, the shop may hand back a phone
 *  it bought from that same dealer and still has. It goes back as a return of that purchase line
 *  (less the cutting the dealer keeps), in the same transaction as the new bill — the server does
 *  the posting; this block only lists his phones (`/returns/candidates`) and works out the words. */

import { Check, Undo2 } from 'lucide-react'
import { BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { KV } from '@/components/ui'
import { useGet } from '@/lib/queries'
import type { Party } from '@/lib/types'

export interface BoughtPhone { line_id: string; doc_id: string; doc_no: string; date: string; device_id: string | null; label: string | null; imei1: string | null; amount: string }
export interface GiveBackPick { line_id: string; purchase_id: string; amount: number; cut: string }

const n = (v: number | string) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })

/** what the picked phones go back for, all together */
export const giveBackValue = (picks: GiveBackPick[]) => picks.reduce((s, x) => s + Math.max(0, x.amount - Math.min(x.amount, Math.max(0, Number(x.cut || 0)))), 0)
export const giveBackBody = (picks: GiveBackPick[]) => picks.map((x) => ({ purchase_id: x.purchase_id, line_id: x.line_id, cut: Math.min(x.amount, Math.max(0, Number(x.cut || 0))) }))

export default function GiveBack({ party, value, onChange, total }: { party: Party; value: GiveBackPick[]; onChange: (v: GiveBackPick[]) => void; total: number }) {
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  const { data } = useGet<BoughtPhone[]>(['returns', 'candidates', 'bought', party.id], `/api/v1/returns/candidates?mode=purchase&party_id=${party.id}`)
  const phones = (data ?? []).filter((x) => x.device_id)
  if (!phones.length) return null
  const on = (id: string) => value.find((x) => x.line_id === id)
  const toggle = (x: BoughtPhone) => onChange(on(x.line_id) ? value.filter((y) => y.line_id !== x.line_id) : [...value, { line_id: x.line_id, purchase_id: x.doc_id, amount: Number(x.amount), cut: '' }])
  const back = giveBackValue(value)
  return (
    <div className="flex flex-col gap-2 rounded-3xl border border-line bg-surface p-3" data-testid="give-back">
      <span className="flex items-center gap-1"><span className={`font-bold text-ink ${ur ? cls('sm') : 'text-sm'}`}>{pick('gback.title').replace('{{name}}', party.name)}</span><Help term="purchase.giveBack" size="sm" /></span>
      <BiLabel text="gback.hint" size="sm" tone="text-muted" />
      {phones.map((x) => {
        const p = on(x.line_id)
        return (
          <div key={x.line_id} className={`flex flex-col gap-2 rounded-2xl border-2 p-2 ${p ? 'border-ink' : 'border-line'}`}>
            <button type="button" aria-pressed={!!p} onClick={() => toggle(x)} className="tap flex items-center gap-3 text-start" data-testid="give-back-phone">
              <span className={`well h-9 w-9 shrink-0 ${p ? 'bg-ink text-ground' : 'bg-ground text-muted'}`}>{p ? <Check size={18} /> : <Undo2 size={18} />}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-bold text-ink">{x.label ?? '—'}</span>
                <span className={`text-muted ${small}`} dir="ltr">{x.imei1} · {x.doc_no} · {x.date}</span>
              </span>
              <span className="num shrink-0 text-sm font-bold" dir="ltr">{n(x.amount)}</span>
            </button>
            {p ? (
              <BiInput label="gback.cut" help={<Help term="purchase.giveBackCut" size="sm" />} type="number" inputMode="numeric" min={0} max={p.amount} value={p.cut} placeholder="0" onChange={(e) => onChange(value.map((y) => (y.line_id === x.line_id ? { ...y, cut: e.target.value } : y)))} className="num" data-testid="give-back-cut" />
            ) : null}
          </div>
        )
      })}
      {value.length ? (
        <div className="flex flex-col gap-1 rounded-2xl bg-ground p-3" data-testid="give-back-sum">
          <KV k="gback.backFor" help="purchase.giveBack" v={<span className="num font-bold" dir="ltr" data-testid="give-back-for">{n(back)}</span>} />
          <KV k={total >= back ? 'gback.left' : 'gback.heOwes'} help="purchase.giveBack" v={<span className="num font-bold" dir="ltr" data-testid="give-back-left">{n(Math.abs(total - back))}</span>} />
          <BiLabel text="gback.khata" size="sm" tone="text-muted" />
        </div>
      ) : null}
    </div>
  )
}
