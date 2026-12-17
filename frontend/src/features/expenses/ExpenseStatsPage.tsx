/** Expense figures (shopkeepers 2026-12-09, ADR-173): how much was spent in a period, on what, on
 *  which days and whose it was. Every figure — the totals, the shares, the order — is the server's
 *  (`GET /expenses/stats`); the app only picks the period, the category and the partner, and draws
 *  the bars from the percentages the server gave. */

import { CalendarDays, ListFilter, Tags, Users, Wallet } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import DownloadButton from '@/components/DownloadButton'
import Help from '@/components/Help'
import { Loading, MoneyText, PageHeader, fmtDate } from '@/components/ui'
import { useGet } from '@/lib/queries'
import { PeriodPicker, rangeOf, type PeriodKey } from './period'

type M = string
interface Sum { spent: M; took: M; count: number }
interface Cat { category_id: string; key: string; name: string; name_ur: string | null; amount: M; count: number; pct: M }
interface ByPartner { partner_id: string | null; name: string | null; spent: M; took: M; count: number; pct: M }
interface Stats {
  date_from: string; date_to: string; days: number; today: string; spent: M; took: M; count: number; per_day: M
  quick: Record<'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month', Sum>
  by_category: Cat[]; by_partner: ByPartner[]; has_partners: boolean
  by_day: { date: string; amount: M; count: number }[]; by_month: { month: string; amount: M; count: number }[]
  top_day: { date: string; amount: M; count: number } | null
  biggest: { id: string; no: string; date: string; category: string; category_ur: string | null; description: string | null; amount: M; divided: boolean; whole: M }[]
}
interface Category { id: string; key: string; name: string; name_ur: string | null }
interface Partner { id: string; name: string }

const KEYS: PeriodKey[] = ['today', 'yesterday', 'week', 'month', 'last', 'custom']
const QUICK: [keyof Stats['quick'], PeriodKey][] = [['today', 'today'], ['yesterday', 'yesterday'], ['this_week', 'week'], ['this_month', 'month'], ['last_month', 'last']]

/** one line with a bar as long as its share (the share is the server's) */
function Bar({ label, amount, pct, note, testid }: { label: string; amount: M; pct: number; note?: string; testid?: string }) {
  return (
    <div className="flex flex-col gap-1" data-testid={testid}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-bold" dir="auto">{label}</span>
        <span className="flex shrink-0 items-baseline gap-2"><MoneyText value={amount} tone="ink" size="sm" /><span className="num w-12 text-end text-xs text-muted" dir="ltr">{pct.toFixed(1)}%</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ground" aria-hidden><div className="h-full rounded-full bg-emerald" style={{ width: `${Math.max(pct, pct > 0 ? 1.5 : 0)}%` }} /></div>
      {note ? <span className="text-xs text-muted">{note}</span> : null}
    </div>
  )
}

function Card({ icon, title, help, children, testid }: { icon: React.ReactNode; title: string; help?: string; children: React.ReactNode; testid?: string }) {
  return (
    <section className="card flex flex-col gap-3" data-testid={testid}>
      <span className="flex items-center gap-2"><span className="well h-9 w-9 shrink-0 bg-emerald-tint text-emerald-deep">{icon}</span><BiLabel text={title} size="md" bold />{help ? <Help term={help} size="sm" /> : null}</span>
      {children}
    </section>
  )
}

export default function ExpenseStatsPage() {
  const { pick, ur, cls } = useLang()
  const [params, setParams] = useSearchParams()
  const month = rangeOf('month')!
  const from = params.get('from') ?? month.from
  const to = params.get('to') ?? month.to
  const cat = params.get('cat') ?? ''
  const who = params.get('partner') ?? '' // a partner's id, or 'none' = nobody marked
  const set = (next: Record<string, string>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) { if (v) p.set(k, v); else p.delete(k) }
    setParams(p, { replace: true })
  }
  const query = `date_from=${from}&date_to=${to}${cat ? `&category_id=${cat}` : ''}${who === 'none' ? '&unmarked=true' : who ? `&partner_id=${who}` : ''}`
  const { data, isLoading } = useGet<Stats>(['expense-stats', query], `/api/v1/expenses/stats?${query}`)
  const { data: cats } = useGet<Category[]>(['exp-cats'], '/api/v1/expenses/categories')
  const { data: partners } = useGet<Partner[]>(['partners', 'list'], '/api/v1/partners')
  const catName = (c: { name: string; name_ur: string | null }) => (ur && c.name_ur ? c.name_ur : c.name)
  const chip = (on: boolean) => `tap inline-flex min-h-10 items-center rounded-2xl px-3 font-bold ${on ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`
  const listLink = `/expenses?from=${from}&to=${to}${cat ? `&cat=${cat}` : ''}${who && who !== 'none' ? `&partner=${who}` : ''}`
  const top = data?.by_category[0]
  const topPartner = data?.by_partner.find((p) => p.partner_id && Number(p.spent) > 0)
  const dayMax = Math.max(1, ...(data?.by_day ?? []).map((d) => Number(d.amount)))
  const monthMax = Math.max(1, ...(data?.by_month ?? []).map((d) => Number(d.amount)))

  return (
    <div className="flex flex-col gap-3" data-testid="expense-stats">
      <PageHeader title="exst.title" help={<Help term="expense.stats" />} right={<DownloadButton path={`/api/v1/exports/expenses?date_from=${from}&date_to=${to}`} name="expenses" />} />

      {/* the usual periods at a glance; a tap makes it the period below */}
      {data ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid="exst-quick">
          {QUICK.map(([k, period]) => {
            const r = rangeOf(period)!
            const on = r.from === from && r.to === to
            return (
              <button key={k} type="button" onClick={() => set({ from: r.from, to: r.to })} aria-pressed={on} className={`tap flex flex-col items-start gap-0.5 rounded-2xl border px-3 py-2 text-start ${on ? 'border-emerald bg-emerald-tint' : 'border-line bg-surface'}`} data-testid={`exst-quick-${k}`}>
                <BiLabel text={`exst.quick.${k}`} size="sm" tone="text-muted" />
                <MoneyText value={data.quick[k].spent} tone="ink" />
                <span className="num text-xs text-muted" dir="ltr">{data.quick[k].count}</span>
              </button>
            )
          })}
        </div>
      ) : null}

      <section className="card flex flex-col gap-3">
        <span className="flex items-center gap-2"><ListFilter size={18} /><BiLabel text="exst.filters" size="md" bold /></span>
        <PeriodPicker keys={KEYS} from={from} to={to} onChange={(r) => set({ from: r.from, to: r.to })} />
        <label className="flex flex-col gap-1">
          <BiLabel text="expense.category" size="sm" tone="text-muted" />
          <select value={cat} onChange={(e) => set({ cat: e.target.value })} className="h-12 rounded-2xl border border-line bg-surface px-3 font-semibold" data-testid="exst-cat">
            <option value="">{pick('exst.allCats')}</option>
            {cats?.map((c) => <option key={c.id} value={c.id}>{catName(c)}</option>)}
          </select>
        </label>
        {partners?.length ? (
          <div className="pills flex flex-wrap gap-1.5" role="group" aria-label={pick('ptn.whose')} data-testid="exst-partner">
            {[{ id: '', name: pick('ptn.everyone') }, ...partners, { id: 'none', name: pick('exst.nobody') }].map((p) => (
              <button key={p.id || 'all'} type="button" aria-pressed={who === p.id} onClick={() => set({ partner: p.id })} className={chip(who === p.id)}>{p.name}</button>
            ))}
          </div>
        ) : null}
      </section>

      {isLoading || !data ? <Loading /> : (
        <>
          <section className="hero flex flex-col gap-3 p-4" data-testid="exst-total">
            <span className="text-sm text-hero-text/75" dir="ltr">{fmtDate(data.date_from)} – {fmtDate(data.date_to)}</span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><BiLabel text="exst.spent" size="sm" tone="text-hero-text/75" /><span data-testid="exst-spent"><MoneyText value={data.spent} tone="ink" size="lg" /></span></div>
              <div><BiLabel text="exst.entries" size="sm" tone="text-hero-text/75" /><span className="num block text-2xl font-extrabold" dir="ltr" data-testid="exst-count">{data.count}</span></div>
              <div><BiLabel text="exst.perDay" size="sm" tone="text-hero-text/75" /><MoneyText value={data.per_day} tone="ink" /></div>
              {Number(data.took) > 0 ? <div><BiLabel text="exst.took" size="sm" tone="text-hero-text/75" /><span data-testid="exst-took"><MoneyText value={data.took} tone="ink" /></span></div> : null}
            </div>
            {Number(data.took) > 0 ? <BiLabel text="exst.tookHint" size="sm" tone="text-hero-text/75" /> : null}
          </section>

          {!data.count ? (
            <div className="flex flex-col items-center gap-2 py-8 text-muted">
              <span className="well h-14 w-14 rounded-2xl bg-expense-soft text-expense-icon"><Wallet size={24} /></span>
              <BiLabel text="exst.none" size="md" align="center" tone="text-muted" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {top ? <div className="rounded-2xl border border-line bg-surface px-3 py-2" data-testid="exst-top-cat"><BiLabel text="exst.topCat" size="sm" tone="text-muted" /><span className="block truncate font-bold" dir="auto">{catName(top)}</span><MoneyText value={top.amount} tone="ink" size="sm" /></div> : null}
                {data.top_day ? <div className="rounded-2xl border border-line bg-surface px-3 py-2" data-testid="exst-top-day"><BiLabel text="exst.topDay" size="sm" tone="text-muted" /><span className="num block font-bold" dir="ltr">{fmtDate(data.top_day.date)}</span><MoneyText value={data.top_day.amount} tone="ink" size="sm" /></div> : null}
                {topPartner ? <div className="rounded-2xl border border-line bg-surface px-3 py-2" data-testid="exst-top-partner"><BiLabel text="exst.topPartner" size="sm" tone="text-muted" /><span className="block truncate font-bold" dir="auto">{topPartner.name}</span><MoneyText value={topPartner.spent} tone="ink" size="sm" /></div> : null}
              </div>

              {data.by_category.length ? (
                <Card icon={<Tags size={18} />} title="exst.byCategory" testid="exst-by-category">
                  {data.by_category.map((c) => <Bar key={c.category_id} label={catName(c)} amount={c.amount} pct={Number(c.pct)} note={`${pick('exst.entries')}: ${c.count}`} testid="exst-cat-row" />)}
                </Card>
              ) : null}

              {data.has_partners && data.by_partner.length ? (
                <Card icon={<Users size={18} />} title="exst.byPartner" help="expense.split" testid="exst-by-partner">
                  {data.by_partner.map((p) => (
                    <Bar key={p.partner_id ?? 'none'} label={p.name ?? pick('exst.nobody')} amount={p.spent} pct={Number(p.pct)} note={Number(p.took) > 0 ? `${pick('exst.took')}: ${Number(p.took).toLocaleString('en-US')}` : undefined} testid="exst-partner-row" />
                  ))}
                </Card>
              ) : null}

              {data.by_day.length ? (
                <Card icon={<CalendarDays size={18} />} title="exst.byDay" testid="exst-by-day">
                  {data.by_day.map((d) => (
                    <Link key={d.date} to={`/expenses?from=${d.date}&to=${d.date}${cat ? `&cat=${cat}` : ''}`} className="tap flex items-center gap-2">
                      <span className="num w-24 shrink-0 text-sm" dir="ltr">{fmtDate(d.date)}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-ground" aria-hidden><span className="block h-full rounded-full bg-emerald" style={{ width: `${Math.max(2, (Number(d.amount) / dayMax) * 100)}%` }} /></span>
                      <span className="w-24 shrink-0 text-end"><MoneyText value={d.amount} tone="ink" size="sm" /></span>
                    </Link>
                  ))}
                </Card>
              ) : null}

              {data.by_month.length > 1 ? (
                <Card icon={<CalendarDays size={18} />} title="exst.byMonth" testid="exst-by-month">
                  {data.by_month.map((m) => (
                    <div key={m.month} className="flex items-center gap-2">
                      <span className="num w-24 shrink-0 text-sm" dir="ltr">{m.month}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-ground" aria-hidden><span className="block h-full rounded-full bg-emerald" style={{ width: `${Math.max(2, (Number(m.amount) / monthMax) * 100)}%` }} /></span>
                      <span className="w-24 shrink-0 text-end"><MoneyText value={m.amount} tone="ink" size="sm" /></span>
                    </div>
                  ))}
                </Card>
              ) : null}

              {data.biggest.length ? (
                <Card icon={<Wallet size={18} />} title="exst.biggest" testid="exst-biggest">
                  {data.biggest.map((b, i) => (
                    <div key={`${b.id}-${i}`} className="flex items-center gap-2">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-bold" dir="auto">{ur && b.category_ur ? b.category_ur : b.category}{b.description ? ` · ${b.description}` : ''}</span>
                        <span className="text-xs text-muted"><span className="num" dir="ltr">{fmtDate(b.date)} · {b.no}</span>{b.divided ? <> · {pick('exst.partOf')} <span className="num" dir="ltr">{Number(b.whole).toLocaleString('en-US')}</span></> : null}</span>
                      </span>
                      <MoneyText value={b.amount} tone="ink" size="sm" />
                    </div>
                  ))}
                </Card>
              ) : null}

              <Link to={listLink} className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-sm font-bold" data-testid="exst-see-entries">
                <ListFilter size={18} />{pick('exst.seeEntries')}
              </Link>
            </>
          )}
        </>
      )}
    </div>
  )
}
