/** The two return lists (shopkeepers 2026-12-02, ADR-160): what came back from buyers
 *  (`/returns/sale`) and what went back to sellers (`/returns/purchase`), each on its own. Dates,
 *  a search, dealers / customers, one person, a brand, a model; the money of the list; the same
 *  returns by brand and model and by person with the balance now; and the list as a file — whole,
 *  or as filtered. Every figure is the server's (`GET /returns/ledger`); a filter asks the server
 *  and the download is the server's file. */

import { BookOpen, FileText, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import DownloadButton from '@/components/DownloadButton'
import Help from '@/components/Help'
import ListView, { amt, RowBtn, type Col } from '@/components/ListView'
import ReturnSlip from '@/components/ReturnSlip'
import { BalanceLabel, Chip, Empty, MoneyText, PageHeader, Pending, SearchBox, fmtDate } from '@/components/ui'
import PeriodPicker, { periodOf, periodQuery, type Period } from '@/features/counter/PeriodPicker'
import { useCan } from '@/lib/auth'
import { withCur } from '@/lib/format'
import { useGet } from '@/lib/queries'

type M = string
type Side = 'sale' | 'purchase'
type Who = 'all' | 'dealer' | 'customer'
type View = 'list' | 'brands' | 'people'
interface Item { device_id: string | null; label: string; imei: string | null; price: M; brand: string | null; model: string | null }
interface Row {
  id: string; no: string; date: string; bill_id: string; bill_no: string; party_id: string; party_name: string | null; party_phone: string | null; party_kind: 'dealer' | 'customer'
  amount: M; refund: M; kept: M; to_khata: M; reason_code: string | null; items: Item[]
  profit_undone?: M | null; net?: M | null; profit_left?: M | null
}
interface Totals { count: number; pieces: number; amount: M; refund: M; kept: M; to_khata: M; profit_undone?: M | null; net?: M | null; profit_left?: M | null }
interface BrandGroup { brand: string | null; pieces: number; amount: M; models: { model: string | null; pieces: number; amount: M }[] }
interface Person { party_id: string; name: string | null; phone: string | null; kind: 'dealer' | 'customer'; count: number; pieces: number; amount: M; refund: M; kept: M; to_khata: M; balance: M | null; profit_left?: M | null }
interface Ledger {
  side: Side; show_cost: boolean; totals: Totals; by_brand: BrandGroup[]; by_party: Person[]; rows: Row[]
  options: { brands: string[]; models: { brand: string | null; model: string }[]; parties: { id: string; name: string; kind: string }[] }
}

const rs = (v: M | number | null | undefined) => withCur(Number(v ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 }))

export default function ReturnsLedger({ side }: { side: Side }) {
  const nav = useNavigate()
  const { pick, ur, cls } = useLang()
  const cost = useCan('view_cost')
  const [period, setPeriod] = useState<Period>(periodOf('month'))
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  const [who, setWho] = useState<Who>('all')
  const [party, setParty] = useState('')
  const [brand, setBrand] = useState('')
  const [model, setModel] = useState('')
  const [view, setView] = useState<View>('list')
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 250)
    return () => clearTimeout(t)
  }, [typed])

  const params = new URLSearchParams({ side, who, ...(party ? { party_id: party } : {}), ...(brand ? { brand } : {}), ...(model ? { model } : {}), ...(q ? { q } : {}) }).toString()
  const qs = `${periodQuery(period)}&${params}`
  const { data: d, error, refetch } = useGet<Ledger>(['returns', 'ledger', qs], `/api/v1/returns/ledger?${qs}`)
  const sale = side === 'sale'
  const filtered = who !== 'all' || !!party || !!brand || !!model || !!q
  const clear = () => { setTyped(''); setQ(''); setWho('all'); setParty(''); setBrand(''); setModel('') }
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  const pill = (on: boolean) => `tap min-h-10 rounded-full border-2 px-3.5 ${ur ? cls('sm') : 'text-sm font-bold'} ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`
  const select = `tap h-11 min-w-0 rounded-xl border border-line bg-surface px-3 text-ink ${ur ? cls('sm') : 'text-sm font-semibold'}`
  const tile = (k: string, v: ReactNode, tone = '') => (
    <div className="flex min-w-0 flex-col rounded-2xl bg-surface px-3 py-2.5 shadow-sm ring-1 ring-line">
      <span className={`text-muted ${ur ? cls('sm') : 'text-[11px] font-semibold'}`}>{pick(k)}</span>
      <span className={`num truncate text-lg font-extrabold leading-tight ${tone}`} dir="ltr">{v}</span>
    </div>
  )
  const models = d?.options.models.filter((m) => !brand || (m.brand ?? '').toLowerCase() === brand.toLowerCase()) ?? []
  const t = d?.totals
  const billOf = (r: Row) => (sale ? `/sales/${r.bill_id}` : `/purchases/${r.bill_id}`)
  const cols: Col<Row>[] = [
    { key: 'what', label: 'lv.c.what', get: (r) => r.items.map((i) => i.label).join(', ') },
    { key: 'person', label: 'lv.c.person', get: (r) => r.party_name },
    { key: 'date', label: 'lv.c.date', get: (r) => r.date, date: true },
    { key: 'no', label: 'lv.c.number', get: (r) => r.no, ltr: true },
    { key: 'bill', label: 'lv.c.bill', get: (r) => r.bill_no, ltr: true },
    { key: 'amount', label: 'lv.c.amount', get: (r) => amt(r.amount), money: true },
    { key: 'refund', label: sale ? 'ret.t.refund' : 'ret.t.refundGot', get: (r) => amt(r.refund), money: true },
    { key: 'kept', label: 'counter.cut', get: (r) => amt(r.kept), money: true },
    { key: 'khata', label: 'ret.t.toKhata', get: (r) => amt(r.to_khata), money: true },
    // owner 2026-12-31: the shop's profit on the pieces now (sale + return), and its two parts
    { key: 'profit', label: 'lv.c.profitNow', get: (r) => (r.profit_left == null ? null : Number(r.profit_left)), money: 'signed', auto: true },
    { key: 'pback', label: 'ret.t.undone', get: (r) => (r.profit_undone == null ? null : Number(r.profit_undone)), money: true, auto: true, off: true },
    { key: 'pnet', label: 'ret.t.net', get: (r) => (r.net == null ? null : Number(r.net)), money: 'signed', auto: true, off: true },
    { key: 'why', label: 'lv.c.why', get: (r) => pick(`ret.reason.${r.reason_code ?? 'none'}`) },
    { key: 'imei', label: 'lv.c.imei', get: (r) => r.items.map((i) => i.imei).filter(Boolean).join(', '), ltr: true, off: true },
    { key: 'kind', label: 'lv.c.kind', get: (r) => pick(`ret.hub.kind.${r.party_kind}`), off: true },
    { key: 'phone', label: 'lv.c.phone', get: (r) => r.party_phone, ltr: true, off: true },
  ]
  const peopleCols: Col<Person>[] = [
    { key: 'name', label: 'lv.c.name', get: (p) => p.name },
    { key: 'kind', label: 'lv.c.kind', get: (p) => pick(`ret.hub.kind.${p.kind}`) },
    { key: 'phone', label: 'lv.c.phone', get: (p) => p.phone, ltr: true },
    { key: 'count', label: 'ret.t.count', get: (p) => p.count, num: true },
    { key: 'pieces', label: 'lv.c.pieces', get: (p) => p.pieces, num: true },
    { key: 'amount', label: 'lv.c.amount', get: (p) => amt(p.amount), money: true },
    { key: 'refund', label: sale ? 'ret.t.refund' : 'ret.t.refundGot', get: (p) => amt(p.refund), money: true },
    { key: 'kept', label: 'counter.cut', get: (p) => amt(p.kept), money: true },
    { key: 'khata', label: 'ret.t.toKhata', get: (p) => amt(p.to_khata), money: true },
    { key: 'profit', label: 'lv.c.profitNow', get: (p) => (p.profit_left == null ? null : Number(p.profit_left)), money: 'signed', auto: true },
    { key: 'get', label: 'lv.c.toGet', get: (p) => (Number(p.balance ?? 0) > 0 ? Number(p.balance) : null), money: 'get', auto: true },
    { key: 'give', label: 'lv.c.toGive', get: (p) => (Number(p.balance ?? 0) < 0 ? -Number(p.balance) : null), money: 'give', auto: true },
  ]

  return (
    <div className="flex flex-col gap-3" data-testid="returns-ledger">
      <PageHeader title={`retl.title.${side}`} help={<Help term="retl.page" />} right={<DownloadButton path={`/api/v1/returns/ledger/sheet?${qs}`} name={`${side}-returns-${period.from}-${period.to}`} />} />

      {/* the two lists stay apart; the other one is a tap away (the bought side shows cost) */}
      {cost ? (
        <div className="grid grid-cols-2 gap-2" role="tablist">
          {(['sale', 'purchase'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => side !== k && nav(`/returns/${k}`)} data-testid={`retl-side-${k}`} className={`tap flex min-h-12 items-center justify-center rounded-2xl border-2 px-2 text-center ${ur ? cls('md') : 'text-[15px] font-bold'} ${side === k ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`}>{pick(`retl.title.${k}`)}</button>
          ))}
        </div>
      ) : null}

      <PeriodPicker value={period} onChange={setPeriod} size="sm" />
      <section className="card flex flex-col gap-2" data-testid="retl-filters">
        <SearchBox value={typed} onChange={setTyped} placeholder="retl.search" scan />
        <div className="pills flex flex-wrap gap-1.5">
          {(['all', 'dealer', 'customer'] as const).map((w) => <button key={w} type="button" aria-pressed={who === w} onClick={() => setWho(w)} className={pill(who === w)} data-testid={`retl-who-${w}`}>{pick(`ret.hub.who.${w}`)}</button>)}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select aria-label={pick('retl.f.person')} value={party} onChange={(e) => setParty(e.target.value)} className={select} data-testid="retl-party">
            <option value="">{pick('retl.f.person')}</option>
            {d?.options.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select aria-label={pick('retl.f.brand')} value={brand} onChange={(e) => { setBrand(e.target.value); setModel('') }} className={select} data-testid="retl-brand">
            <option value="">{pick('retl.f.brand')}</option>
            {d?.options.brands.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <select aria-label={pick('retl.f.model')} value={model} onChange={(e) => setModel(e.target.value)} className={select} data-testid="retl-model">
            <option value="">{pick('retl.f.model')}</option>
            {models.map((m) => <option key={`${m.brand}|${m.model}`} value={m.model}>{m.model}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`text-muted ${small}`}>{pick(filtered ? 'retl.fileFiltered' : 'retl.fileAll')}</span>
          {filtered ? <button type="button" onClick={clear} className={`tap flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-ink ${small}`} data-testid="retl-clear"><X size={14} />{pick('retl.clear')}</button> : null}
        </div>
      </section>

      {!d || !t ? <Pending error={error} retry={refetch} /> : (
        <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-6" data-testid="retl-tiles">
            {tile('ret.t.count', t.count)}
            {tile('retl.pieces', t.pieces)}
            {tile('ret.t.amount', rs(t.amount))}
            {tile(sale ? 'ret.t.refund' : 'ret.t.refundGot', rs(t.refund))}
            {tile(sale ? 'ret.t.kept' : 'ret.t.cutLost', rs(t.kept), Number(t.kept) ? (sale ? 'text-in' : 'text-payable') : '')}
            {tile('ret.t.toKhata', rs(t.to_khata))}
            {sale && t.profit_left != null ? tile('ret.t.left', <MoneyText value={t.profit_left} tone="auto" size="md" signed />) : null}
          </div>
          <span className={`rounded-2xl bg-ground px-3 py-2 text-muted ${small}`}>{pick(`retl.khataNote.${side}`)}</span>

          <div className="grid grid-cols-3 gap-2" role="tablist">
            {(['list', 'brands', 'people'] as const).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={pill(view === v)} data-testid={`retl-view-${v}`}>{pick(`retl.view.${v}`)}</button>
            ))}
          </div>

          {!d.rows.length ? <Empty text="ret.none" /> : view === 'list' ? (
            <ListView id="returns" rows={d.rows} cols={cols} rowKey={(r) => r.id} onOpen={(r) => nav(billOf(r))} actions={(r) => <><RowBtn Icon={BookOpen} label="ret.hub.openKhata" onClick={() => nav(`/parties/${r.party_id}`)} /><ReturnSlip id={r.id} /></>}>
            {(sorted) => (
            <div className="flex flex-col gap-2" data-testid="retl-rows">
              {sorted.map((r) => (
                <div key={r.id} className="card flex flex-col gap-2" data-testid="retl-row">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[15px] font-extrabold">{r.items.map((i) => i.label).join(', ')}</span>
                      {r.items.some((i) => i.imei) ? <span className="num text-xs text-muted" dir="ltr">{r.items.map((i) => i.imei).filter(Boolean).join(' · ')}</span> : null}
                    </span>
                    <MoneyText value={r.amount} tone="ink" />
                  </div>
                  <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-muted ${small}`}>
                    <Link to={`/parties/${r.party_id}`} className="font-bold text-ink underline-offset-2 hover:underline">{r.party_name}</Link>
                    <Chip text={`ret.hub.kind.${r.party_kind}`} tone={r.party_kind === 'dealer' ? 'ink' : 'muted'} />
                    <span className="num" dir="ltr">{r.no} · {fmtDate(r.date)}</span>
                    <Chip text={`ret.reason.${r.reason_code ?? 'none'}`} tone={r.reason_code === 'fault' ? 'warn' : 'muted'} />
                  </div>
                  <div className={`grid grid-cols-3 gap-2 rounded-xl bg-ground px-3 py-2 ${small}`}>
                    <span className="flex flex-col"><span className="text-muted">{pick(sale ? 'ret.t.refund' : 'ret.t.refundGot')}</span><span className="num text-sm text-ink" dir="ltr">{rs(r.refund)}</span></span>
                    <span className="flex flex-col"><span className="text-muted">{pick('counter.cut')}</span><span className="num text-sm text-ink" dir="ltr">{rs(r.kept)}</span></span>
                    <span className="flex flex-col"><span className="text-muted">{pick('ret.t.toKhata')}</span><span className="num text-sm text-ink" dir="ltr">{rs(r.to_khata)}</span></span>
                  </div>
                  {r.profit_left != null ? (
                    <div className={`flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 ${small}`} data-testid="retl-row-profit">
                      <span className="flex flex-col"><span className="font-bold text-ink">{pick('ret.t.left')}</span>{r.profit_undone != null ? <span className="text-muted">{pick('ret.t.undone')} <span className="num" dir="ltr">{rs(r.profit_undone)}</span> · {pick('counter.cut')} <span className="num" dir="ltr">{rs(r.kept)}</span></span> : null}</span>
                      <MoneyText value={r.profit_left} tone="auto" size="md" signed />
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link to={billOf(r)} className={`flex w-fit items-center gap-1 font-bold text-emerald-deep underline-offset-2 hover:underline ${small}`}><FileText size={14} /><span dir="ltr">{r.bill_no}</span></Link>
                    <ReturnSlip id={r.id} />
                  </div>
                </div>
              ))}
            </div>
            )}
            </ListView>
          ) : view === 'brands' ? (
            <div className="flex flex-col gap-2" data-testid="retl-brands">
              {d.by_brand.map((b) => (
                <div key={b.brand ?? '-'} className="card flex flex-col gap-1 p-0">
                  <div className="flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1 truncate text-base font-extrabold">{b.brand ?? pick('retl.items')}</span>
                    <span className="num text-sm font-bold" dir="ltr">{b.pieces}</span>
                    <span className="num w-28 text-end text-sm" dir="ltr">{rs(b.amount)}</span>
                  </div>
                  {b.models.map((m) => (
                    <button key={m.model ?? '-'} type="button" onClick={() => { setBrand(b.brand ?? ''); setModel(m.model ?? ''); setView('list') }} className="tap flex items-center gap-3 border-t border-line px-4 py-2.5 text-start" data-testid="retl-model-row">
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{m.model}</span>
                      <span className="num text-sm" dir="ltr">{m.pieces}</span>
                      <span className="num w-28 text-end text-sm text-muted" dir="ltr">{rs(m.amount)}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <ListView id="returns-people" rows={d.by_party} cols={peopleCols} rowKey={(p) => p.party_id} onOpen={(p) => { setParty(p.party_id); setView('list') }} actions={(p) => <RowBtn Icon={BookOpen} label="ret.hub.openKhata" onClick={() => nav(`/parties/${p.party_id}`)} />}>
            {(sorted) => (
            <div className="flex flex-col gap-2" data-testid="retl-people">
              {sorted.map((p) => (
                <div key={p.party_id} className="card flex flex-col gap-2" data-testid="retl-person">
                  <div className="flex items-start justify-between gap-2">
                    <button type="button" onClick={() => { setParty(p.party_id); setView('list') }} className="tap flex min-w-0 flex-col text-start">
                      <span className="truncate text-base font-extrabold">{p.name}</span>
                      <span className={`text-muted ${small}`}>{pick(`ret.hub.kind.${p.kind}`)} · <span className="num" dir="ltr">{p.count}</span> {pick('ret.t.count')} · <span className="num" dir="ltr">{p.pieces}</span> {pick('retl.pieces')}</span>
                    </button>
                    <span className="flex flex-col items-end"><span className={`text-muted ${small}`}>{pick('retl.balanceNow')}</span><BalanceLabel value={p.balance} /></span>
                  </div>
                  <div className={`grid grid-cols-2 gap-2 rounded-xl bg-ground px-3 py-2 sm:grid-cols-4 ${small}`}>
                    <span className="flex flex-col"><span className="text-muted">{pick('ret.t.amount')}</span><span className="num text-sm text-ink" dir="ltr">{rs(p.amount)}</span></span>
                    <span className="flex flex-col"><span className="text-muted">{pick(sale ? 'ret.t.refund' : 'ret.t.refundGot')}</span><span className="num text-sm text-ink" dir="ltr">{rs(p.refund)}</span></span>
                    <span className="flex flex-col"><span className="text-muted">{pick('counter.cut')}</span><span className="num text-sm text-ink" dir="ltr">{rs(p.kept)}</span></span>
                    <span className="flex flex-col"><span className="text-muted">{pick('ret.t.toKhata')}</span><span className="num text-sm text-ink" dir="ltr">{rs(p.to_khata)}</span></span>
                  </div>
                  {p.profit_left != null ? <div className={`flex items-center justify-between gap-2 px-1 ${small}`} data-testid="retl-person-profit"><span className="font-bold text-ink">{pick('ret.t.left')}</span><MoneyText value={p.profit_left} tone="auto" size="sm" signed /></div> : null}
                  <Link to={`/parties/${p.party_id}`} className={`flex w-fit items-center gap-1 font-bold text-emerald-deep underline-offset-2 hover:underline ${small}`}><BookOpen size={14} />{pick('ret.hub.openKhata')}</Link>
                </div>
              ))}
            </div>
            )}
            </ListView>
          )}
          <BiLabel text="retl.wholeNote" size="sm" tone="text-muted" />
        </>
      )}
    </div>
  )
}

export const SaleReturnsPage = () => <ReturnsLedger side="sale" />
export const PurchaseReturnsPage = () => <ReturnsLedger side="purchase" />
