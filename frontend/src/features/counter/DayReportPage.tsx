/** Hisaab for a day or a period: sale, how the money came, udhaar given and received back, expense,
 *  profit, and the list of what was sold. `?from=&to=` (or `?date=`) picks the period; default today. */

import { useTrade } from '@/lib/modules'
import { DayMoney } from '@/features/cash/CashDays'
import DownloadButton from '@/components/DownloadButton'
import { useAuth, useCan } from '@/lib/auth'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import ListView, { amt, type Col } from '@/components/ListView'
import { Empty, Loading, PageHeader } from '@/components/ui'
import {isoDay, withCur } from '@/lib/format'
import { useGet } from '@/lib/queries'
import type { DayItem, DayReport, PaidHow } from '@/lib/types'
import WhyFigure from '@/features/why/WhyFigure'
import PeriodPicker, { periodQuery, type Period } from './PeriodPicker'

const n = (v: string | number | null | undefined) => Math.abs(Number(v ?? 0)).toLocaleString('en-US', { maximumFractionDigits: 0 })
/** a figure that can be a loss: "− 2,100" when below zero (owner 2026-11-05 — a loss never shows as a profit) */
const signed = (v: string | number | null | undefined) => (Number(v ?? 0) < 0 ? `− ${n(v)}` : n(v))

const HOW_TONE: Record<PaidHow, string> = {
  cash: 'bg-ok-tint text-ok',
  bank: 'bg-get-tint text-get',
  easypaisa: 'bg-get-tint text-get',
  jazzcash: 'bg-get-tint text-get',
  udhaar: 'bg-get-tint text-get',
  part: 'bg-warn-tint text-warn',
}

/** the "?" on each came-in / went-out reason (keys from reports/service.py `_IN` / `_OUT`, docs/33) */
const IN_HELP: Record<string, { helpKey: string }> = {
  sales: { helpKey: 'counter.why.sales' },
  udhaar_back: { helpKey: 'counter.why.udhaarBack' },
  repairs: { helpKey: 'counter.why.repairs' },
  owner: { helpKey: 'cashDays.ownerIn' },
  lending: { helpKey: 'counter.why.lendingIn' },
  transfer: { helpKey: 'counter.why.transfer' },
  other: { helpKey: 'counter.why.other' },
}
const OUT_HELP: Record<string, { helpKey: string }> = {
  stock: { helpKey: 'counter.why.stock' },
  returns: { helpKey: 'counter.why.returns' },
  expenses: { helpKey: 'counter.why.expenses' },
  paid_out: { helpKey: 'counter.why.paidOut' },
  lending: { helpKey: 'counter.why.lendingOut' },
  transfer: { helpKey: 'counter.why.transfer' },
  other: { helpKey: 'counter.why.other' },
}

export default function DayReportPage() {
  const { pick, ur, cls } = useLang()
  const trade = useTrade() // ADR-162: no phone counts for a shop without phones
  const [params, setParams] = useSearchParams()
  const role = useAuth((x) => x.me?.user.role)
  const manager = role === 'owner' || role === 'manager'
  const canWhy = [useCan('view_cost'), useCan('reports_all')].every(Boolean) // ADR-178
  const seesCash = useCan('view_cost') && manager // ADR-188
  const one = params.get('date')
  const period: Period = manager ? { from: params.get('from') || one || isoDay(0), to: params.get('to') || one || isoDay(0) } : { from: isoDay(0), to: isoDay(0) }
  const span = period.from === period.to ? period.from : `${period.from}-to-${period.to}`
  const { data, isLoading } = useGet<DayReport>(['day', period.from, period.to], `/api/v1/reports/day?${periodQuery(period)}`)
  const digital = data ? Number(data.received.easypaisa) + Number(data.received.jazzcash) + Number(data.received.bank) : 0
  const nav = useNavigate()
  // what was sold, as a table: the same rows as the cards, a row opens its sale
  const howOf = (it: DayItem) => pick(it.returned ? 'counter.returned' : `counter.how.${it.how}`)
  const soldCols: Col<DayItem>[] = [
    { key: 'item', label: 'lv.c.item', get: (it) => `${it.qty > 1 ? `${it.qty} × ` : ''}${it.name}` },
    { key: 'amount', label: 'lv.c.amount', get: (it) => amt(it.amount), money: true },
    { key: 'method', label: 'lv.c.method', get: howOf },
    { key: 'customer', label: 'lv.c.customer', get: (it) => it.party_name ?? pick('counter.walkIn') },
    { key: 'by', label: 'lv.c.by', get: (it) => it.sold_by },
    { key: 'bill', label: 'lv.c.bill', get: (it) => it.invoice_no, ltr: true, off: true },
  ]

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title={period.from === period.to ? 'counter.dayTitle' : 'counter.hisaab'} help={<Help term="counter.dayReport" />} right={<DownloadButton path={`/api/v1/exports/day?${periodQuery(period)}`} name={`hisaab-${span}`} />} />
      {/* owner 2026-11-13 (ADR-072): a salesman sees today's hisaab only */}
      {manager ? <PeriodPicker value={period} onChange={(p) => setParams({ from: p.from, to: p.to }, { replace: true })} /> : null}
      {isLoading || !data ? <Loading /> : (
        <>
          <section className="flex items-center gap-3 rounded-3xl bg-sell px-5 py-4 text-sell-fg">
            <span className="flex flex-1 flex-col">
              <span className="flex items-center gap-1"><BiLabel text="counter.sold" size="md" bold tone="text-current" /><span className="[&_button]:text-current"><Help term="counter.glance.sales" size="sm" /></span></span>
              {trade.devices ? <span className={ur ? cls('sm') : 'text-sm font-semibold'}><span className="num">{data.phones_sold}</span> {pick('counter.phones')}</span> : null}
            </span>
            <span className="num text-[30px]" dir="ltr">{withCur(n(data.sales_total))}</span>
          </section>

          {/* ADR-188: the cash of that day — there was, came, went, should be — and closing it */}
          {seesCash && period.from === period.to ? <DayMoney date={period.from} /> : null}

          <section className="flex flex-col gap-1 rounded-3xl bg-hero px-5 py-4 text-hero-text">
            <div className="flex items-center gap-1"><BiLabel text="counter.netCash" size="md" bold tone="text-current" /><span className="text-hero-text [&_button]:text-current"><Help term="inHand" /></span></div>
            <span className={`num text-[30px] leading-tight ${Number(data.cash_net) < 0 ? 'text-[#F28B82]' : 'text-[#8FE3B4]'}`} dir="ltr">{Number(data.cash_net) < 0 ? '− ' : ''}{withCur(n(data.cash_net))}</span>
            {canWhy ? <WhyFigure figure="in_hand" minus={Number(data.cash_net) < 0} from={period.from} to={period.to} onDark /> : null}
            <Why label="counter.cameIn" help="counter.day.cameIn" reasons={IN_HELP} total={data.money_in} parts={data.came_in} keyPrefix="counter.inWhy" tone="text-[#8FE3B4]" />
            <Why label="counter.wentOut" help="counter.day.wentOut" reasons={OUT_HELP} total={data.money_out} parts={data.went_out} keyPrefix="counter.outWhy" tone="text-[#F28B82]" />
            <BiLabel text={trade.devices ? 'counter.netCashHint' : 'goods.netCashHint'} size="sm" tone="text-current opacity-70" />
          </section>

          <div className="grid grid-cols-3 gap-2">
            <Box label="counter.cashIn" help="counter.day.cashIn" value={n(data.received.cash)} tone="text-in" />
            <Box label={Number(data.received.bank) > 0 ? 'counter.bank' : 'counter.easypaisa'} help="counter.day.digital" value={n(digital)} />
            <Box label="counter.udhaarGiven" help="counter.day.udhaarGiven" value={n(data.udhaar_given)} cls="bg-get-tint text-get border-transparent" />
            <Box label="counter.udhaarBack" help="counter.day.udhaarBack" value={n(data.udhaar_received)} tone="text-in" />
            <Box label="counter.expenses" help="counter.glance.expenses" value={n(data.expenses)} tone="text-payable" />
            {Number(data.returns_refunded) > 0 || Number(data.returns_kept) > 0 ? (
              <>
                <Box label="counter.returnsRefunded" help="counter.day.refunded" value={n(data.returns_refunded)} cls="bg-ret text-ret-fg border-transparent" />
                <Box label="counter.returnsKept" help="cut" value={n(data.returns_kept)} cls="bg-ret text-ret-fg border-transparent" />
              </>
            ) : null}
            {data.profit !== null ? <Box label="counter.profit" help="counter.glance.profit" value={signed(data.profit)} cls="bg-hero text-hero-text border-transparent" /> : null}
          </div>

          <span className="flex items-center gap-1"><BiLabel text="counter.whatSold" size="sm" bold tone="text-muted" /><Help term="counter.day.items" size="sm" /></span>
          {!data.items.length ? <Empty text="counter.nothingSold" /> : (
            <ListView id="day-sold" rows={data.items} cols={soldCols} rowKey={(it) => `${it.invoice_id}-${data.items.indexOf(it)}`} onOpen={(it) => nav(`/sales/${it.invoice_id}`)} dim={(it) => !!it.returned}>
            {(rows) => (
            <div className="card divide-y divide-line p-0">
              {rows.map((it) => { const i = data.items.indexOf(it); return (
                <Link key={`${it.invoice_id}-${i}`} to={`/sales/${it.invoice_id}`} className={`tap flex items-center gap-3 px-4 py-2.5 ${it.returned ? 'opacity-60' : ''}`}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`truncate text-[15px] font-extrabold ${it.returned ? 'line-through' : ''}`}>{it.qty > 1 ? `${it.qty} × ` : ''}{it.name}</span>
                    <span className={`truncate text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{it.party_name ?? pick('counter.walkIn')}{it.sold_by ? ` · ${it.sold_by}` : ''}</span>
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 font-bold ${it.returned ? 'bg-ret text-ret-fg' : HOW_TONE[it.how]} ${ur ? cls('sm') : 'text-xs'}`}>{pick(it.returned ? 'counter.returned' : `counter.how.${it.how}`)}</span>
                  <span className="num min-w-[72px] text-end text-base" dir="ltr">{n(it.amount)}</span>
                </Link>
              ) })}
            </div>
            )}
            </ListView>
          )}
        </>
      )}
    </div>
  )
}

function Box({ label, value, help, tone = 'text-ink', cls: extra = 'bg-surface border-line' }: { label: string; value: string; help?: string; tone?: string; cls?: string }) {
  const { ur, cls, pick } = useLang()
  return (
    <div className={`flex flex-col rounded-2xl border px-3 py-2 ${extra}`}>
      <span className="flex items-center gap-0.5"><span className={`min-w-0 opacity-80 ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick(label)}</span>{help ? <span className="[&_button]:text-current"><Help term={help} size="sm" /></span> : null}</span>
      <span className={`num text-lg ${extra.includes('text-') ? '' : tone}`} dir="ltr">{value}</span>
    </div>
  )
}

/** "Came in 800,000: Sales 800,000" / "Went out 1,500,000: Stock bought 750,000 · Returns 750,000". */
function Why({ label, help, reasons, total, parts, keyPrefix, tone }: { label: string; help: string; reasons: Record<string, { helpKey: string }>; total: string; parts: Record<string, string>; keyPrefix: string; tone: string }) {
  const { pick, ur, cls } = useLang()
  const shown = Object.entries(parts).filter(([, v]) => Number(v) !== 0)
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-white/10 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1"><span className={ur ? cls('sm') : 'text-sm font-bold'}>{pick(label)}</span><span className="[&_button]:text-current"><Help term={help} size="sm" /></span></span>
        <span className={`num text-lg ${tone}`} dir="ltr">{n(total)}</span>
      </div>
      {shown.length ? (
        <div className="flex flex-wrap gap-1.5">
          {shown.map(([k, v]) => (
            <span key={k} className={`inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 ${ur ? cls('sm') : 'text-xs font-semibold'}`}>
              {pick(`${keyPrefix}.${k}`)} <span className="num" dir="ltr">{n(v)}</span>
              {reasons[k] ? <span className="-me-1.5 [&_button]:text-current"><Help term={reasons[k].helpKey} size="sm" /></span> : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
