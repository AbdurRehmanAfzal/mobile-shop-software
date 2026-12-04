/** Old stock entries (shopkeepers 2026-12-04, ADR-168): everything that was entered as old stock —
 *  units in the shop before the software, with no bill — on a screen of its own. A shopkeeper who
 *  typed a wrong cost could not correct it and found the entry neither in the invoices nor anywhere
 *  as a list. Every figure is the server's (`GET /devices/opening-stock/entries`) and a filter asks
 *  the server; a row only hands over to the unit's own page (details, cost, delete). */

import { Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import DownloadButton from '@/components/DownloadButton'
import Help from '@/components/Help'
import { BtnText, Chip, Empty, Loading, MoneyText, PageHeader, SearchBox } from '@/components/ui'
import { useCan } from '@/lib/auth'
import { useTrade } from '@/lib/modules'
import { useGet } from '@/lib/queries'
import { StockTabs } from './StockHub'

type M = string | null
type State = 'held' | 'sold' | 'left' | 'removed'
interface Row {
  device_id: string; name: string; category: string; imei1: string | null; serial: string | null; barcode: string | null
  state: State; date: string; entered_by: string | null; cost_entered: M; cost_now: M; corrected: boolean
  can_fix_cost: boolean; can_remove: boolean
}
interface Data {
  rows: Row[]; more: number
  totals: { entries: number; held: number; sold: number; left: number; removed: number; corrected: number; cost: M; cost_held: M }
}

const STATES: State[] = ['held', 'sold', 'left', 'removed']
const TONE: Record<State, 'ok' | 'muted' | 'warn' | 'bad'> = { held: 'ok', sold: 'muted', left: 'warn', removed: 'bad' }

function Pick<T extends string>({ value, options, onChange, label, testid }: { value: T | ''; options: [T | '', string][]; onChange: (v: T | '') => void; label: string; testid: string }) {
  const { pick, ur, cls } = useLang()
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={pick(label)} data-testid={testid}>
      {options.map(([v, text]) => (
        <button key={v || 'all'} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`tap inline-flex min-h-11 items-center rounded-2xl px-3.5 font-bold ${value === v ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`} data-testid={`${testid}-${v || 'all'}`}>
          {pick(text)}
        </button>
      ))}
    </div>
  )
}

function Stat({ label, children, testid }: { label: string; children: React.ReactNode; testid: string }) {
  return (
    <div className="card flex flex-col gap-1" data-testid={testid}>
      <BiLabel text={label} size="sm" tone="text-muted" />
      {children}
    </div>
  )
}

export default function OldStockPage() {
  const { pick } = useLang()
  const nav = useNavigate()
  const cost = useCan('view_cost')
  const trade = useTrade()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<string>('')
  const [state, setState] = useState<State | ''>('')
  const params = new URLSearchParams()
  if (q.trim()) params.set('q', q.trim())
  if (kind) params.set('category', kind)
  if (state) params.set('state', state)
  const qs = params.toString()
  const { data, isLoading } = useGet<Data>(['old-stock', qs], trade.devices ? `/api/v1/devices/opening-stock/entries${qs ? `?${qs}` : ''}` : null)
  const kinds: [string, string][] = [['', 'ostk.kind.all'], ...(trade.mobiles ? [['phone', 'devcat.phone'], ['tablet', 'devcat.tablet'], ['watch', 'devcat.watch']] as [string, string][] : []), ...(trade.laptops ? [['laptop', 'devcat.laptop']] as [string, string][] : [])]
  const t = data?.totals
  const num = (n: number) => <span className="num text-2xl font-extrabold" dir="ltr">{n}</span>

  return (
    <div className="flex flex-col gap-3" data-testid="old-stock">
      <PageHeader
        title="ostk.title"
        help={<Help term="opening" />}
        right={
          <span className="flex items-center gap-2">
            <DownloadButton path={`/api/v1/exports/old-stock-entries${qs ? `?${qs}` : ''}`} name="old-stock-entries" compact />
            {cost ? (
              <button type="button" onClick={() => nav('/stock/opening')} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-ink px-2 py-1 text-ground" data-testid="old-stock-add">
                <Plus size={18} />
                <BtnText k="ostk.add" />
              </button>
            ) : null}
          </span>
        }
      />
      <StockTabs />
      <BiLabel text="ostk.hint" size="sm" tone="text-muted" />

      {t ? (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5" data-testid="old-stock-stats">
          <Stat label="ostk.stat.entries" testid="ostk-entries">{num(t.entries)}</Stat>
          <Stat label="ostk.stat.held" testid="ostk-held">{num(t.held)}</Stat>
          <Stat label="ostk.stat.sold" testid="ostk-sold">{num(t.sold)}</Stat>
          {cost ? <Stat label="ostk.stat.cost" testid="ostk-cost"><MoneyText value={t.cost} tone="ink" size="lg" /></Stat> : null}
          {cost ? <Stat label="ostk.stat.costHeld" testid="ostk-cost-held"><MoneyText value={t.cost_held} tone="ink" size="lg" /></Stat> : null}
        </div>
      ) : null}

      <SearchBox value={q} onChange={setQ} placeholder="ostk.search" />
      {kinds.length > 2 ? <Pick value={kind} options={kinds} onChange={setKind} label="ostk.kind.all" testid="ostk-kind" /> : null}
      <Pick<State> value={state} options={[['', 'ostk.state.all'], ...STATES.map((s) => [s, `ostk.state.${s}`] as [State, string])]} onChange={setState} label="ostk.state.all" testid="ostk-state" />

      {isLoading || !data ? (
        trade.devices ? <Loading /> : <Empty text="ostk.none" />
      ) : !data.rows.length ? (
        <Empty text="ostk.none" />
      ) : (
        <div className="flex flex-col gap-2">
          {data.rows.map((r) => (
            <div key={r.device_id} className="card flex flex-col gap-2" data-testid="ostk-row">
              <Link to={`/stock/${r.device_id}`} className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-bold">{r.name || '—'}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span dir="ltr">{r.imei1 || r.serial || r.barcode}</span>
                    <span>{pick(`devcat.${r.category}`)}</span>
                    <span dir="ltr">{r.date.split('-').reverse().join('-')}</span>
                    {r.entered_by ? <span>{r.entered_by}</span> : null}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Chip text={`ostk.state.${r.state}`} tone={TONE[r.state]} />
                  {cost ? <MoneyText value={r.cost_now} tone="ink" /> : null}
                </span>
              </Link>
              {cost && r.corrected ? (
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted" data-testid="ostk-corrected">
                  <BiLabel text="ostk.costWas" size="sm" tone="text-muted" />
                  <span className="num line-through" dir="ltr"><MoneyText value={r.cost_entered} tone="muted" size="sm" /></span>
                </span>
              ) : null}
              {r.state !== 'removed' ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => nav(`/stock/${r.device_id}?edit=1`)} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-line bg-surface px-3 text-sm font-bold" data-testid="ostk-edit"><Pencil size={15} />{pick('ostk.act.edit')}</button>
                  {r.can_fix_cost ? <button type="button" onClick={() => nav(`/stock/${r.device_id}?cost=1`)} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-line bg-surface px-3 text-sm font-bold" data-testid="ostk-cost-fix"><Wallet size={15} />{pick('ostk.act.cost')}</button> : null}
                  {r.can_remove ? <button type="button" onClick={() => nav(`/stock/${r.device_id}?delete=1`)} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-line bg-surface px-3 text-sm font-bold text-payable" data-testid="ostk-delete"><Trash2 size={15} />{pick('ostk.act.delete')}</button> : null}
                </div>
              ) : null}
            </div>
          ))}
          {data.more ? <span className="text-sm font-bold text-receivable">{pick('ostk.more').replace('{{n}}', String(data.more))}</span> : null}
        </div>
      )}
    </div>
  )
}
