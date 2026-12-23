/** The month's salary and commission sheet (shopkeepers 2026-12-19, ADR-194): for every staff
 *  member the agreed salary, the commission on what he sold this month, what was already given
 *  (salary + advance expenses) and what is left. Every figure is the server's (`/staff-pay`) and
 *  nothing here posts: "Pay" only opens the live salary expense on that person. */

import { HandCoins, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import ListView, { RowBtn, amt, type Col } from '@/components/ListView'
import { ErrorText, Empty, List, Loading, MoneyText, PageHeader, Sheet } from '@/components/ui'
import { api } from '@/lib/api'
import { useCan } from '@/lib/auth'
import { formatMoney } from '@/lib/format'
import { useGet, useInvalidate } from '@/lib/queries'

type M = string
interface PayRow {
  ref: string; name: string; role: string | null; salary: M; commission_pct: M; commission_on: 'sales' | 'profit'; bills: number; sales: M; profit: M | null
  commission: M; earned: M; given: M; left: M; present: number; half: number; leave: number; absent: number
}
interface PaySheet { month: string; rows: PayRow[]; totals: Record<string, M> }
interface Terms { ref: string; name: string; salary: string; pct: string; on: 'sales' | 'profit' }

/** "2026-12" moved by whole months */
function shift(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function Fig({ label, value, testid }: { label: string; value: M | undefined; testid?: string }) {
  return (
    <div className="rounded-2xl bg-ground px-3 py-2" data-testid={testid}>
      <BiLabel text={label} size="sm" tone="text-muted" />
      <MoneyText value={value ?? '0'} tone="ink" />
    </div>
  )
}

export default function StaffPayPage() {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const inv = useInvalidate()
  const manage = useCan('manage_staff')
  const [month, setMonth] = useState('')
  const { data, isLoading } = useGet<PaySheet>(['staff-pay', month], `/api/v1/staff-pay${month ? `?month=${month}` : ''}`)
  const [terms, setTerms] = useState<Terms | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const shown = data?.month ?? month
  const pay = (r: PayRow) => nav(`/expenses?pay=${encodeURIComponent(r.ref)}${Number(r.left) > 0 ? `&amount=${Number(r.left)}` : ''}`)
  const edit = (r: PayRow) => { setError(null); setTerms({ ref: r.ref, name: r.name, salary: Number(r.salary) ? String(Number(r.salary)) : '', pct: Number(r.commission_pct) ? String(Number(r.commission_pct)) : '', on: r.commission_on }) }
  const days = (r: PayRow) => [r.present, r.half, r.leave, r.absent].some(Boolean) ? pick('spay.days').replace('{{p}}', String(r.present)).replace('{{h}}', String(r.half)).replace('{{l}}', String(r.leave)).replace('{{a}}', String(r.absent)) : null

  const cols: Col<PayRow>[] = [
    { key: 'name', label: 'lv.c.name', get: (r) => r.name },
    { key: 'salary', label: 'spay.salary', get: (r) => amt(r.salary), money: true },
    { key: 'sales', label: 'spay.sold', get: (r) => amt(r.sales), money: true },
    { key: 'bills', label: 'lv.c.bills', get: (r) => r.bills, num: true, off: true },
    { key: 'pct', label: 'spay.pct', get: (r) => (Number(r.commission_pct) ? `${Number(r.commission_pct)}% · ${pick(`spay.on.${r.commission_on}`)}` : null) },
    { key: 'commission', label: 'spay.commission', get: (r) => amt(r.commission), money: true },
    { key: 'earned', label: 'spay.earned', get: (r) => amt(r.earned), money: true },
    { key: 'given', label: 'spay.given', get: (r) => amt(r.given), money: true },
    { key: 'left', label: 'spay.left', get: (r) => amt(r.left), money: 'give', main: 0 },
    { key: 'days', label: 'spay.attendance', get: days, off: true },
  ]
  const actions = (r: PayRow) => (
    <>
      <RowBtn Icon={HandCoins} label="spay.pay" onClick={() => pay(r)} solid testid="spay-pay" />
      {manage ? <RowBtn Icon={Pencil} label="spay.terms" onClick={() => edit(r)} testid="spay-terms" /> : null}
    </>
  )

  return (
    <div className="flex flex-col gap-3" data-testid="staff-pay">
      <PageHeader title="spay.title" help={<Help term="spay.page" />} />
      <BiLabel text="spay.hint" size="sm" tone="text-muted" />
      <div className="pills flex flex-wrap items-center gap-1.5" data-testid="spay-month">
        <button type="button" onClick={() => setMonth(shift(shown, -1))} disabled={!shown} className={`tap min-h-11 rounded-2xl border border-line bg-surface px-3.5 font-bold ${ur ? cls('sm') : 'text-sm'}`} data-testid="spay-prev">{pick('spay.prev')}</button>
        <span className="num rounded-2xl bg-ink px-3.5 py-2.5 text-sm font-bold text-ground" dir="ltr" data-testid="spay-month-now">{shown}</span>
        <button type="button" onClick={() => setMonth('')} disabled={!month} className={`tap min-h-11 rounded-2xl border border-line bg-surface px-3.5 font-bold disabled:opacity-40 ${ur ? cls('sm') : 'text-sm'}`}>{pick('spay.thisMonth')}</button>
      </div>
      {isLoading || !data ? <Loading /> : !data.rows.length ? <Empty text="spay.none" /> : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="spay-totals">
            <Fig label="spay.salary" value={data.totals.salary} />
            <Fig label="spay.commission" value={data.totals.commission} />
            <Fig label="spay.given" value={data.totals.given} />
            <Fig label="spay.left" value={data.totals.left} testid="spay-total-left" />
          </div>
          <ListView id="staff-pay" rows={data.rows} cols={cols} rowKey={(r) => r.ref} actions={actions}>
            {(sorted) => (
            <List>
              {sorted.map((r) => (
                <section key={r.ref} className="flex flex-col gap-2 px-3 py-3" data-testid="spay-row">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-lg font-extrabold">{r.name}</span>
                      <span className="text-xs text-muted">{Number(r.commission_pct) ? `${Number(r.commission_pct)}% · ${pick(`spay.on.${r.commission_on}`)}` : pick('spay.noCommission')}{days(r) ? ` · ${days(r)}` : ''}</span>
                    </span>
                    <span className="flex shrink-0 gap-1.5">{actions(r)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Fig label="spay.salary" value={r.salary} />
                    <Fig label="spay.commission" value={r.commission} testid="spay-commission" />
                    <Fig label="spay.given" value={r.given} />
                    <Fig label="spay.left" value={r.left} testid="spay-left" />
                  </div>
                  <span className="text-xs text-muted">{pick('spay.soldLine').replace('{{n}}', String(r.bills)).replace('{{amount}}', formatMoney(r.sales))}</span>
                </section>
              ))}
            </List>
            )}
          </ListView>
        </>
      )}

      <Sheet open={terms !== null} onClose={() => setTerms(null)} title="spay.terms">
        {terms ? (
          <div className="flex flex-col gap-3">
            <span className="text-lg font-extrabold">{terms.name}</span>
            <BiInput label="spay.salaryField" help={<Help term="spay.salary" size="sm" />} type="number" inputMode="numeric" min={0} value={terms.salary} onChange={(e) => setTerms({ ...terms, salary: e.target.value })} className="num" autoFocus data-testid="spay-salary" />
            <BiInput label="spay.pctField" help={<Help term="spay.commission" size="sm" />} type="number" inputMode="decimal" min={0} max={100} value={terms.pct} onChange={(e) => setTerms({ ...terms, pct: e.target.value })} className="num" data-testid="spay-pct" />
            <div className="pills flex flex-wrap gap-1.5" role="group" aria-label={pick('spay.onLabel')}>
              {(['sales', 'profit'] as const).map((k) => <button key={k} type="button" aria-pressed={terms.on === k} onClick={() => setTerms({ ...terms, on: k })} className={`tap min-h-11 rounded-2xl px-3.5 font-bold ${terms.on === k ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`} data-testid={`spay-on-${k}`}>{pick(`spay.on.${k}`)}</button>)}
            </div>
            <BiLabel text="spay.termsHint" size="sm" tone="text-muted" />
            <ErrorText error={error} />
            <BiButton text="common.save" full loading={busy} disabled={Number(terms.pct || 0) > 100 || Number(terms.pct || 0) < 0 || Number(terms.salary || 0) < 0} onClick={async () => {
              setBusy(true)
              setError(null)
              try {
                await api('PUT', '/api/v1/staff-pay/terms', { ref: terms.ref, salary: Number(terms.salary || 0), commission_pct: Number(terms.pct || 0), commission_on: terms.on })
                await inv('staff-pay')
                setTerms(null)
              } catch (e) { setError(e) } finally { setBusy(false) }
            }} data-testid="spay-save" />
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
