/** Shop Audit → Overview (docs/16 §2–3, docs/17 P3-4): the KPI set for the chosen period.
 *  Balances show opening → closing (and as-of / current), flows show the period's sum; every tile
 *  opens the list behind it. */

import { useTrade } from '@/lib/modules'
import DownloadButton from '@/components/DownloadButton'
import { FileText } from 'lucide-react'
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, BookOpen, CheckCircle2, Landmark, Package, Receipt, ShieldCheck, Smartphone, Wallet, XCircle, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { Pending } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useGet } from '@/lib/queries'
import Donut from '@/components/charts/Donut'
import AuditLayout from './AuditLayout'
import SectionDownload from './SectionDownload'
import { useAuditPeriod } from './period'
import {withCur } from '@/lib/format'

type M = string
interface Bal { opening: M; closing: M; as_of: M; current: M; parties?: number }
interface StockAt { count: number; cost_value: M | null; asking_value: M }
export interface Overview {
  period: { preset: string; date_from: string; date_to: string; as_of: string; prev_from: string; prev_to: string; days: number }
  coverage: { first_day: string | null; limitations: string[] }
  sales: { gross_sales: M; discounts: M; sales_returns: M; net_sales: M; tax_collected: M; invoices: number; invoices_total: M; phones_sold: number; sale_returns: { count: number; amount: M } }
  purchases: { purchases: number; purchases_total: M; purchases_net: M; phones_bought: number; purchase_returns: { count: number; amount: M } }
  profit: { cogs: M; gross_profit: M; operating_expenses: M; operating_profit: M; repair_income: M; other_income: M; net_profit: M; owner_drawing: M } | null
  expenses: { total: M; by_category: Record<string, M> }
  money: { opening: M; inflows: M; outflows: M; transfers: M; net: M; closing: M; as_of: M; current: M; by_kind: Record<string, M>; accounts: { cash_account_id: string; name: string; name_ur: string | null; kind: string; opening: M; cash_in: M; cash_out: M; transfers_in: M; transfers_out: M; closing: M; as_of: M; current: M }[] }
  debt: { receivable: Bal; payable: Bal; received_in_period: M; paid_in_period: M }
  stock: { opening: StockAt; closing: StockAt; as_of: StockAt; current: StockAt; note: string }
  previous: { net_sales: M; net_profit: M | null; total_expenses: M; inflows: M; outflows: M }
  attention?: { verification_pending: number; verification_flagged: number; alerts: Record<string, number>; alerts_total: number; installments_due_today: number; installments_overdue: number; installments_late_amount: M; lending_late?: number; lending_late_amount?: M; lending_we_owe_due?: number; lending_we_owe_amount?: M }
}
interface Reconcile { ok: boolean; checks: { key: string; ok: boolean; left: string | number; right: string | number; diff: string | number; name?: string }[] }

/** one help text per stock alert kind the server sends (docs/33); unknown kinds get no icon */
const ALERT_HELP: { key: string; helpKey: string }[] = [
  { key: 'dead_stock', helpKey: 'audit.overview.alert.dead_stock' },
  { key: 'high_value_slow', helpKey: 'audit.overview.alert.high_value_slow' },
  { key: 'low_margin', helpKey: 'audit.overview.alert.low_margin' },
  { key: 'missing_cost', helpKey: 'audit.overview.alert.missing_cost' },
  { key: 'missing_asking', helpKey: 'audit.overview.alert.missing_asking' },
  { key: 'verification_pending', helpKey: 'audit.overview.alert.verification_pending' },
  { key: 'verification_flagged', helpKey: 'audit.overview.alert.verification_flagged' },
  { key: 'repeat_returns', helpKey: 'audit.overview.alert.repeat_returns' },
]
const alertHelp = (k: string) => ALERT_HELP.find((a) => a.key === k)?.helpKey

const n = (v: M | number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 }))

export default function OverviewPage() {
  const { pick, ur, cls } = useLang()
  const trade = useTrade() // ADR-162: no phone counts for a shop without phones
  const role = useAuth((s) => s.me?.user.role)
  const canCost = role === 'owner' || role === 'manager'
  const { period, query } = useAuditPeriod()
  const { data, isLoading, error, refetch } = useGet<Overview>(['audit-overview', query], `/api/v1/shop-audit/overview?${query}`)
  const { data: rc } = useGet<Reconcile>(['audit-reconcile', query], `/api/v1/shop-audit/reconcile?${query}`)
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  const range = period.preset === 'custom' ? `from=${period.from}&to=${period.to}` : data ? `from=${data.period.date_from}&to=${data.period.date_to}` : ''
  const asOf = !!period.asOf
  const delta = (now: M, before: M) => {
    const a = Number(now), b = Number(before)
    if (!b) return null
    const pct = Math.round(((a - b) / Math.abs(b)) * 100)
    return <span className={`num ${pct >= 0 ? 'text-emerald-deep' : 'text-payable'}`} dir="ltr">{pct >= 0 ? '+' : ''}{pct}%</span>
  }

  return (
    <AuditLayout right={<SectionDownload sections={['summary', 'insights']} name="overview" />}>
      {/* owner 2026-11-15 (ADR-084): the complete shop audit report, every section in detail, on A4 */}
      <section className="card flex flex-wrap items-center gap-3" data-testid="audit-full-report">
        <span className="well h-11 w-11 shrink-0 bg-emerald-tint text-emerald-deep"><FileText size={22} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1"><BiLabel text="audit.fullReport" size="md" bold /><Help term="audit.fullReport" size="sm" /></span>
          <BiLabel text="audit.fullReportHint" size="sm" tone="text-muted" />
        </span>
        <DownloadButton path={`/api/v1/shop-audit/report?${query}&mode=detail`} name="shop-audit-report" formats={['pdf', 'xlsx']} />
      </section>
      {isLoading || !data ? <Pending error={error} retry={refetch} /> : (
        <>
          {/* hero: net sales and real profit for the period */}
          <section className="grid gap-2 sm:grid-cols-2">
            <Link to={`/invoices?kind=sale&${range}`} className="tap flex flex-col gap-1 rounded-3xl bg-sell px-5 py-4 text-sell-fg" data-testid="kpi-sales">
              <div className="flex items-center justify-between"><span className="flex items-center gap-1"><BiLabel text="audit.netSales" size="md" bold tone="text-current" /><Help term="audit.overview.netSales" size="sm" /></span>{delta(data.sales.net_sales, data.previous.net_sales)}</div>
              <span className="num text-[32px] leading-tight" dir="ltr">{withCur(n(data.sales.net_sales))}</span>
              <span className={`opacity-80 ${small}`}><span className="num">{data.sales.invoices}</span> {pick('audit.bills')}{trade.devices ? <> · <span className="num">{data.sales.phones_sold}</span> {pick('audit.phones')}</> : null}{Number(data.sales.discounts) ? <> · {pick('counter.discounts')} <span className="num" dir="ltr">{n(data.sales.discounts)}</span></> : null}{Number(data.sales.sales_returns) ? <> · {pick('counter.salesReturns')} <span className="num" dir="ltr">{n(data.sales.sales_returns)}</span></> : null}</span>
            </Link>
            {canCost && data.profit ? (
              <Link to="/reports?tab=profit" className={`tap flex flex-col gap-1 rounded-3xl px-5 py-4 ${Number(data.profit.net_profit) >= 0 ? 'bg-ink text-ground' : 'bg-expense text-expense-fg'}`} data-testid="kpi-profit">
                <div className="flex items-center justify-between"><span className="flex items-center gap-1"><BiLabel text={Number(data.profit.net_profit) >= 0 ? 'counter.netProfit' : 'counter.netLoss'} size="md" bold tone="text-current" /><Help term="audit.overview.realProfit" size="sm" /></span>{data.previous.net_profit ? delta(data.profit.net_profit, data.previous.net_profit) : null}</div>
                <span className="num text-[32px] leading-tight" dir="ltr">{withCur(n(data.profit.net_profit))}</span>
                <span className={`opacity-80 ${small}`}>{pick('counter.grossProfit')} <span className="num" dir="ltr">{n(data.profit.gross_profit)}</span> · {pick('counter.cogs')} <span className="num" dir="ltr">{n(data.profit.cogs)}</span> · {pick('audit.expenses')} <span className="num" dir="ltr">{n(data.profit.operating_expenses)}</span></span>
              </Link>
            ) : null}
          </section>

          {data.attention && (data.attention.verification_pending + data.attention.verification_flagged + data.attention.alerts_total + data.attention.installments_overdue + data.attention.installments_due_today + (data.attention.lending_late ?? 0) + (data.attention.lending_we_owe_due ?? 0)) > 0 ? (
            <section className="card flex flex-col gap-2" data-testid="audit-attention">
              <div className="flex items-center gap-2"><AlertTriangle size={18} className="text-receivable" /><BiLabel text="audit.att.title" size="md" bold /><Help term="audit.overview.attention" size="sm" /></div>
              <div className="flex flex-wrap gap-1.5">
                {data.attention.verification_pending + data.attention.verification_flagged ? <Link to="/audit/stock?tab=verification" className="tap rounded-full border border-line bg-surface px-3 py-1.5"><span className={`inline-flex items-center gap-1 ${small}`}>{pick('audit.att.idChecks')} <span className="num">{data.attention.verification_pending + data.attention.verification_flagged}</span>{data.attention.verification_flagged ? <span className="text-payable"> · {pick('stock.verification.flagged')} <span className="num">{data.attention.verification_flagged}</span></span> : null}<Help term="audit.overview.att.idChecks" size="sm" /></span></Link> : null}
                {Object.entries(data.attention.alerts).map(([k, v]) => <Link key={k} to="/audit/stock?tab=ageing" className="tap rounded-full border border-line bg-surface px-3 py-1.5"><span className={`inline-flex items-center gap-1 ${small}`}>{pick(`audit.alert.${k}`)} <span className="num">{v}</span>{alertHelp(k) ? <Help term={alertHelp(k) as string} size="sm" /> : null}</span></Link>)}
                {data.attention.installments_overdue ? <Link to="/installments" className="tap rounded-full border border-payable/40 bg-payable-tint px-3 py-1.5 text-payable"><span className={`inline-flex items-center gap-1 ${small}`}>{pick('audit.att.lateInstallments')} <span className="num">{data.attention.installments_overdue}</span> · <span className="num" dir="ltr">{withCur(n(data.attention.installments_late_amount))}</span><Help term="audit.overview.att.lateInstallments" size="sm" /></span></Link> : null}
                {data.attention.lending_late ? <Link to={`/audit/lending?${range}`} className="tap rounded-full border border-payable/40 bg-payable-tint px-3 py-1.5 text-payable"><span className={`inline-flex items-center gap-1 ${small}`}>{pick('audit.att.lendingLate')} <span className="num">{data.attention.lending_late}</span> · <span className="num" dir="ltr">{withCur(n(data.attention.lending_late_amount))}</span><Help term="audit.overview.att.lendingLate" size="sm" /></span></Link> : null}
                {data.attention.lending_we_owe_due ? <Link to={`/audit/lending?${range}`} className="tap rounded-full border border-line bg-surface px-3 py-1.5"><span className={`inline-flex items-center gap-1 ${small}`}>{pick('audit.att.lendingWeOwe')} <span className="num">{data.attention.lending_we_owe_due}</span> · <span className="num" dir="ltr">{withCur(n(data.attention.lending_we_owe_amount))}</span><Help term="audit.overview.att.lendingWeOwe" size="sm" /></span></Link> : null}
                {data.attention.installments_due_today ? <Link to="/installments" className="tap rounded-full border border-line bg-surface px-3 py-1.5"><span className={`inline-flex items-center gap-1 ${small}`}>{pick('audit.att.dueToday')} <span className="num">{data.attention.installments_due_today}</span><Help term="audit.overview.att.dueToday" size="sm" /></span></Link> : null}
              </div>
            </section>
          ) : null}

          {/* flows of the period */}
          <span className="flex items-center gap-1"><BiLabel text="audit.inPeriod" size="md" bold /><Help term="audit.overview.inPeriod" size="sm" /></span>
          <section className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Tile to={`/invoices?kind=purchase&${range}`} icon={Package} tone="bg-buy text-buy-fg" label="audit.purchases" help="audit.overview.purchases" value={n(data.purchases.purchases_net)} sub={<><span className="num">{data.purchases.purchases}</span> {pick('audit.bills')}{trade.devices ? <> · <span className="num">{data.purchases.phones_bought}</span> {pick('audit.phones')}</> : null}</>} testid="kpi-purchases" />
            <Tile to="/expenses" icon={Wallet} tone="bg-expense text-expense-fg" label="audit.expenses" help="audit.overview.expenses" value={n(data.expenses.total)} sub={delta(data.expenses.total, data.previous.total_expenses) ?? <span>{pick('audit.vsPrevious')}: <span className="num" dir="ltr">{n(data.previous.total_expenses)}</span></span>} testid="kpi-expenses" />
            <Tile to="/more/cash" icon={ArrowDownLeft} tone="bg-emerald-tint text-emerald-deep" label="audit.moneyIn" help="audit.overview.moneyIn" value={n(data.money.inflows)} sub={<span>{pick('audit.vsPrevious')}: <span className="num" dir="ltr">{n(data.previous.inflows)}</span></span>} testid="kpi-inflows" />
            <Tile to="/more/cash" icon={ArrowUpRight} tone="bg-payable-tint text-payable" label="audit.moneyOut" help="audit.overview.moneyOut" value={n(data.money.outflows)} sub={<span>{pick('audit.vsPrevious')}: <span className="num" dir="ltr">{n(data.previous.outflows)}</span></span>} testid="kpi-outflows" />
          </section>
          {Number(data.money.transfers) ? <span className="flex items-center gap-1"><BiLabel text={{ en: `${pick('audit.transfersNote')} ${withCur(n(data.money.transfers))}`, ur: `${pick('audit.transfersNote')} ${withCur(n(data.money.transfers))}` }} size="sm" tone="text-muted" /><Help term="audit.overview.transfers" size="sm" /></span> : null}

          {/* balances: opening → closing, as-of, current */}
          <span className="flex items-center gap-1"><BiLabel text={asOf ? 'audit.balancesAsOf' : 'audit.balances'} size="md" bold /><Help term="audit.overview.balances" size="sm" /></span>
          <section className="grid gap-2 sm:grid-cols-2">
            <BalanceCard to="/more/cash" icon={Landmark} tone="bg-sell text-sell-fg" label="audit.cashBank" help="audit.overview.cashBank" bal={data.money} asOf={asOf} testid="kpi-money"
              extra={<div className={`flex flex-wrap gap-x-3 ${small}`}>{data.money.accounts.map((a) => <span key={a.cash_account_id}>{ur && a.name_ur ? a.name_ur : a.name} <span className="num" dir="ltr">{n(asOf ? a.as_of : a.closing)}</span></span>)}</div>} />
            <BalanceCard to="/stock/summary" icon={Smartphone} tone="bg-stockt text-stockt-fg" label={trade.devices ? 'audit.stock' : 'goods.inStock'} help="audit.overview.stock" bal={{ opening: String(data.stock.opening.count), closing: String(data.stock.closing.count), as_of: String(data.stock.as_of.count), current: String(data.stock.current.count) }} asOf={asOf} unit={trade.devices ? pick('audit.phones') : undefined} testid="kpi-stock"
              extra={<div className={small}>{canCost && data.stock.current.cost_value != null ? <>{pick('audit.atCost')} <span className="num" dir="ltr">{n((asOf ? data.stock.as_of : data.stock.closing).cost_value)}</span> · </> : null}{pick('audit.atAsking')} <span className="num" dir="ltr">{n((asOf ? data.stock.as_of : data.stock.closing).asking_value)}</span></div>} />
            <BalanceCard to="/khata?f=get" icon={BookOpen} tone="bg-receivable-tint text-receivable" label="audit.receivable" help="audit.overview.receivable" bal={data.debt.receivable} asOf={asOf} testid="kpi-receivable"
              extra={<div className={small}>{pick('audit.receivedInPeriod')} <span className="num" dir="ltr">{n(data.debt.received_in_period)}</span> · <span className="num">{data.debt.receivable.parties}</span> {pick('audit.people')}</div>} />
            <BalanceCard to="/khata?f=give" icon={Receipt} tone="bg-payable-tint text-payable" label="audit.payable" help="audit.overview.payable" bal={data.debt.payable} asOf={asOf} testid="kpi-payable"
              extra={<div className={small}>{pick('audit.paidInPeriod')} <span className="num" dir="ltr">{n(data.debt.paid_in_period)}</span> · <span className="num">{data.debt.payable.parties}</span> {pick('audit.people')}</div>} />
          </section>

          {Object.values(data.money.by_kind).some((v) => Number(v) > 0) ? (
            <section className="card" data-testid="overview-donut">
              <span className="flex items-center gap-1"><BiLabel text="audit.chart.moneyByKind" size="sm" tone="text-muted" bold /><Help term="audit.overview.moneyByKind" size="sm" /></span>
              <Donut data={Object.entries(data.money.by_kind).map(([k, v]) => ({ label: pick(`pay.${k}`), value: Math.max(0, Number(v)), key: k }))} empty="audit.noData" />
            </section>
          ) : null}
          {/* the books prove themselves */}
          {rc ? (
            <section className="card flex flex-col gap-2" data-testid="audit-checks">
              <div className="flex items-center gap-2"><ShieldCheck size={18} className={rc.ok ? 'text-emerald-deep' : 'text-payable'} /><BiLabel text={rc.ok ? 'audit.checksOk' : 'audit.checksFail'} size="md" bold /><Help term="audit.overview.checks" size="sm" /></div>
              <div className={`flex flex-wrap gap-x-4 gap-y-1 ${small}`}>
                {rc.checks.map((c, i) => (
                  <span key={i} className={`inline-flex items-center gap-1 ${c.ok ? 'text-muted' : 'text-payable'}`}>{c.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}{pick(`audit.check.${c.key}`)}{c.name ? ` · ${c.name}` : ''}{!c.ok ? <span className="num" dir="ltr"> ({String(c.diff)})</span> : null}</span>
                ))}
              </div>
            </section>
          ) : null}

          <div className={`flex flex-col gap-1 text-muted ${small}`}>
            {data.coverage.first_day ? <span>{pick('audit.coverage')} <span dir="ltr">{data.coverage.first_day}</span></span> : <span>{pick('audit.noRecords')}</span>}
            <span className="flex items-center gap-1">{pick('audit.limitations')}<Help term="audit.overview.limitations" size="sm" /></span>
          </div>
        </>
      )}
    </AuditLayout>
  )
}

function Tile({ to, icon: Icon, tone, label, help, value, sub, testid }: { to: string; icon: LucideIcon; tone: string; label: string; help: string; value: string; sub?: ReactNode; testid?: string }) {
  const { ur, cls } = useLang()
  return (
    <Link to={to} className="card tap flex min-w-0 flex-col gap-2" data-testid={testid}>
      <div className="flex items-center gap-2">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={18} /></span>
        <BiLabel text={label} size="sm" tone="text-muted" bold />
        <Help term={help} size="sm" />
      </div>
      <span className="num text-2xl font-bold" dir="ltr">{value}</span>
      {sub ? <span className={`text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{sub}</span> : null}
    </Link>
  )
}

function BalanceCard({ to, icon: Icon, tone, label, help, bal, asOf, unit, extra, testid }: { to: string; icon: LucideIcon; tone: string; label: string; help: string; bal: { opening: M; closing: M; as_of: M; current: M }; asOf: boolean; unit?: string; extra?: ReactNode; testid?: string }) {
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  const main = asOf ? bal.as_of : bal.closing
  return (
    <Link to={to} className="card tap flex min-w-0 flex-col gap-2" data-testid={testid}>
      <div className="flex items-center gap-2">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={18} /></span>
        <BiLabel text={label} size="sm" tone="text-muted" bold />
        <Help term={help} size="sm" />
      </div>
      <div className="flex items-end justify-between gap-2">
        <span className="num text-2xl font-bold" dir="ltr">{unit ? `${n(main)} ${unit}` : `${withCur(n(main))}`}</span>
        <span className={`text-muted ${small}`}>{pick(asOf ? 'audit.asOf' : 'audit.closing')}</span>
      </div>
      <div className={`flex flex-wrap gap-x-3 text-muted ${small}`}>
        <span>{pick('audit.opening')} <span className="num" dir="ltr">{n(bal.opening)}</span></span>
        {asOf ? <span>{pick('audit.closing')} <span className="num" dir="ltr">{n(bal.closing)}</span></span> : null}
        <span>{pick('audit.now')} <span className="num" dir="ltr">{n(bal.current)}</span></span>
      </div>
      {extra}
    </Link>
  )
}
