/** The first two tabs of Cash & bank (ADR-188). "Today": the sum a shopkeeper does in his notebook —
 *  there was + came in − went out = should be — for today, this month or since the start, each
 *  account on its own, and what he writes himself. "Day by day": every day with its opening, in, out,
 *  closing, count and difference, as cards or a table. All figures are `/cash-days`'s. */

import { AlertTriangle, BookOpen, CalendarCheck, ClipboardCheck, History, Pencil, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { BiButton, BiLabel, useLang } from '@/components/Bilingual'
import Lines from '@/components/charts/Lines'
import DownloadButton from '@/components/DownloadButton'
import Help from '@/components/Help'
import ListView, { RowBtn, amt, type Col } from '@/components/ListView'
import { Empty, Pending, fmtDate } from '@/components/ui'
import PeriodPicker, { periodOf, periodQuery, type Period } from '@/features/counter/PeriodPicker'
import WhyFigure from '@/features/why/WhyFigure'
import { useAuth, useCan } from '@/lib/auth'
import { isoDay } from '@/lib/format'
import { useCashAccounts, useGet } from '@/lib/queries'
import { CloseDaySheet, NotebookSheet, OldDuesSheet, OpeningSheet } from './CashForms'
import DayDetail from './DayDetail'
import { KIND_ICON, num, rs, signed, type DayFull, type DayRow, type Days } from './lib'
import { CountLine, MoneySum, Reasons, StatusChip, pillCls, useSmall } from './parts'

type What = 'close' | 'opening' | 'notebook' | 'dues'

/** the forms and the day's page, shared by both tabs, the daily hisaab and the expenses page; the open
 *  day is in the address, so Back from a bill returns to it */
export function useCashSheets() {
  const [params, setParams] = useSearchParams()
  const [form, setForm] = useState<{ what: What; date?: string } | null>(null)
  const day = params.get('cashday')
  const setDay = (d: string | null) => { const p = new URLSearchParams(params); if (d) p.set('cashday', d); else p.delete('cashday'); setParams(p, { replace: true }) }
  const close = () => setForm(null)
  return {
    setDay,
    ask: (what: What, date?: string) => setForm({ what, date }),
    sheets: (
      <>
        <DayDetail date={form ? null : day} onDay={setDay} onClose={() => setDay(null)} onCount={(d) => setForm({ what: 'close', date: d })} onNotebook={(d) => setForm({ what: 'notebook', date: d })} />
        <CloseDaySheet open={form?.what === 'close'} date={form?.date} onClose={close} />
        <NotebookSheet open={form?.what === 'notebook'} date={form?.date} onClose={close} />
        <OpeningSheet open={form?.what === 'opening'} onClose={close} />
        <OldDuesSheet open={form?.what === 'dues'} onClose={close} />
      </>
    ),
  }
}

const SPANS = ['today', 'month', 'start'] as const

export function TodayTab({ onBook }: { onBook: (accountId: string) => void }) {
  const { pick, ur, cls } = useLang()
  const { t } = useTranslation()
  const small = useSmall()
  const { setDay, ask, sheets } = useCashSheets()
  const [span, setSpan] = useState<(typeof SPANS)[number]>('today')
  const p = span === 'start' ? null : periodOf(span)
  const { data, error, refetch } = useGet<Days>(['cash-days', span, p?.from], `/api/v1/cash-days${p ? `?${periodQuery(p)}` : ''}`)
  const canWhy = [useCan('view_cost'), useCan('reports_all')].every(Boolean)
  const today = data?.days.find((d) => d.date === isoDay(0))
  const below = (data?.accounts ?? []).filter((a) => a.countable && Math.round(num(a.closing)) < 0)
  const action = (what: What, Icon: typeof Wallet, tone: string) => (
    <button key={what} type="button" onClick={() => ask(what)} className="card tap flex items-center gap-3 p-3 text-start" data-testid={`cd-do-${what}`}>
      <span className={`well h-11 w-11 shrink-0 ${tone}`}><Icon size={20} /></span>
      <span className="flex min-w-0 flex-col"><span className={`font-bold text-ink ${ur ? cls('md') : 'text-[15px]'}`}>{pick(`cd.do.${what}.t`)}</span><span className={`text-muted ${small}`}>{pick(`cd.do.${what}.d`)}</span></span>
    </button>
  )
  return (
    <div className="flex flex-col gap-3" data-testid="cd-today">
      <div className="pills flex flex-wrap items-center gap-1.5">
        {SPANS.map((k) => <button key={k} type="button" aria-pressed={span === k} onClick={() => setSpan(k)} className={pillCls(span === k, small)} data-testid={`cd-span-${k}`}>{pick(`cd.span.${k}`)}</button>)}
        <Help term="cashDays.sum" size="sm" />
      </div>
      {!data ? <Pending error={error} retry={refetch} /> : (
        <>
          <MoneySum f={data.totals} first={`cd.first.${span}`} last="cd.nowShould" />
          {today && (today.status === 'closed' || today.status === 'part') ? <div className="card flex flex-wrap items-center justify-between gap-2 p-3"><StatusChip d={today} /><CountLine f={today} /></div> : null}
          <div className="grid gap-2 sm:grid-cols-3">
            {action('close', ClipboardCheck, 'bg-ok-tint text-ok')}
            {action('opening', Wallet, 'bg-see-tint text-see')}
            {action('notebook', BookOpen, 'bg-edit-tint text-edit')}
          </div>

          {below.length ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-payable-tint px-4 py-3" data-testid="cd-below">
              <span className="flex items-start gap-2 text-payable"><AlertTriangle size={20} className="mt-0.5 shrink-0" /><span className={ur ? 'text-sm leading-relaxed' : 'text-sm font-semibold'}>{t('cd.below', { name: below.map((a) => (ur && a.name_ur ? a.name_ur : a.name)).join(', ') })}</span></span>
              <div className="grid gap-2 sm:grid-cols-2">
                <BiButton text="cd.belowDues" size="md" variant="secondary" full onClick={() => ask('dues')} data-testid="cd-open-dues" />
                <BiButton text="cd.belowOpening" size="md" variant="secondary" full onClick={() => ask('opening')} />
              </div>
              {canWhy ? <span className="text-payable"><WhyFigure figure="cash_bank" minus /></span> : null}
            </div>
          ) : null}

          <span className="flex items-center gap-1"><BiLabel text="cd.perAccount" size="md" bold /><Help term="cashDays.accounts" size="sm" /></span>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" data-testid="cd-spans">
            {data.accounts.map((a) => {
              const Icon = KIND_ICON[a.kind] ?? Wallet
              const line = (k: string, v: string, tone: string) => <span key={k} className={`flex w-full justify-between gap-2 ${small}`}><span className="text-muted">{pick(k)}</span><span className={`num text-sm ${tone}`} dir="ltr">{v}</span></span>
              return (
                <button key={a.account_id} type="button" onClick={() => onBook(a.account_id)} className="card tap flex flex-col gap-1.5 p-3 text-start" data-testid="cd-span-account">
                  <span className="flex w-full items-center gap-2"><span className="well h-9 w-9 shrink-0 bg-see-tint text-see"><Icon size={18} /></span><span className="min-w-0 flex-1 truncate font-bold text-ink" dir="auto">{ur && a.name_ur ? a.name_ur : a.name}</span><span className={`num text-lg ${num(a.closing) < 0 ? 'text-payable' : 'text-ink'}`} dir="ltr">{signed(a.closing)}</span></span>
                  {line(`cd.first.${span}`, signed(a.opening), num(a.opening) < 0 ? 'text-payable' : 'text-see')}
                  {line('cd.cameIn', `+${rs(a.cash_in)}`, 'text-in')}
                  {line('cd.wentOut', `−${rs(a.cash_out)}`, 'text-out')}
                  {a.last_count !== null ? <span className={`flex w-full justify-between gap-2 border-t border-line pt-1.5 ${small}`}><span className="text-muted">{pick('cd.lastCount')} <span dir="ltr">{fmtDate(a.last_count_date)}</span></span><span className="num text-sm text-ink" dir="ltr">{rs(a.last_count)}</span></span> : null}
                </button>
              )
            })}
          </div>
          <Reasons came={data.came_in} went={data.went_out} />
          {span === 'today' ? <BiButton text="cd.seeToday" variant="secondary" full icon={<CalendarCheck size={20} />} onClick={() => setDay(isoDay(0))} data-testid="cd-see-today" /> : null}
        </>
      )}
      {sheets}
    </div>
  )
}

const ONLY = ['all', 'closed', 'open', 'diff', 'notebook'] as const
type Only = (typeof ONLY)[number]
const fits = (d: DayRow, f: Only) => f === 'all' || (f === 'closed' ? d.status === 'closed' : f === 'open' ? d.status === 'open' || d.status === 'part' : f === 'notebook' ? d.accounts.some((a) => a.notebook) : d.difference !== null && Math.round(num(d.difference)) !== 0)

export function DaysTab() {
  const { pick, ur } = useLang()
  const { t } = useTranslation()
  const small = useSmall()
  const { setDay, ask, sheets } = useCashSheets()
  const { data: accounts } = useCashAccounts()
  const can = ['owner', 'manager'].includes(useAuth((s) => s.me?.user.role) ?? '')
  const [whole, setWhole] = useState(true)
  const [period, setPeriod] = useState<Period>(() => periodOf('month'))
  const [account, setAccount] = useState('')
  const [only, setOnly] = useState<Only>('all')
  const query = [whole ? '' : periodQuery(period), account ? `account_id=${account}` : ''].filter(Boolean).join('&')
  const url = query ? `?${query}` : ''
  const { data, error, refetch } = useGet<Days>(['cash-days', query], `/api/v1/cash-days${url}`)
  const rows = useMemo(() => (data?.days ?? []).filter((d) => fits(d, only)), [data, only])
  const line = useMemo(() => [...(data?.days ?? [])].reverse(), [data])
  const money = (get: (d: DayRow) => string, tone: (v: number) => string) => ({ get: (d: DayRow) => amt(get(d)), cell: (d: DayRow) => <span className={`num ${tone(num(get(d)))}`} dir="ltr">{signed(get(d))}</span>, num: true })
  const cols: Col<DayRow>[] = [
    { key: 'date', label: 'cd.date', get: (d) => d.date, date: true },
    { key: 'opening', label: 'cd.was', ...money((d) => d.opening, (v) => (v < 0 ? 'text-payable' : 'text-ink')), main: 3 },
    { key: 'in', label: 'cd.cameIn', ...money((d) => d.cash_in, () => 'text-in'), main: 1 },
    { key: 'out', label: 'cd.wentOut', ...money((d) => d.cash_out, () => 'text-out'), main: 1 },
    { key: 'expected', label: 'cd.shouldBe', ...money((d) => d.expected, (v) => (v < 0 ? 'text-payable' : 'text-ink')), main: 0 },
    { key: 'counted', label: 'cd.counted', get: (d) => amt(d.counted), money: true, main: 2 },
    { key: 'difference', label: 'cd.difference', get: (d) => amt(d.difference), cell: (d) => (d.difference === null ? null : <span className={`num ${Math.round(num(d.difference)) ? 'text-payable' : 'text-ok'}`} dir="ltr">{signed(d.difference)}</span>), num: true, main: 3 },
    { key: 'status', label: 'cd.status', get: (d) => pick(`cd.st.${d.status}`), cell: (d) => <StatusChip d={d} />, main: 4 },
  ]
  const box = (k: string, n: number, tone: string, f: Only) => <button key={k} type="button" onClick={() => setOnly(f)} className="card tap flex min-w-0 flex-col gap-0.5 p-3 text-start"><span className={`num text-xl ${tone}`} data-testid={`cd-n-${f}`}>{n}</span><span className={`text-muted ${small}`}>{pick(k)}</span></button>
  return (
    <div className="flex flex-col gap-3" data-testid="cd-days">
      <div className="pills flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={whole} onClick={() => setWhole(true)} className={pillCls(whole, small)} data-testid="cd-whole">{pick('cd.span.start')}</button>
        <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)} className={pillCls(!whole, small)} data-testid="cd-dates">{pick('cd.pickDates')}</button>
      </div>
      {whole ? null : <PeriodPicker value={period} onChange={setPeriod} />}
      {(accounts?.length ?? 0) > 1 ? (
        <div className="pills flex flex-wrap gap-1.5" role="group">
          <button type="button" aria-pressed={!account} onClick={() => setAccount('')} className={pillCls(!account, small)}>{pick('cd.allAccounts')}</button>
          {(accounts ?? []).map((a) => <button key={a.id} type="button" aria-pressed={account === a.id} onClick={() => setAccount(a.id)} className={pillCls(account === a.id, small)}>{ur && a.name_ur ? a.name_ur : a.name}</button>)}
        </div>
      ) : null}
      {!data ? <Pending error={error} retry={refetch} /> : (
        <>
          <MoneySum f={data.totals} first="cd.atStart" last="cd.atEnd" testid="cd-days-sum" />
          <div className="grid grid-cols-3 gap-2">
            {box('cd.daysClosed', data.days_closed, 'text-ok', 'closed')}
            {box('cd.daysOpen', data.days_open, data.days_open ? 'text-warn' : 'text-ink', 'open')}
            {box('cd.daysNotebook', data.notebook.days, 'text-get', 'notebook')}
          </div>
          {data.notebook.days ? <span className={`text-muted ${small}`}>{pick('cd.notebookApart')} <span className="num text-in" dir="ltr">+{rs(data.notebook.cash_in)}</span> · <span className="num text-out" dir="ltr">−{rs(data.notebook.cash_out)}</span></span> : null}
          {line.length > 1 ? (
            <div className="card flex flex-col gap-2 p-3">
              <span className="flex items-center gap-1"><BiLabel text="cd.chart" size="sm" bold /><Help term="cashDays.days" size="sm" /></span>
              <Lines testid="cd-chart" labels={line.map((d) => fmtDate(d.date).slice(0, 5))} series={[{ label: pick('cd.cameIn'), color: 'rgb(var(--a-in-fill))', values: line.map((d) => num(d.cash_in)) }, { label: pick('cd.wentOut'), color: 'rgb(var(--a-out-fill))', values: line.map((d) => num(d.cash_out)), dash: true }]} />
            </div>
          ) : null}
          <Reasons came={data.came_in} went={data.went_out} />
          <div className="flex flex-wrap items-center gap-2">
            {can ? <><BiButton text="cd.close" size="md" icon={<ClipboardCheck size={18} />} onClick={() => ask('close')} /><BiButton text="cd.notebookAdd" size="md" variant="secondary" icon={<BookOpen size={18} />} onClick={() => ask('notebook')} /></> : null}
            <BiButton text="cd.opening" size="md" variant="secondary" icon={<History size={18} />} onClick={() => ask('opening')} data-testid="cd-history" />
            <DownloadButton path={`/api/v1/exports/cash-days${url}`} name="cash-days" compact />
          </div>
          <div className="pills flex flex-wrap gap-1.5" role="group">
            {ONLY.map((f) => <button key={f} type="button" aria-pressed={only === f} onClick={() => setOnly(f)} className={pillCls(only === f, small)} data-testid={`cd-only-${f}`}>{pick(`cd.only.${f}`)}</button>)}
          </div>
          <span className={`text-muted ${small}`}>{t('cd.nDays', { n: rows.length })}</span>
          {!rows.length ? <Empty text="cd.noDays" /> : (
            <ListView
              id="cash-days" rows={rows} cols={cols} rowKey={(d) => d.date} onOpen={(d) => setDay(d.date)}
              actions={(d) => (!can ? null : d.status === 'notebook' ? <RowBtn Icon={Pencil} label="cd.editNotebook" onClick={() => ask('notebook', d.date)} /> : <RowBtn Icon={ClipboardCheck} label={d.counted === null ? 'cd.close' : 'dayc.recount'} onClick={() => ask('close', d.date)} testid="cd-row-count" />)}
            >
              {(sorted) => (
              <div className="flex flex-col gap-2">
                {sorted.map((d) => (
                  <button key={d.date} type="button" onClick={() => setDay(d.date)} className="card tap flex flex-col gap-2 p-3 text-start" data-testid="cd-day-card">
                    <span className="flex w-full items-center justify-between gap-2"><span className="num text-base text-ink" dir="ltr">{fmtDate(d.date)}</span><StatusChip d={d} /></span>
                    <span className="grid w-full grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                      {([['cd.was', d.opening, num(d.opening) < 0 ? 'text-payable' : 'text-see'], ['cd.cameIn', d.cash_in, 'text-in'], ['cd.wentOut', d.cash_out, 'text-out'], ['cd.shouldBe', d.expected, num(d.expected) < 0 ? 'text-payable' : 'text-ink']] as const).map(([k, v, tone]) => <span key={k} className="flex flex-col"><span className={`text-muted ${small}`}>{pick(k)}</span><span className={`num text-base ${tone}`} dir="ltr">{signed(v)}</span></span>)}
                    </span>
                    <CountLine f={d} />
                  </button>
                ))}
              </div>
              )}
            </ListView>
          )}
        </>
      )}
      {sheets}
    </div>
  )
}

/** the same day on the daily hisaab: what was there, came, went, should be — and closing it */
export function DayMoney({ date }: { date: string }) {
  const { setDay, ask, sheets } = useCashSheets()
  const { data } = useGet<DayFull>(['cash-day', date], `/api/v1/cash-days/day/${date}`)
  if (!data) return null
  const d = data.day
  return (
    <section className="flex flex-col gap-2" data-testid="cd-hisaab">
      <span className="flex flex-wrap items-center gap-2"><BiLabel text="cd.hisaab" size="md" bold /><Help term="cashDays.sum" size="sm" /><StatusChip d={d} /></span>
      <MoneySum f={d} testid="cd-hisaab-sum" />
      <CountLine f={d} />
      <div className="grid gap-2 sm:grid-cols-2">
        {d.status === 'notebook' ? null : <BiButton text={d.counted === null ? 'cd.close' : 'dayc.recount'} icon={<ClipboardCheck size={20} />} variant={d.counted === null ? 'primary' : 'secondary'} full onClick={() => ask('close', date)} data-testid="cd-hisaab-close" />}
        <BiButton text="cd.seeDay" icon={<CalendarCheck size={20} />} variant="secondary" full onClick={() => setDay(date)} data-testid="cd-hisaab-day" />
      </div>
      {sheets}
    </section>
  )
}
