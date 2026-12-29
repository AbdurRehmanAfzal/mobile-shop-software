/** One customer's fee payments in the control room (owner 2026-12-28, ADR-205): every payment —
 *  waiting, approved, refused, taken back — with its receipt on both papers; a waiting one is
 *  approved, refused or changed; any one's words (how, reference, day, note) are fixed in place;
 *  an approved one entered wrong is corrected (taken back and entered again, with a reason) or
 *  undone (the shop gets back exactly the package and end date it had). Every figure and every
 *  check is the server's; nothing here adds up or decides. */

import { Check, Pencil, RotateCcw, Undo2, Wrench, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import FeeReceipt from '@/components/FeeReceipt'
import SplitPay, { newSplit, splitReady, splitWays, type SplitState } from '@/components/SplitPay'
import { Chip, ErrorText, Loading, MoneyText, Sheet, fmtDate } from '@/components/ui'
import ListView, { RowBtn, amt, type Col } from '@/components/ListView'
import { api } from '@/lib/api'
import { isoDay, withCur } from '@/lib/format'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { monthsWord } from '@/features/more/PackagePicker'

export interface FeeRow {
  id: string; shop_id: string; shop_name: string; plan: string; amount: string; method: string; reference: string | null; proof_path: string | null; months: number; note: string | null
  status: 'pending' | 'approved' | 'rejected' | 'void'; decision_note: string | null; created_at: string; paid_on?: string | null; receipt_no?: string | null; to_dues?: string; fee_due?: string
  order?: { plan: string; months: number; years: number; discount_pct: number; total: string; extras: string[] } | null
  period_from?: string | null; period_to?: string | null; voided_at?: string | null; void_reason?: string | null; replaces_no?: string | null; undo_block?: 'changed' | 'old' | null
}
interface Quote { months: number; total: string; recurring: string; discount: string; discount_pct: number; saved?: string; per_month?: string }
interface ShopLite { id: string; plan: string; fee_due?: string }

const PAID = ['basic', 'pro', 'chain'] as const
const MONTHS = [1, 2, 3, 6, 12]
const rs = (v: string | number) => withCur(Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 }))
const tone = (s: FeeRow['status']) => (s === 'approved' ? 'ok' : s === 'pending' ? 'warn' : 'bad')

/** package + months, priced by the server for this shop (its own fee, special price, sale) */
type Order = { plan: string; months: number; modules: string[] }
interface Catalogue { modules: Record<string, { en: string; ur: string }>; plans: Record<string, string[]> }

function OrderPick({ shop, value, onChange, quote }: { shop: ShopLite; value: Order; onChange: (v: Order) => void; quote: Quote | null }) {
  const { pick, ur, cls } = useLang()
  const { data: cat } = useGet<Catalogue>(['admin-modules'], '/api/v1/admin/modules')
  // modules beyond the package, priced per month by the server (one not sold alone costs nothing)
  const extra = cat ? Object.keys(cat.modules).filter((k) => !(cat.plans[value.plan] ?? []).includes(k)) : []
  const pill = (on: boolean) => `tap h-10 rounded-full border-2 px-3.5 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`
  return (
    <div className="flex flex-col gap-2" data-testid="fee-order-pick">
      <div className="pills flex flex-wrap gap-1.5">
        {PAID.map((p) => <button key={p} type="button" aria-pressed={value.plan === p} onClick={() => onChange({ ...value, plan: p, modules: [] })} className={pill(value.plan === p)} data-testid={`fo-plan-${p}`}>{pick(`fees.pick.pkg.${p}`)}{p === shop.plan ? ' ✓' : ''}</button>)}
      </div>
      {extra.length ? (
        <div className="pills flex flex-wrap gap-1.5" data-testid="fo-modules">
          {extra.map((k) => { const on = value.modules.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => onChange({ ...value, modules: on ? value.modules.filter((x) => x !== k) : [...value.modules, k] })} className={`tap h-9 rounded-full border px-3 font-semibold ${on ? 'border-emerald bg-emerald-tint text-emerald-deep' : 'border-line bg-surface text-muted'} ${ur ? cls('sm') : 'text-xs'}`} data-testid={`fo-mod-${k}`}>+ {pick(`modules.${k}`)}</button> })}
        </div>
      ) : null}
      <div className="pills flex flex-wrap items-center gap-1.5">
        {MONTHS.map((m) => <button key={m} type="button" aria-pressed={value.months === m} onClick={() => onChange({ ...value, months: m })} className={pill(value.months === m)} data-testid={`fo-months-${m}`}>{monthsWord(pick, m)}</button>)}
        <input type="number" inputMode="numeric" min={1} max={60} value={value.months} onChange={(e) => onChange({ ...value, months: Math.min(60, Math.max(1, Math.round(Number(e.target.value) || 1))) })} className="num h-10 w-20 rounded-full border-2 border-line bg-surface text-center font-bold" dir="ltr" aria-label={pick('fees.months')} data-testid="fo-months" />
      </div>
      {quote ? (
        <div className={`flex flex-col gap-0.5 rounded-xl bg-ground px-3 py-2 ${ur ? cls('sm') : 'text-xs font-semibold'}`} data-testid="fo-quote">
          <span>{pick('fpay.quote').replace('{{n}}', monthsWord(pick, quote.months)).replace('{{total}}', rs(quote.total))}</span>
          {Number(quote.discount) ? <span className="text-emerald-deep">{pick('fees.pick.sum.discount').replace('{{n}}', String(quote.discount_pct))}: − {rs(quote.discount)}</span> : null}
          {Number(quote.saved ?? 0) ? <span className="text-emerald-deep">{pick('fees.pick.sum.saved')}: {rs(quote.saved ?? 0)}</span> : null}
        </div>
      ) : null}
    </div>
  )
}

function useQuote(shopId: string, o: Order, on: boolean): Quote | null {
  const { plan, months, modules } = o
  const [q, setQ] = useState<{ key: string; quote: Quote } | null>(null)
  const key = `${shopId}|${plan}|${months}|${modules.join(',')}`
  useEffect(() => {
    if (!on) return
    let stale = false
    const t = window.setTimeout(() => {
      api<Quote>('POST', `/api/v1/admin/shops/${shopId}/quote`, { plan, modules, addons: [], months })
        .then((r) => { if (!stale) setQ({ key, quote: r }) })
        .catch(() => undefined)
    }, 250)
    return () => { stale = true; window.clearTimeout(t) }
    // the key holds the plan, months and modules
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key])
  return on && q?.key === key ? q.quote : null
}

/** a payment received by hand: the package and months priced by the server, the amount suggested */
export function RecordPayment({ shop, onDone }: { shop: ShopLite; onDone: () => void }) {
  const { pick, ur, cls } = useLang()
  const start = (PAID as readonly string[]).includes(shop.plan) ? shop.plan : 'basic'
  const [o, setO] = useState<Order>({ plan: start, months: 1, modules: [] })
  const [withOrder, setWithOrder] = useState(true)
  const [f, setF] = useState({ amount: '', method: 'cash', reference: '', paid_on: isoDay(0), note: '' })
  // ADR-211 (owner 2026-12-30): the fee given in several ways — some cash, some to the bank
  const [split, setSplit] = useState<SplitState>(newSplit)
  const quote = useQuote(shop.id, o, withOrder)
  const owed = Number(shop.fee_due ?? 0)
  const amount = f.amount !== '' ? f.amount : quote ? String(Number(quote.total) + owed) : ''
  const save = useDocMutation<Record<string, unknown>, FeeRow>('POST', () => `/api/v1/admin/shops/${shop.id}/payments`)
  const inv = useInvalidate()
  return (
    <section className="card flex flex-col gap-3" data-testid="record-pay">
      <span className="flex items-center gap-1"><BiLabel text="admin.recordPayment" size="md" bold /><Help term="admin.recordPayment" size="sm" /></span>
      <BiLabel text="fpay.recordHint" size="sm" tone="text-muted" />
      <label className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2">
        <input type="checkbox" checked={withOrder} onChange={(e) => setWithOrder(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--emerald))]" data-testid="fo-with-order" />
        <span className={`flex-1 font-semibold ${ur ? cls('sm') : 'text-sm'}`}>{pick('fpay.withOrder')}</span>
      </label>
      {withOrder ? <OrderPick shop={shop} value={o} onChange={(v) => { setO(v); setF({ ...f, amount: '' }) }} quote={quote} /> : (
        <BiInput label="fees.months" help={<Help term="admin.payMonths" size="sm" />} type="number" inputMode="numeric" min={0} max={60} value={String(o.months)} onChange={(e) => setO({ ...o, months: Math.max(0, Number(e.target.value) || 0) })} className="num" />
      )}
      <div className="grid grid-cols-2 gap-2">
        <BiInput label="fees.amount" help={<Help term="admin.payAmount" size="sm" />} type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="num" data-testid="pay-amount" />
        {split.on ? null : <BiInput label="fees.method" help={<Help term="admin.payMethod" size="sm" />} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} />}
        {split.on ? null : <BiInput label="fees.reference" help={<Help term="tid" size="sm" />} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} dir="ltr" />}
        <BiInput label="admin.paidOn" help={<Help term="admin.paidOn" size="sm" />} type="date" value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} dir="ltr" />
      </div>
      <SplitPay value={split} onChange={setSplit} total={Number(amount)} />
      {owed > 0 ? <span className={`rounded-xl bg-payable-tint px-3 py-2 font-semibold text-payable ${ur ? cls('sm') : 'text-xs'}`}>{pick('admin.credit.clearsFirst').replace('{{n}}', rs(owed))}</span> : null}
      <ErrorText error={save.error} />
      {save.data ? <BiAlert text={{ en: `${pick('admin.receipt')} ${save.data.receipt_no ?? ''}`, ur: `${pick('admin.receipt')} ${save.data.receipt_no ?? ''}`, roman: `${pick('admin.receipt')} ${save.data.receipt_no ?? ''}` }} kind="success" /> : null}
      {save.data ? <FeeReceipt id={save.data.id} no={save.data.receipt_no} admin /> : null}
      <BiButton text="admin.recordPayment" full disabled={!Number(amount) || (split.on && !splitReady(split, Number(amount)))} loading={save.isPending} onClick={async () => {
        await save.mutateAsync({ amount: Number(amount), method: f.method || 'cash', months: o.months, reference: f.reference || null, paid_on: f.paid_on || null, note: f.note || null, order: withOrder ? { plan: o.plan, modules: o.modules, addons: [], months: o.months } : null, parts: splitWays(split, Number(amount)) })
        setF({ ...f, amount: '', reference: '' })
        setSplit(newSplit())
        inv('admin-shops', 'fee-stats', 'admin-shop', 'shop-fees', 'prov-overview', 'prov-pays')
        onDone()
      }} data-testid="record-payment" />
    </section>
  )
}

type Mode = { kind: 'edit' | 'correct' | 'void'; row: FeeRow } | null

/** every payment of one customer, with what can be done to each */
export function FeeHistory({ shop, onChanged }: { shop: ShopLite; onChanged: () => void }) {
  const { pick, ur, cls } = useLang()
  const { data, isLoading, refetch } = useGet<FeeRow[]>(['shop-fees', shop.id], `/api/v1/admin/shops/${shop.id}/fee-payments`)
  const [mode, setMode] = useState<Mode>(null)
  const inv = useInvalidate()
  const small = ur ? cls('sm') : 'text-xs'
  const done = () => { setMode(null); void refetch(); inv('admin-shops', 'fee-stats', 'fee-pending', 'admin-shop', 'prov-overview', 'prov-pays'); onChanged() }
  const decide = async (r: FeeRow, action: 'approve' | 'reject') => {
    const note = action === 'reject' ? window.prompt(pick('admin.rejectWhy')) ?? '' : null
    if (action === 'reject' && !note) return
    await api('POST', `/api/v1/admin/fee-payments/${r.id}/${action}`, action === 'approve' ? {} : { note })
    done()
  }
  const btn = `tap flex h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 font-bold ${ur ? cls('sm') : 'text-xs'}`
  // ADR-208: cards or a table; the table's buttons are the card's own (receipt, approve, reject, edit, correct, undo)
  const cols: Col<FeeRow>[] = [
    { key: 'number', label: 'lv.c.number', get: (r) => r.receipt_no, ltr: true },
    { key: 'status', label: 'lv.c.status', get: (r) => r.status, cell: (r) => <Chip text={`fees.status.${r.status}`} tone={tone(r.status)} />, main: 0 },
    { key: 'amount', label: 'lv.c.amount', get: (r) => amt(r.amount), money: true, main: 0 },
    { key: 'months', label: 'lv.c.months', get: (r) => r.months, num: true },
    { key: 'plan', label: 'lv.c.plan', get: (r) => r.order?.plan, cell: (r) => (r.order ? pick(`fees.pick.pkg.${r.order.plan}`) : null), auto: true },
    { key: 'method', label: 'lv.c.method', get: (r) => r.method },
    { key: 'reference', label: 'lv.c.reference', get: (r) => r.reference, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (r) => r.paid_on ?? r.created_at, date: true },
    { key: 'from', label: 'lv.c.periodFrom', get: (r) => (r.status === 'approved' ? r.period_from : null), date: true, auto: true },
    { key: 'to', label: 'lv.c.periodTo', get: (r) => (r.status === 'approved' ? r.period_to : null), date: true, auto: true },
    { key: 'why', label: 'lv.c.why', get: (r) => (r.status === 'void' ? r.void_reason : null), auto: true },
    { key: 'note', label: 'lv.c.note', get: (r) => r.note, auto: true },
  ]
  const acts = (r: FeeRow) => (
    <>
      <FeeReceipt id={r.id} no={null} admin />
      {r.status === 'pending' ? <>
        <RowBtn Icon={Check} label={pick('admin.approveMonths').replace('{{n}}', String(r.months))} onClick={() => void decide(r, 'approve')} solid />
        <RowBtn Icon={X} label="admin.reject" onClick={() => void decide(r, 'reject')} tone="text-del" />
      </> : null}
      {r.status !== 'void' ? <RowBtn Icon={Pencil} label="common.edit" onClick={() => setMode({ kind: 'edit', row: r })} /> : null}
      {r.status === 'approved' ? <RowBtn Icon={Wrench} label="fpay.correct" onClick={() => setMode({ kind: 'correct', row: r })} /> : null}
      {r.status !== 'void' ? <RowBtn Icon={Undo2} label="fpay.undo" onClick={() => setMode({ kind: 'void', row: r })} tone="text-del" /> : null}
    </>
  )
  return (
    <section className="card flex flex-col gap-2" data-testid="fee-history">
      <span className="flex items-center gap-1"><BiLabel text="fpay.history" size="md" bold /><Help term="admin.feeHistory" size="sm" /></span>
      {isLoading ? <Loading /> : !data?.length ? <BiLabel text="fpay.none" size="sm" tone="text-muted" /> : (
        <ListView id="control-fee-history" rows={data} cols={cols} rowKey={(r) => r.id} actions={acts} dim={(r) => r.status === 'void'}>
        {(list) => (
        <div className="divide-y divide-line">
          {list.map((r) => (
            <div key={r.id} className={`flex flex-col gap-1.5 py-3 ${r.status === 'void' ? 'opacity-70' : ''}`} data-testid="fee-history-row">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num font-bold" dir="ltr">{r.receipt_no ?? '—'}</span>
                <Chip text={`fees.status.${r.status}`} tone={tone(r.status)} />
                <span className="flex-1" />
                <MoneyText value={r.amount} tone="ink" />
              </div>
              <span className={`text-muted ${small}`}>
                {monthsWord(pick, r.months || 1)}{r.order ? ` · ${pick(`fees.pick.pkg.${r.order.plan}`)}` : ''} · {r.method}{r.reference ? <span dir="ltr"> · {r.reference}</span> : null} · <span dir="ltr">{fmtDate(r.paid_on ?? r.created_at)}</span>
              </span>
              {r.period_from && r.period_to && r.status === 'approved' ? <span className={`font-semibold text-emerald-deep ${small}`}>{pick('fees.periodSpan').replace('{{a}}', fmtDate(r.period_from)).replace('{{b}}', fmtDate(r.period_to))}</span> : null}
              {r.replaces_no ? <span className={`text-muted ${small}`}>{pick('fpay.replaces').replace('{{no}}', r.replaces_no)}</span> : null}
              {r.status === 'void' && r.void_reason ? <span className={`text-payable ${small}`}>{r.void_reason}</span> : null}
              {r.note ? <span className={`text-muted ${small}`}>{r.note}</span> : null}
              <div className="flex flex-wrap items-center gap-1.5">
                <FeeReceipt id={r.id} no={null} admin />
                {r.status === 'pending' ? <>
                  <button type="button" onClick={() => void decide(r, 'approve')} className="tap flex h-9 items-center gap-1 rounded-full bg-emerald px-3 text-xs font-bold text-white" data-testid="fh-approve"><Check size={14} />{pick('admin.approveMonths').replace('{{n}}', String(r.months))}</button>
                  <button type="button" onClick={() => void decide(r, 'reject')} className={`${btn} text-payable`}><X size={14} />{pick('admin.reject')}</button>
                </> : null}
                {r.status !== 'void' ? <button type="button" onClick={() => setMode({ kind: 'edit', row: r })} className={btn} data-testid="fh-edit"><Pencil size={14} />{pick('common.edit')}</button> : null}
                {r.status === 'approved' ? <button type="button" onClick={() => setMode({ kind: 'correct', row: r })} className={btn} data-testid="fh-correct"><Wrench size={14} />{pick('fpay.correct')}</button> : null}
                {r.status !== 'void' ? <button type="button" onClick={() => setMode({ kind: 'void', row: r })} className={`${btn} text-payable`} data-testid="fh-void"><Undo2 size={14} />{pick('fpay.undo')}</button> : null}
              </div>
            </div>
          ))}
        </div>
        )}
        </ListView>
      )}
      <Sheet open={!!mode} onClose={() => setMode(null)} title={mode?.kind === 'correct' ? 'fpay.correctTitle' : mode?.kind === 'void' ? 'fpay.undoTitle' : 'fpay.editTitle'}>
        {mode?.kind === 'edit' ? <EditFee key={mode.row.id} row={mode.row} shop={shop} onDone={done} /> : null}
        {mode?.kind === 'correct' ? <CorrectFee key={mode.row.id} row={mode.row} shop={shop} onDone={done} /> : null}
        {mode?.kind === 'void' ? <VoidFee key={mode.row.id} row={mode.row} onDone={done} /> : null}
      </Sheet>
    </section>
  )
}

function EditFee({ row, shop, onDone }: { row: FeeRow; shop: ShopLite; onDone: () => void }) {
  const waiting = row.status === 'pending'
  const [f, setF] = useState({ method: row.method, reference: row.reference ?? '', paid_on: row.paid_on ?? '', note: row.note ?? '', amount: String(Number(row.amount)) })
  const [o, setO] = useState<Order>({ plan: row.order?.plan ?? ((PAID as readonly string[]).includes(shop.plan) ? shop.plan : 'basic'), months: row.months || 1, modules: row.order?.extras ?? [] })
  const [changeOrder, setChangeOrder] = useState(false)
  const quote = useQuote(shop.id, o, waiting && changeOrder)
  const { pick, ur, cls } = useLang()
  const save = useDocMutation<Record<string, unknown>, FeeRow>('PATCH', () => `/api/v1/admin/fee-payments/${row.id}`)
  return (
    <div className="flex flex-col gap-3" data-testid="fee-edit">
      <BiLabel text={waiting ? 'fpay.editWaiting' : 'fpay.editHint'} size="sm" tone="text-muted" />
      <div className="grid grid-cols-2 gap-2">
        <BiInput label="fees.method" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} />
        <BiInput label="fees.reference" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} dir="ltr" data-testid="fe-reference" />
        <BiInput label="admin.paidOn" type="date" value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} dir="ltr" />
        {waiting ? <BiInput label="fees.amount" type="number" inputMode="numeric" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="num" /> : null}
      </div>
      <BiInput label="fpay.note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={300} />
      {waiting ? (
        <>
          <label className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2">
            <input type="checkbox" checked={changeOrder} onChange={(e) => setChangeOrder(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--emerald))]" />
            <span className={`flex-1 font-semibold ${ur ? cls('sm') : 'text-sm'}`}>{pick('fpay.changeOrder')}</span>
          </label>
          {changeOrder ? <OrderPick shop={shop} value={o} onChange={setO} quote={quote} /> : null}
        </>
      ) : null}
      <ErrorText error={save.error} />
      <BiButton text="common.save" full loading={save.isPending} onClick={async () => {
        const body: Record<string, unknown> = { method: f.method, reference: f.reference || null, paid_on: f.paid_on || null, note: f.note || null }
        if (waiting) { body.amount = Number(f.amount); if (changeOrder) body.order = { plan: o.plan, modules: o.modules, addons: [], months: o.months } }
        await save.mutateAsync(body)
        onDone()
      }} data-testid="fe-save" />
    </div>
  )
}

function CorrectFee({ row, shop, onDone }: { row: FeeRow; shop: ShopLite; onDone: () => void }) {
  const { pick, ur, cls } = useLang()
  const [o, setO] = useState<Order>({ plan: row.order?.plan ?? ((PAID as readonly string[]).includes(shop.plan) ? shop.plan : 'basic'), months: row.months || 1, modules: row.order?.extras ?? [] })
  const [withOrder, setWithOrder] = useState(!!row.order)
  const [f, setF] = useState({ amount: '', reason: '', until: '', paid_on: row.paid_on ?? '', reference: row.reference ?? '' })
  const [keep, setKeep] = useState(false)
  const quote = useQuote(shop.id, o, withOrder)
  const amount = f.amount !== '' ? f.amount : quote ? quote.total : String(Number(row.amount))
  const save = useDocMutation<Record<string, unknown>, FeeRow>('POST', () => `/api/v1/admin/fee-payments/${row.id}/correct`)
  return (
    <div className="flex flex-col gap-3" data-testid="fee-correct">
      <BiLabel text="fpay.correctHint" size="sm" tone="text-muted" />
      <span className={`rounded-xl bg-ground px-3 py-2 ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick('fpay.was').replace('{{no}}', row.receipt_no ?? '—').replace('{{amount}}', rs(row.amount)).replace('{{n}}', monthsWord(pick, row.months || 1))}</span>
      <label className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2">
        <input type="checkbox" checked={withOrder} onChange={(e) => setWithOrder(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--emerald))]" />
        <span className={`flex-1 font-semibold ${ur ? cls('sm') : 'text-sm'}`}>{pick('fpay.withOrder')}</span>
      </label>
      {withOrder ? <OrderPick shop={shop} value={o} onChange={(v) => { setO(v); setF({ ...f, amount: '' }) }} quote={quote} /> : (
        <BiInput label="fees.months" type="number" inputMode="numeric" min={0} max={60} value={String(o.months)} onChange={(e) => setO({ ...o, months: Math.max(0, Number(e.target.value) || 0) })} className="num" data-testid="fc-months" />
      )}
      <div className="grid grid-cols-2 gap-2">
        <BiInput label="fees.amount" type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="num" data-testid="fc-amount" />
        <BiInput label="fpay.until" help={<Help term="admin.feeUntil" size="sm" />} type="date" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} dir="ltr" data-testid="fc-until" />
        <BiInput label="admin.paidOn" type="date" value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} dir="ltr" />
        <BiInput label="fees.reference" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} dir="ltr" />
      </div>
      {row.undo_block ? <KeepPlan why={row.undo_block} keep={keep} setKeep={setKeep} /> : null}
      <BiInput label="fpay.reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} maxLength={200} data-testid="fc-reason" />
      <ErrorText error={save.error} />
      <BiButton text="fpay.correct" icon={<RotateCcw size={18} />} full disabled={f.reason.trim().length < 3 || !Number(amount) || (!!row.undo_block && !keep)} loading={save.isPending} onClick={async () => {
        await save.mutateAsync({ reason: f.reason, amount: Number(amount), months: o.months, until: f.until || null, paid_on: f.paid_on || null, reference: f.reference || null, keep_plan: keep, order: withOrder ? { plan: o.plan, modules: o.modules, addons: [], months: o.months } : null })
        onDone()
      }} data-testid="fc-save" />
    </div>
  )
}

function KeepPlan({ why, keep, setKeep }: { why: 'changed' | 'old'; keep: boolean; setKeep: (v: boolean) => void }) {
  const { pick, ur, cls } = useLang()
  return (
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-gold bg-gold/15 px-3 py-2.5" data-testid="fee-keep-plan">
      <span className={`font-bold ${ur ? cls('sm') : 'text-sm'}`}>{pick(`fpay.block.${why}`)}</span>
      <label className="flex items-center gap-3">
        <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--emerald))]" data-testid="fee-keep" />
        <span className={`flex-1 ${ur ? cls('sm') : 'text-sm font-semibold'}`}>{pick('fpay.keepPlan')}</span>
      </label>
    </div>
  )
}

function VoidFee({ row, onDone }: { row: FeeRow; onDone: () => void }) {
  const { pick, ur, cls } = useLang()
  const [reason, setReason] = useState('')
  const [keep, setKeep] = useState(false)
  const save = useDocMutation<Record<string, unknown>, FeeRow>('POST', () => `/api/v1/admin/fee-payments/${row.id}/void`)
  const approved = row.status === 'approved'
  return (
    <div className="flex flex-col gap-3" data-testid="fee-void">
      <BiLabel text={approved ? 'fpay.undoHint' : 'fpay.undoWaiting'} size="sm" tone="text-muted" />
      <span className={`rounded-xl bg-ground px-3 py-2 ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick('fpay.was').replace('{{no}}', row.receipt_no ?? '—').replace('{{amount}}', rs(row.amount)).replace('{{n}}', monthsWord(pick, row.months || 1))}</span>
      {approved && row.undo_block ? <KeepPlan why={row.undo_block} keep={keep} setKeep={setKeep} /> : null}
      <BiInput label="fpay.reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} data-testid="fv-reason" />
      <ErrorText error={save.error} />
      <BiButton text="fpay.undo" icon={<Undo2 size={18} />} variant="danger" full disabled={reason.trim().length < 3 || (approved && !!row.undo_block && !keep)} loading={save.isPending} onClick={async () => { await save.mutateAsync({ reason, keep_plan: keep }); onDone() }} data-testid="fv-save" />
    </div>
  )
}
