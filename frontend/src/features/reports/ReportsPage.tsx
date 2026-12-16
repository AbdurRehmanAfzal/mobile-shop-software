/** Profit & reports (owner/manager), docs/11 v2. Four tabs in shop words:
 *  Profit (sale − buying price − expenses = real profit, tax), Best sellers, Estimate (next 7 days,
 *  which phone runs out), Old stock. One date-range row drives Profit and Best sellers. */

import DownloadButton from '@/components/DownloadButton'
import BooksTab from './BooksTab'
import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { Empty, Loading, PageHeader } from '@/components/ui'
import {clampRange, isoDay, withCur } from '@/lib/format'
import { useGet } from '@/lib/queries'

interface Pnl { gross_sales: string; discounts: string; sales_returns: string; net_sales: string; operating_expenses: string; operating_profit: string; sales: string; cogs: string; gross_profit: string; repair_income: string; other_income: string; expenses: Record<string, string>; total_expenses: string; net_profit: string; owner_drawing: string; tax_collected: string }
interface Top { name: string; kind: 'device' | 'misc'; qty: number; amount: string; profit: string | null }
interface Forecast {
  next_7_days: { date: string; expected: string }[]; next_7_total: string; last_7_days: string; previous_7_days: string
  models: { model_id: string; name: string; sold_30_days: number; in_stock: number; days_left: number | null; advice: 'buy_more' | 'ok' | 'slow' }[]
}
interface Age { bucket: string; count: number; value: string | null }
interface Cat { key: string; name: string; name_ur: string | null }
type Tab = 'profit' | 'top' | 'estimate' | 'old' | 'prices' | 'types' | 'books'
interface TypeRow { category: string; count: number; cost: string | null; retail: string; used: number; lock_unchecked: number; lock_failed: number; non_pta: number; slow_60d: number }
interface PriceRow { kind: 'asking_changed' | 'below_asking'; at: string; device_id: string; label: string; imei1: string; old_asking: string | null; new_asking: string | null; sold_price: string | null; diff: string | null; user_name: string | null; approved_by: string | null; reason: string | null; source: string; invoice_no: string | null; profit: string | null }
interface PriceReport { rows: PriceRow[]; by_user: { user_name: string; asking_changed: number; below_asking: number; under_by: string }[] }
type Range = 'today' | 'yesterday' | 'last7' | 'month' | 'custom'

const n = (v: string | number | null | undefined) => Math.abs(Number(v ?? 0)).toLocaleString('en-US', { maximumFractionDigits: 0 })
/** a figure that can be a loss: "− 2,100" when below zero (owner 2026-11-05 — a loss never shows as a profit) */
const signed = (v: string | number | null | undefined) => (Number(v ?? 0) < 0 ? `− ${n(v)}` : n(v))
/** "− 800" for money taken off; plain "0" when nothing was */
const minus = (v: string | number) => (Number(v) ? `− ${n(v)}` : '0')
const monthStart = () => { const d = new Date(); return isoDay(1 - d.getDate()) }
/** the "?" beside the tab row explains the tab that is open (docs/33) */
const TAB_HELP: { key: Tab; help: string }[] = [
  { key: 'profit', help: 'report.tab.profit' },
  { key: 'top', help: 'report.tab.top' },
  { key: 'estimate', help: 'report.tab.estimate' },
  { key: 'old', help: 'report.tab.old' },
  { key: 'types', help: 'report.tab.types' },
  { key: 'prices', help: 'report.tab.prices' },
  { key: 'books', help: 'report.tab.books' },
]
/** a small tile label with its "?" (stock by type) */
function TileLabel({ text, help }: { text: string; help: string }) {
  const { pick, ur, cls } = useLang()
  return <span className={`flex items-center gap-0.5 text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick(text)}<Help term={help} size="sm" /></span>
}

export default function ReportsPage() {
  const { pick, ur, cls } = useLang()
  const [tab, setTab] = useState<Tab>(() => { const t = new URLSearchParams(window.location.search).get('tab'); return (['profit', 'top', 'estimate', 'old', 'prices', 'types', 'books'] as const).includes(t as Tab) ? (t as Tab) : 'profit' })
  const [range, setRange] = useState<Range>('month')
  const [custom, setCustom] = useState({ from: monthStart(), to: isoDay(0) })
  const [from, to] =
    range === 'today' ? [isoDay(0), isoDay(0)]
    : range === 'yesterday' ? [isoDay(-1), isoDay(-1)]
    : range === 'last7' ? [isoDay(-6), isoDay(0)]
    : range === 'month' ? [monthStart(), isoDay(0)]
    : [custom.from, custom.to]
  const qs = `?date_from=${from}&date_to=${to}`
  const { data: pnl } = useGet<Pnl>(['r-pnl', from, to], tab === 'profit' ? `/api/v1/reports/profit-loss${qs}` : null)
  const { data: top } = useGet<Top[]>(['r-top', from, to], tab === 'top' ? `/api/v1/reports/top-sellers${qs}` : null)
  const { data: fc } = useGet<Forecast>(['r-forecast'], tab === 'estimate' ? '/api/v1/reports/forecast' : null)
  const { data: age } = useGet<Age[]>(['r-age'], tab === 'old' ? '/api/v1/reports/stock-ageing' : null)
  const { data: types } = useGet<{ types: TypeRow[]; total: { count: number; cost: string | null; retail: string } }>(['r-types'], tab === 'types' ? '/api/v1/reports/stock-by-type' : null)
  const { data: prices } = useGet<PriceReport>(['r-prices', from, to], tab === 'prices' ? `/api/v1/reports/price-changes${qs}` : null)
  const { data: cats } = useGet<Cat[]>(['exp-cats'], '/api/v1/expenses/categories')
  const catName = (k: string) => { const c = cats?.find((x) => x.key === k); return c ? (ur && c.name_ur ? c.name_ur : c.name) : k }
  const small = ur ? cls('sm') : 'text-sm font-semibold'
  const chip = (on: boolean) => `tap h-10 shrink-0 rounded-full border px-3.5 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`
  const net = Number(pnl?.net_profit ?? 0)

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="counter.reportTitle"
        help={<Help term="more.tile.reports" />}
        right={tab === 'prices' || tab === 'types' || tab === 'books' ? null : (
          <DownloadButton
            path={tab === 'profit' ? `/api/v1/exports/profit-loss${qs}` : tab === 'top' ? `/api/v1/exports/top-sellers${qs}` : tab === 'estimate' ? '/api/v1/exports/forecast' : '/api/v1/exports/stock-ageing'}
            name={{ profit: 'profit-loss', top: 'best-sellers', estimate: 'estimate', old: 'old-stock', prices: 'prices', types: 'stock-by-type', books: 'balance-sheet' }[tab]}
          />
        )}
      />
      {/* ADR-111: back to the list of every report */}
      <Link to="/reports" className="tap inline-flex min-h-10 w-fit items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-bold print:hidden" data-testid="to-all-reports">{pick('hub.all')}</Link>
      <Link to="/audit" className="card tap flex items-center gap-3 print:hidden" data-testid="to-audit">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-ground"><BarChart3 size={20} /></span>
        <span className="flex min-w-0 flex-1 flex-col"><BiLabel text="audit.title" size="md" bold /><BiLabel text="audit.hint" size="sm" tone="text-muted" /></span>
        <Help term="audit" size="sm" />
      </Link>
      <div className="print:hidden flex items-center gap-1">
        <div className="min-w-0 flex-1"><BiSegmented<Tab> value={tab} onChange={setTab} options={[{ value: 'profit', text: 'counter.tabProfit' }, { value: 'top', text: 'counter.tabTop' }, { value: 'estimate', text: 'counter.tabEstimate' }, { value: 'old', text: 'counter.tabOld' }, { value: 'types', text: 'devx.typesTab' }, { value: 'prices', text: 'prices.tab' }, { value: 'books', text: 'books.tab' }]} /></div>
        <Help term={TAB_HELP.find((t) => t.key === tab)!.help} size="sm" />
      </div>

      {tab === 'profit' || tab === 'top' || tab === 'prices' ? (
        <div className="print:hidden flex flex-col gap-2">
          <div className="pills -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
            <Help term="common.period" size="sm" />
            {(['today', 'yesterday', 'last7', 'month', 'custom'] as const).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)} className={chip(range === r)}>
                {pick({ today: 'counter.today', yesterday: 'counter.yesterday', last7: 'counter.last7', month: 'counter.thisMonth', custom: 'counter.fromTo' }[r])}
              </button>
            ))}
          </div>
          {range === 'custom' ? (
            <div className="grid grid-cols-2 gap-2">
              <input type="date" aria-label="from" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom(clampRange(e.target.value, custom.to, 'from'))} className="h-12 rounded-2xl border border-line bg-surface px-3 font-bold" dir="ltr" />
              <input type="date" aria-label="to" value={custom.to} min={custom.from} max={isoDay(0)} onChange={(e) => e.target.value && setCustom(clampRange(custom.from, e.target.value, 'to'))} className="h-12 rounded-2xl border border-line bg-surface px-3 font-bold" dir="ltr" />
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'profit' ? (
        !pnl ? <Loading /> : (
          <>
            <section className={`flex flex-col gap-1 rounded-3xl px-5 py-4 ${net >= 0 ? 'bg-sell text-sell-fg' : 'bg-expense text-expense-fg'}`}>
              <div className="flex items-center gap-1"><BiLabel text={net >= 0 ? 'counter.netProfit' : 'counter.netLoss'} size="md" bold tone="text-current" /><span className="[&_button]:text-current"><Help term="profit" /></span></div>
              <span className="num text-[34px] leading-tight" dir="ltr">{withCur(n(net))}</span>
            </section>
            <div className="card flex flex-col p-0">
              {Number(pnl.discounts) || Number(pnl.sales_returns) ? (
                <>
                  <Line label="counter.grossSales" value={n(pnl.gross_sales)} help="report.grossSales" />
                  {Number(pnl.discounts) ? <Line label="counter.discounts" value={minus(pnl.discounts)} muted help="report.discounts" /> : null}
                  {Number(pnl.sales_returns) ? <Line label="counter.salesReturns" value={minus(pnl.sales_returns)} muted help="report.salesReturns" /> : null}
                  <Line label="counter.netSales" value={n(pnl.net_sales)} help="report.netSales" />
                </>
              ) : (
                <Line label="counter.sold" value={n(pnl.sales)} help="report.netSales" />
              )}
              <Line label="counter.cogs" value={minus(pnl.cogs)} muted help="report.cogs" />
              <Line label="counter.grossProfit" value={signed(pnl.gross_profit)} strong help="report.grossProfit" />
              {Object.entries(pnl.expenses).map(([k, v]) => <Line key={k} label={{ en: catName(k), ur: catName(k) }} value={minus(v)} muted />)}
              {Number(pnl.total_expenses) ? <Line label="counter.operatingProfit" value={signed(pnl.operating_profit)} help="report.operatingProfit" /> : null}
              {Number(pnl.repair_income) + Number(pnl.other_income) ? <Line label="counter.otherIncome" value={`+ ${n(Number(pnl.repair_income) + Number(pnl.other_income))}`} help="report.otherIncome" /> : null}
              <Line label={net >= 0 ? 'counter.netProfit' : 'counter.netLoss'} value={n(net)} strong help="report.netProfit" />
            </div>
            <div className="card flex flex-col p-0">
              <Line label="counter.taxCollected" value={n(pnl.tax_collected)} help="report.taxCollected" />
              {Number(pnl.owner_drawing) ? <Line label="counter.ownerTook" value={n(pnl.owner_drawing)} muted help="report.ownerTook" /> : null}
            </div>
            <span className="mt-2 flex items-center gap-1"><BiLabel text="counter.lists" size="md" bold /><Help term="report.lists" size="sm" /></span>
            <div className="card divide-y divide-line p-0">
              {(['sales', 'purchases', 'expenses'] as const).map((k) => (
                <div key={k} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
                  <span className={ur ? cls('md') : 'text-[15px] font-semibold'}>{pick(`export.${k}`)}</span>
                  <DownloadButton path={`/api/v1/exports/${k}${qs}`} name={k} />
                </div>
              ))}
            </div>
          </>
        )
      ) : null}

      {tab === 'top' ? (
        !top ? <Loading /> : !top.length ? <Empty text="counter.noData" /> : (
          <div className="card divide-y divide-line p-0">
            {top.map((t, i) => (
              <div key={t.name + i} className="flex items-center gap-3 px-4 py-3">
                <span className={`well h-10 w-10 shrink-0 text-sm font-extrabold ${t.kind === 'device' ? 'bg-stockt text-stockt-fg' : 'bg-sell text-sell-fg'}`}>{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-extrabold">{t.name}</span>
                  <span className={`text-muted ${small}`}><span className="num">{t.qty}</span> {pick('counter.soldQty')} · <span className="num" dir="ltr">{n(t.amount)}</span></span>
                </span>
                {t.profit !== null ? <span className={`num text-base ${Number(t.profit) < 0 ? 'text-payable' : 'text-emerald'}`} dir="ltr">{Number(t.profit) < 0 ? signed(t.profit) : `+${n(t.profit)}`}</span> : null}
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === 'estimate' ? (
        !fc ? <Loading /> : (
          <>
            <section className="flex flex-col gap-1 rounded-3xl bg-buy px-5 py-4 text-buy-fg">
              <span className="flex items-center gap-1 [&_button]:text-current"><BiLabel text="counter.next7" size="md" bold tone="text-current" /><Help term="report.next7" size="sm" /></span>
              <span className="num text-[30px] leading-tight" dir="ltr">{withCur(n(fc.next_7_total))}</span>
              <span className={small}>{pick('counter.lastWeek')}: <span className="num" dir="ltr">{n(fc.last_7_days)}</span> · {pick('counter.prevWeek')}: <span className="num" dir="ltr">{n(fc.previous_7_days)}</span></span>
            </section>
            <div className="card divide-y divide-line p-0">
              {fc.next_7_days.map((d) => (
                <div key={d.date} className="flex items-center justify-between px-4 py-2">
                  <span className={small}>{new Date(`${d.date}T12:00:00`).toLocaleDateString(ur ? 'ur-PK' : 'en-GB', { weekday: 'long' })}</span>
                  <span className="num" dir="ltr">{n(d.expected)}</span>
                </div>
              ))}
            </div>
            <BiLabel text="counter.estimateNote" size="sm" tone="text-muted" />
            <span className="mt-2 flex items-center gap-1"><BiLabel text="counter.runOut" size="md" bold /><Help term="report.runOut" size="sm" /></span>
            {!fc.models.length ? <Empty text="counter.noData" /> : (
              <div className="card divide-y divide-line p-0">
                {fc.models.map((m) => (
                  <div key={m.model_id} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-extrabold">{m.name}</span>
                      <span className={`text-muted ${small}`}>
                        <span className="num">{m.sold_30_days}</span> {pick('counter.sold30')} · <span className="num">{m.in_stock}</span> {pick('counter.inStockN')}
                        {m.days_left !== null ? <> · <span className="num">{m.days_left}</span> {pick('counter.daysLeft')}</> : null}
                      </span>
                    </span>
                    <span className={`rounded-full px-2.5 py-1 font-bold ${m.advice === 'buy_more' ? 'bg-buy text-buy-fg' : m.advice === 'slow' ? 'bg-expense text-expense-fg' : 'bg-ground text-muted'} ${ur ? cls('sm') : 'text-xs'}`}>
                      {pick(`counter.advice.${m.advice}`)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )
      ) : null}

      {tab === 'types' ? (
        !types ? <Loading /> : (
          <div className="flex flex-col gap-3" data-testid="r-types">
            {types.types.map((r) => (
              <section key={r.category} className="card flex flex-col gap-2">
                <div className="flex items-center justify-between"><span className="text-base font-extrabold">{pick(`devcat.${r.category}`)}</span><span className="num text-lg" dir="ltr">{r.count}</span></div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {r.cost != null ? <div className="flex flex-col rounded-xl bg-ground px-3 py-2"><TileLabel text="devx.types.cost" help="report.typeCost" /><span className="num" dir="ltr">{n(r.cost)}</span></div> : null}
                  <div className="flex flex-col rounded-xl bg-ground px-3 py-2"><TileLabel text="devx.types.retail" help="report.typeRetail" /><span className="num" dir="ltr">{n(r.retail)}</span></div>
                  <div className="flex flex-col rounded-xl bg-ground px-3 py-2"><TileLabel text="devx.types.used" help="report.typeUsed" /><span className="num" dir="ltr">{r.used}</span></div>
                  <div className="flex flex-col rounded-xl bg-ground px-3 py-2"><TileLabel text="devx.types.nonPta" help="report.typeNonPta" /><span className="num" dir="ltr">{r.non_pta}</span></div>
                  <div className={`flex flex-col rounded-xl px-3 py-2 ${r.lock_unchecked + r.lock_failed ? 'bg-payable-tint' : 'bg-ground'}`}><span className={`flex items-center gap-0.5 text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick('devx.types.lockUnchecked')} / {pick('devx.types.lockFailed')}<Help term="report.typeLock" size="sm" /></span><span className="num" dir="ltr">{r.lock_unchecked} / {r.lock_failed}</span></div>
                  <div className="flex flex-col rounded-xl bg-ground px-3 py-2"><TileLabel text="devx.types.slow" help="report.typeSlow" /><span className="num" dir="ltr">{r.slow_60d}</span></div>
                </div>
              </section>
            ))}
            <div className={`text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`} dir="ltr">{pick('devx.types.count')}: {types.total.count}{types.total.cost != null ? ` · ${pick('devx.types.cost')}: ${n(types.total.cost)}` : ''} · {pick('devx.types.retail')}: {n(types.total.retail)}</div>
          </div>
        )
      ) : null}

      {tab === 'old' ? (
        !age ? <Loading /> : (
          <div className="grid grid-cols-2 gap-2">
            {age.map((a) => (
              <div key={a.bucket} className={`flex flex-col rounded-3xl p-4 ${a.bucket === '60+' ? 'bg-expense text-expense-fg' : a.bucket === '31-60' ? 'bg-khata text-khata-fg' : 'bg-surface border border-line'}`}>
                <span className={`flex items-center gap-1 [&_button]:text-current ${small}`}><span><span className="num" dir="ltr">{a.bucket}</span> {pick('counter.days')}</span><Help term="report.ageBucket" size="sm" /></span>
                <span className="num text-3xl">{a.count}</span>
                {a.value !== null ? <span className="num text-sm opacity-80" dir="ltr">{withCur(n(a.value))}</span> : null}
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === 'prices' ? (
        !prices ? <Loading /> : (
          <>
            <span className="flex items-start gap-1"><BiLabel text="prices.hint" size="sm" tone="text-muted" /><Help term="report.priceRows" size="sm" /></span>
            {prices.by_user.length ? (
              <div className="card divide-y divide-line p-0">
                {prices.by_user.map((u) => (
                  <div key={u.user_name} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="flex-1 font-bold">{u.user_name}</span>
                    <span className={`text-muted ${small}`}><span className="num">{u.asking_changed}</span> {pick('prices.changes')} · <span className="num">{u.below_asking}</span> {pick('prices.under')}{Number(u.under_by) > 0 ? <> · <span className="num text-payable" dir="ltr">−{n(u.under_by)}</span></> : null}</span>
                  </div>
                ))}
              </div>
            ) : null}
            {!prices.rows.length ? <Empty text="prices.none" /> : (
              <div className="card divide-y divide-line p-0" data-testid="price-rows">
                {prices.rows.map((r, i) => (
                  <div key={i} className="flex flex-col gap-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 flex-col"><span className="truncate font-bold">{r.label} <span className="font-medium text-muted" dir="ltr">· {r.imei1}</span></span><span className={`text-muted ${small}`}>{r.user_name ?? '—'} · <span dir="ltr">{new Date(r.at).toLocaleDateString('en-GB')}</span>{r.invoice_no ? <span dir="ltr"> · {r.invoice_no}</span> : null}</span></span>
                      <span className={`rounded-full px-2.5 py-1 font-bold ${r.kind === 'below_asking' ? 'bg-payable-tint text-payable' : 'bg-receivable-tint text-receivable'} ${ur ? cls('sm') : 'text-xs'}`}>{pick(r.kind === 'below_asking' ? 'prices.underAsking' : r.source === 'checkout' ? 'prices.changedAtSale' : 'prices.changed')}</span>
                    </div>
                    <div className={`flex flex-wrap gap-x-3 ${small}`} dir="auto">
                      {r.kind === 'asking_changed' ? <span className="num" dir="ltr">{n(r.old_asking)} → {n(r.new_asking)}</span> : <span className="num" dir="ltr">{pick('confirm.asking')} {n(r.old_asking)} · {pick('unit.soldFor')} {n(r.sold_price)}</span>}
                      {r.diff ? <span className={`num ${Number(r.diff) < 0 ? 'text-payable' : 'text-emerald-deep'}`} dir="ltr">{Number(r.diff) < 0 ? '−' : '+'}{n(r.diff)}</span> : null}
                      {r.profit != null ? <span className="text-muted">{pick('confirm.profit')} <span className={`num ${Number(r.profit) < 0 ? 'text-payable' : ''}`} dir="ltr">{signed(r.profit)}</span></span> : null}
                      {r.reason ? <span className="text-muted">{r.reason}</span> : null}
                      {r.approved_by ? <span className="text-muted">{pick('unit.approved')}: {r.approved_by}</span> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )
      ) : null}

      {tab === 'books' ? <BooksTab /> : null}
    </div>
  )
}

/** `help`: a key under `help.` for the "?" beside the line's label */
function Line({ label, value, strong, muted, help }: { label: string | { en: string; ur: string }; value: ReactNode; strong?: boolean; muted?: boolean; help?: string }) {
  const { pick, ur, cls } = useLang()
  return (
    <div className={`flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-0 ${strong ? 'bg-ground/60' : ''}`}>
      <span className={`flex items-center gap-1 ${ur ? cls('md') : 'text-[15px]'} ${strong ? 'font-bold' : muted ? 'text-muted' : ''}`}>{pick(label)}{help ? <Help term={help} size="sm" /> : null}</span>
      <span className={`num ${strong ? 'text-xl' : 'text-base'} ${muted ? 'text-muted' : ''}`} dir="ltr">{value}</span>
    </div>
  )
}
