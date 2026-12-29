/** Super admin, one shop (owner 2026-11-09, ADR-053): give the package now and take the fee later
 *  (agreed by word with the customer). Only the provider sees this card and its notes; the shop
 *  sees the fee as unpaid / part paid / paid on its fees page and on the fee invoice. */

import { Ban, CalendarClock, Lock, MessageCircle, Pencil, Printer } from 'lucide-react'
import { useState } from 'react'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import ListView, { RowBtn, amt, type Col } from '@/components/ListView'
import { Chip, ErrorText, MoneyText, Sheet, fmtDate } from '@/components/ui'
import { openPrintable } from '@/lib/files'
import { withCur } from '@/lib/format'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { waNumber } from '@/lib/phone'

export interface Due { id: string; invoice_no: string; kind?: 'package' | 'late'; months: number; amount: string; paid: string; left: string; status: 'unpaid' | 'partial' | 'paid' | 'void'; period_from: string | null; period_to: string | null; due_on: string | null; overdue: boolean; note?: string | null; void_reason?: string | null }
export interface Dues { rows: Due[]; total: string; paid: string; left: string }

const rs = (v: string | number) => withCur(Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 }))
export const dueTone = (s: Due['status']) => (s === 'paid' ? 'ok' : s === 'partial' ? 'warn' : s === 'void' ? 'muted' : 'bad')

interface ShopLite { id: string; name: string; owner_phone: string | null; monthly_fee: string }

export default function FeeCreditCard<S extends ShopLite>({ shop, onSaved }: { shop: S; onSaved: (s: S) => void }) {
  const { pick, ur, cls } = useLang()
  const inv = useInvalidate()
  const fee = Number(shop.monthly_fee) || 0
  const [f, setF] = useState({ months: '1', amount: '', due_on: '', note: '' })
  const amount = f.amount === '' && fee ? String(fee * Math.max(1, Number(f.months) || 1)) : f.amount
  const { data: dues, refetch } = useGet<Dues>(['fee-dues', shop.id], `/api/v1/admin/shops/${shop.id}/fee-dues`)
  const give = useDocMutation<Record<string, unknown>, S>('POST', () => `/api/v1/admin/shops/${shop.id}/credit`)
  const small = ur ? cls('sm') : 'text-xs'
  const left = Number(dues?.left ?? 0)
  const [mode, setMode] = useState<{ kind: 'edit' | 'waive'; row: Due } | null>(null)
  const changed = () => { setMode(null); void refetch(); inv('admin-shops', 'prov-overview', 'prov-shops', 'admin-shop') }
  const cols: Col<Due>[] = [
    { key: 'number', label: 'lv.c.number', get: (d) => d.invoice_no, ltr: true },
    { key: 'what', label: 'lv.c.what', get: (d) => (d.kind === 'late' ? pick('fees.due.late') : `${d.months} ${pick(d.months === 1 ? 'admin.month' : 'admin.months')}`) },
    { key: 'date', label: 'lv.c.date', get: (d) => d.period_from, date: true },
    { key: 'amount', label: 'lv.c.amount', get: (d) => amt(d.amount), money: true, main: 0 },
    { key: 'paid', label: 'lv.c.paid', get: (d) => amt(d.paid), money: true },
    { key: 'left', label: 'lv.c.left', get: (d) => amt(d.left), money: 'give' },
    { key: 'promised', label: 'lv.c.promised', get: (d) => d.due_on, date: true },
    { key: 'status', label: 'lv.c.status', get: (d) => pick(`fees.due.${d.status}`), cell: (d) => <Chip text={`fees.due.${d.status}`} tone={dueTone(d.status)} /> },
    { key: 'note', label: 'lv.c.note', get: (d) => d.void_reason || d.note, off: true },
  ]
  // a fee with nothing paid against it is corrected or waived; once part is paid, undo that payment first
  const actions = (d: Due) => (d.status === 'void' ? null : (
    <>
      <RowBtn Icon={Pencil} label="admin.credit.edit" onClick={() => setMode({ kind: 'edit', row: d })} testid="due-edit" />
      {Number(d.paid) ? null : <RowBtn Icon={Ban} label="admin.credit.waive" tone="text-payable" onClick={() => setMode({ kind: 'waive', row: d })} testid="due-waive" />}
    </>
  ))

  const waText = pick('admin.credit.waText')
    .replace('{{shop}}', shop.name)
    .replace('{{total}}', rs(dues?.total ?? 0))
    .replace('{{paid}}', rs(dues?.paid ?? 0))
    .replace('{{left}}', rs(left))
  const wa = `https://wa.me/${waNumber((shop.owner_phone ?? ''))}?text=${encodeURIComponent(waText)}`

  return (
    <div className="flex flex-col gap-3" data-testid="fee-credit">
      <span className="mt-2 flex items-center gap-1"><BiLabel text="admin.credit.title" size="md" bold /><Help term="admin.credit" size="sm" /></span>
      <span className="flex items-start gap-1.5"><Lock size={14} className="mt-0.5 shrink-0 text-muted" /><BiLabel text="admin.credit.hint" size="sm" tone="text-muted" /></span>
      <div className="grid grid-cols-2 gap-2">
        <BiInput label="fees.months" help={<Help term="admin.credit.months" size="sm" />} type="number" inputMode="numeric" min={1} max={36} value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} className="num" data-testid="credit-months" />
        <BiInput label="fees.amount" help={<Help term="admin.credit.amount" size="sm" />} type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="num" data-testid="credit-amount" />
      </div>
      <BiInput label="admin.credit.dueOn" help={<Help term="admin.credit.dueOn" size="sm" />} type="date" value={f.due_on} onChange={(e) => setF({ ...f, due_on: e.target.value })} dir="ltr" />
      <BiInput label="admin.credit.note" help={<Help term="admin.credit.note" size="sm" />} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={300} data-testid="credit-note" />
      <ErrorText error={give.error} />
      <BiButton
        text="admin.credit.give"
        icon={<CalendarClock size={20} />}
        variant="secondary"
        full
        disabled={!(Number(f.months) >= 1) || !Number(amount)}
        loading={give.isPending}
        onClick={async () => {
          const r = await give.mutateAsync({ months: Number(f.months), amount: Number(amount), due_on: f.due_on || null, note: f.note || null })
          onSaved(r)
          setF({ months: '1', amount: '', due_on: '', note: '' })
          void refetch()
          inv('admin-shops', 'prov-overview', 'prov-shops')
        }}
        data-testid="credit-give"
      />
      {give.isSuccess ? <BiAlert text="admin.credit.given" kind="success" /> : null}

      {dues?.rows.length ? (
        <div className="flex flex-col gap-2" data-testid="fee-dues">
          <span className="flex items-center gap-1"><BiLabel text="admin.credit.list" size="md" bold /><Help term="admin.credit.list" size="sm" /></span>
          <ListView id="control-fee-dues" rows={dues.rows} cols={cols} rowKey={(d) => d.id} actions={actions} dim={(d) => d.status === 'void'}>
          {(list) => <div className="card divide-y divide-line p-0">
            {list.map((d) => (
              <div key={d.id} className={`flex flex-col gap-1 px-4 py-3 ${d.status === 'void' ? 'opacity-70' : ''}`} data-testid="fee-due-row">
                <div className="flex items-center gap-2">
                  <span className="flex min-w-0 flex-1 flex-col"><span className="num text-sm font-bold" dir="ltr">{d.invoice_no}</span><span className="num whitespace-nowrap text-xs text-muted" dir="ltr">{d.period_from ? fmtDate(d.period_from) : '—'} – {d.period_to ? fmtDate(d.period_to) : '—'}</span></span>
                  <Chip text={`fees.due.${d.status}`} tone={dueTone(d.status)} />
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-muted">{d.kind === 'late' ? pick('fees.due.late') : `${d.months} ${pick(d.months === 1 ? 'admin.month' : 'admin.months')}`}</span>
                  <span className="flex-1" />
                  <MoneyText value={d.amount} tone="ink" size="sm" />
                  {Number(d.paid) ? <span className="text-muted"><span className={small}>{pick('fees.due.paidPart')} </span><MoneyText value={d.paid} tone="muted" size="sm" /></span> : null}
                </div>
                {d.due_on && d.status !== 'paid' ? <span className={`${d.overdue ? 'font-bold text-payable' : 'text-muted'} ${small}`}>{pick(d.overdue ? 'fees.due.overdue' : 'fees.due.promised')} <span className="num" dir="ltr">{fmtDate(d.due_on)}</span></span> : null}
                {d.note ? <span className={`flex items-center gap-1 text-muted ${small}`}><Lock size={12} className="shrink-0" />{d.note}</span> : null}
                {d.status === 'void' && d.void_reason ? <span className={`text-payable ${small}`}>{d.void_reason}</span> : null}
                {d.status !== 'void' ? <div className="flex flex-wrap justify-end gap-2">{actions(d)}</div> : null}
              </div>
            ))}
          </div>}
          </ListView>
          <Sheet open={!!mode} onClose={() => setMode(null)} title={mode?.kind === 'waive' ? 'admin.credit.waiveTitle' : 'admin.credit.editTitle'}>
            {mode?.kind === 'edit' ? <EditDue key={mode.row.id} shopId={shop.id} row={mode.row} onDone={changed} /> : null}
            {mode?.kind === 'waive' ? <WaiveDue key={mode.row.id} shopId={shop.id} row={mode.row} onDone={changed} /> : null}
          </Sheet>
          <div className={`flex items-center justify-between rounded-2xl px-4 py-3 ${left > 0 ? 'bg-payable-tint text-payable' : 'bg-ok-tint text-ok'}`}>
            <BiLabel text={left > 0 ? 'fees.due.left' : 'fees.due.allPaid'} size="sm" bold tone="text-current" />
            {left > 0 ? <span className="num text-lg font-extrabold" dir="ltr" data-testid="credit-left">{rs(left)}</span> : null}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void openPrintable(`/api/v1/admin/shops/${shop.id}/fee-invoice`)} className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line font-bold"><Printer size={18} /> {pick('fees.due.invoice')}</button>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl bg-wa-fill font-bold text-white" data-testid="credit-wa"><MessageCircle size={18} /> {pick('admin.credit.send')}</a>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** correct a fee typed wrong (ADR-208): amount (not for a late fee), the day promised, the note */
function EditDue({ shopId, row, onDone }: { shopId: string; row: Due; onDone: () => void }) {
  const late = row.kind === 'late'
  const [f, setF] = useState({ amount: String(Number(row.amount)), due_on: row.due_on ?? '', note: row.note ?? '' })
  const save = useDocMutation<Record<string, unknown>, Dues>('PATCH', () => `/api/v1/admin/shops/${shopId}/fee-dues/${row.id}`)
  return (
    <div className="flex flex-col gap-3" data-testid="due-edit-sheet">
      <BiLabel text="admin.credit.editHint" size="sm" tone="text-muted" />
      {late ? null : <BiInput label="fees.amount" type="number" inputMode="numeric" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="num" data-testid="due-amount" />}
      <BiInput label="admin.credit.dueOn" type="date" value={f.due_on} onChange={(e) => setF({ ...f, due_on: e.target.value })} dir="ltr" />
      <BiInput label="admin.credit.note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={300} />
      <ErrorText error={save.error} />
      <BiButton text="common.save" full disabled={!late && !(Number(f.amount) > 0)} loading={save.isPending} onClick={async () => {
        const body: Record<string, unknown> = { due_on: f.due_on || null, note: f.note || null }
        if (!late) body.amount = Number(f.amount)
        await save.mutateAsync(body)
        onDone()
      }} data-testid="due-save" />
    </div>
  )
}

/** waive a fee put in by mistake (ADR-208): kept as Waived with the reason, out of every total */
function WaiveDue({ shopId, row, onDone }: { shopId: string; row: Due; onDone: () => void }) {
  const { pick, ur, cls } = useLang()
  const [reason, setReason] = useState('')
  const [back, setBack] = useState(false)
  const save = useDocMutation<Record<string, unknown>, Dues>('POST', () => `/api/v1/admin/shops/${shopId}/fee-dues/${row.id}/void`)
  return (
    <div className="flex flex-col gap-3" data-testid="due-waive-sheet">
      <BiLabel text="admin.credit.waiveHint" size="sm" tone="text-muted" />
      <span className={`num rounded-xl bg-ground px-3 py-2 ${ur ? cls('sm') : 'text-xs font-semibold'}`} dir="ltr">{row.invoice_no} · {rs(row.amount)}</span>
      {row.kind !== 'late' && row.months ? (
        <label className="flex items-start gap-3 rounded-2xl border border-line bg-surface px-3 py-2">
          <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} className="mt-1 h-5 w-5 accent-[rgb(var(--emerald))]" data-testid="due-takeback" />
          <span className="flex flex-col"><span className={`font-semibold ${ur ? cls('sm') : 'text-sm'}`}>{pick('admin.credit.takeBack')}</span><span className={`text-muted ${ur ? cls('sm') : 'text-xs'}`}>{pick('admin.credit.takeBackHint')}</span></span>
        </label>
      ) : null}
      <BiInput label="fpay.reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} data-testid="due-reason" />
      <ErrorText error={save.error} />
      <BiButton text="admin.credit.waive" icon={<Ban size={18} />} variant="danger" full disabled={reason.trim().length < 3} loading={save.isPending} onClick={async () => { await save.mutateAsync({ reason, take_back_months: back }); onDone() }} data-testid="due-waive-save" />
    </div>
  )
}
