/** What to pay for a phone coming in (shopkeepers 2026-12-19, ADR-195): beside the cost box, what
 *  this shop itself paid for the same model in the last year and what it then sold for. Reads only
 *  the shop's own books (`/devices/valuation`), for a login that may see cost; it
 *  fills nothing in unless tapped. */

import { Scale } from 'lucide-react'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { fmtDate } from '@/components/ui'
import { useCan } from '@/lib/auth'
import { useGet } from '@/lib/queries'

type M = string | null
interface Guide {
  days: number; same_storage: boolean
  bought: { count: number; low: M; high: M; avg: M; last: M; last_date: string | null }
  sold: { count: number; avg: M; last: M; last_date: string | null }
}
const n = (v: string | number | null | undefined) => Number(v ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })

export default function BuyGuide({ modelId, storageId, used, onUse }: { modelId: string | null | undefined; storageId?: string | null; used: boolean; onUse?: (price: number) => void }) {
  const { pick, ur, cls } = useLang()
  const canCost = useCan('view_cost')
  const q = new URLSearchParams({ used: String(used) })
  if (modelId) q.set('model_id', modelId)
  if (storageId) q.set('storage_id', storageId)
  const { data } = useGet<Guide>(['buy-guide', q.toString()], canCost && modelId ? `/api/v1/devices/valuation?${q}` : null)
  if (!data || (!data.bought.count && !data.sold.count)) return null
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  const lines: string[] = []
  if (data.bought.count) lines.push(pick('tguide.bought').replace('{{n}}', String(data.bought.count)).replace('{{a}}', n(data.bought.low)).replace('{{b}}', n(data.bought.high)))
  if (data.bought.last) lines.push(pick('tguide.last').replace('{{p}}', n(data.bought.last)).replace('{{d}}', fmtDate(data.bought.last_date)))
  if (data.sold.count) lines.push(pick('tguide.sold').replace('{{n}}', String(data.sold.count)).replace('{{p}}', n(data.sold.avg)))
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-ground px-3 py-2.5" data-testid="buy-guide">
      <span className="well mt-0.5 h-9 w-9 shrink-0 rounded-xl bg-surface text-ink"><Scale size={18} /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1"><BiLabel text={data.same_storage ? 'tguide.titleExact' : 'tguide.title'} size="sm" bold /><Help term="tguide.page" size="sm" /></span>
        {lines.map((l) => <span key={l} className={`text-ink ${small}`} dir="auto">{l}</span>)}
      </span>
      {data.bought.avg && onUse ? (
        <button type="button" onClick={() => onUse(Number(data.bought.avg))} className={`tap shrink-0 rounded-full border border-line bg-surface px-3 py-2 font-bold text-ink ${ur ? cls('sm') : 'text-sm'}`} data-testid="buy-guide-use">
          {pick('tguide.use').replace('{{p}}', n(data.bought.avg))}
        </button>
      ) : null}
    </div>
  )
}
