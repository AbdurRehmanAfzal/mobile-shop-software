/** A person's len-den (docs/32): money given to / taken from them with no bill. It is a part of the
 *  one khata above; the card shows how much of it is len-den, the two buttons to record more, the
 *  entries, and — when money already given / taken could pay their open bills — an adjust button.
 *  Return dates (§7): when it is due back, a WhatsApp reminder, and changing the date. */

import PayReceipt from '@/components/PayReceipt'
import { ArrowDownLeft, ArrowUpRight, Ban, BellRing, CalendarClock, HandCoins, Pencil } from 'lucide-react'
import ListView, { RowBtn, amt, type Col } from '@/components/ListView'
import ActionButton from '@/components/ActionButton'
import MoneyDock from '@/components/MoneyDock'
import { useLaptop } from '@/lib/useMedia'
import { useAuth } from '@/lib/auth'
import { useState } from 'react'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Say from '@/components/Say'
import Help from '@/components/Help'
import DeleteWarning from '@/components/DeleteWarning'
import { ErrorText, fmtDate, Sheet } from '@/components/ui'
import PaymentForm from '@/features/payments/PaymentForm'
import { api, post } from '@/lib/api'
import { withCur } from '@/lib/format'
import { useGet, useInvalidate } from '@/lib/queries'
import PaymentEditSheet, { type EditablePayment } from '@/features/more/PaymentEditSheet'
import type { Message, Party } from '@/lib/types'
import { openExternal } from '@/lib/open'

type M = string
interface Side { amount: M; open_bills: M; free: M; from_returns?: M }
interface Entry { id: string; no: string; direction: 'in' | 'out'; amount: M; open: M; date: string; method: string; notes: string | null; status: string; due_date: string | null }
interface Due { side: 'owes_us' | 'we_owe'; amount: M; due_date: string; days_late: number; status: 'late' | 'today' | 'soon' | 'later'; reminded_at: string | null }
interface Lending { balance: M; lending: M; bills: M; lent: M; borrowed: M; settle: { in: Side; out: Side }; due: Due | null; entries: Entry[] }

const n = (v: M | number) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })

export default function PartyLending({ party }: { party: Party }) {
  const phone = !useLaptop()
  const { pick, ur, cls } = useLang()
  const { data } = useGet<Lending>(['party-lending', party.id], `/api/v1/payments/lending/${party.id}`)
  const [editing, setEditing] = useState<EditablePayment | null>(null)
  const [giving, setGiving] = useState<'in' | 'out' | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  const [done, setDone] = useState<string | null>(null)
  const [dating, setDating] = useState<Entry | null>(null)
  const [newDate, setNewDate] = useState('')
  // owner 2026-11-14: an entry put the wrong way (taken instead of given) is cancelled, and can be
  // entered again the right way with the same amount
  const [cancelling, setCancelling] = useState<Entry | null>(null)
  const [why, setWhy] = useState('')
  const [prefill, setPrefill] = useState<number | null>(null)
  const role = useAuth((x) => x.me?.user.role)
  const canCancel = role === 'owner' || role === 'manager'
  const inv = useInvalidate()
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  if (!data) return null
  const open = Number(data.lending)
  const live = (e: Entry) => e.status === 'posted'
  const cols: Col<Entry>[] = [
    { key: 'kind', label: 'lv.c.kind', get: (e) => pick(e.direction === 'out' ? 'lending.give' : 'lending.take') },
    { key: 'number', label: 'lv.c.number', get: (e) => e.no, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (e) => e.date, date: true },
    { key: 'amount', label: 'lv.c.amount', get: (e) => (e.direction === 'out' ? -1 : 1) * (amt(e.amount) ?? 0), money: true, main: 0, cell: (e) => <span className={`num font-bold ${e.direction === 'out' ? 'text-out' : 'text-in'}`} dir="ltr">{e.direction === 'out' ? '-' : '+'}{n(e.amount)}</span> },
    { key: 'backBy', label: 'lv.c.backBy', get: (e) => e.due_date, date: true, auto: true },
    { key: 'status', label: 'lv.c.status', get: (e) => (e.status === 'voided' ? pick('lending.cancelled') : null), auto: true },
    { key: 'note', label: 'lv.c.note', get: (e) => e.notes, auto: true },
  ]
  const actions = (e: Entry) => (
    <>
      {live(e) && Number(e.open) > 0 ? <RowBtn Icon={CalendarClock} label="lending.changeDate" onClick={() => { setDating(e); setNewDate(e.due_date ?? '') }} testid="lending-date" /> : null}
      <PayReceipt id={e.id} className="tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink" />
      {canCancel && live(e) ? <RowBtn Icon={Pencil} label="del.rowEdit" onClick={() => setEditing({ ...e, purpose: 'lending' })} testid="lending-edit" /> : null}
      {canCancel && live(e) ? <RowBtn Icon={Ban} label="lending.cancel" onClick={() => { setWhy(''); setErr(null); setCancelling(e) }} tone="text-del" testid="lending-cancel" /> : null}
    </>
  )
  const canSettle = Number(data.settle.in.amount) > 0 || Number(data.settle.out.amount) > 0

  async function remind() {
    setBusy(true)
    setErr(null)
    try {
      const m = await post<Message>(`/api/v1/payments/lending/${party.id}/remind`, {})
      if (m.status !== 'sent' && m.link) {
        openExternal(m.link)
        await api('POST', `/api/v1/notifications/${m.id}/mark-sent`).catch(() => undefined)
        setDone(pick('lending.reminderOpened'))
      } else setDone(pick('lending.reminderSent'))
      await inv()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(false)
    }
  }

  async function cancel(flip: boolean) {
    if (!cancelling) return
    setBusy(true)
    setErr(null)
    try {
      await post(`/api/v1/payments/${cancelling.id}/void`, { reason: why.trim() })
      await inv()
      const e = cancelling
      setCancelling(null)
      if (flip) { setPrefill(Number(e.amount)); setGiving(e.direction === 'out' ? 'in' : 'out') }
    } catch (x) {
      setErr(x)
    } finally {
      setBusy(false)
    }
  }

  async function saveDate() {
    if (!dating) return
    setBusy(true)
    setErr(null)
    try {
      await api('PATCH', `/api/v1/payments/${dating.id}/due-date`, { due_date: newDate || null })
      setDating(null)
      await inv()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(false)
    }
  }

  const due = data.due
  const dueText = !due ? null : due.status === 'late' ? `${pick('lending.dueOn').replace('{{date}}', fmtDate(due.due_date))} · ${pick('lending.lateBy').replace('{{n}}', String(due.days_late))}` : due.status === 'today' ? pick('lending.dueToday') : pick(due.side === 'we_owe' ? 'lending.weGiveBy' : 'lending.dueOn').replace('{{date}}', fmtDate(due.due_date))

  async function settle() {
    setBusy(true)
    setErr(null)
    try {
      const r = await post<{ total: M }>(`/api/v1/payments/settle/${party.id}`, {})
      setDone(pick('lending.settled').replace('{{amount}}', withCur(n(r.total))))
      await inv()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card flex flex-col gap-3" data-testid="party-lending">
      <div className="flex items-center gap-2">
        <span className="well h-10 w-10 shrink-0 bg-ground text-ink"><HandCoins size={20} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1"><BiLabel text="lending.title" size="md" bold /><Help term="lending.title" size="sm" /></span>
          <BiLabel text={open > 0 ? 'lending.theyOwe' : open < 0 ? 'lending.weOwe' : 'lending.clear'} size="sm" tone="text-muted" />
        </span>
        <span className={`num text-xl font-bold ${open > 0 ? 'text-get' : open < 0 ? 'text-payable' : 'text-muted'}`} dir="ltr" data-testid="lending-open">{open === 0 ? '0' : withCur(n(Math.abs(open)))}</span>
      </div>
      {due ? (
        <div className={`flex items-center gap-2 rounded-2xl px-3 py-2 ${due.status === 'late' ? 'bg-payable-tint text-payable' : due.status === 'later' ? 'bg-ground text-ink' : 'bg-warn-tint text-warn'}`} data-testid="lending-due">
          <CalendarClock size={16} className="shrink-0" />
          <span className={`flex-1 font-bold ${small}`}>{dueText}</span>
          {due.reminded_at ? <span className={`opacity-80 ${small}`}>{pick('lending.lastReminded').replace('{{date}}', fmtDate(due.reminded_at))}</span> : null}
          <span className="[&_button]:text-current"><Help term="lending.due" size="sm" /></span>
        </div>
      ) : null}
      {open > 0 && party.phone ? (
        <div className="flex items-center gap-1"><div className="min-w-0 flex-1"><BiButton text="lending.remind" icon={<BellRing size={18} />} variant="secondary" full loading={busy} onClick={remind} /></div><Help term="lending.remind" size="sm" /></div>
      ) : null}
      <BiLabel text="lending.hint" size="sm" tone="text-muted" />
      <Say k="say.lending" englishOnly className="text-muted" />
      {data.entries.length || Number(data.bills) !== 0 ? (
        <div className={`grid grid-cols-3 gap-2 rounded-2xl bg-ground px-3 py-2 ${small}`}>
          <span className="flex flex-col"><span className="flex items-center gap-1 text-muted">{pick('lending.lent')}<Help term="lending.lent" size="sm" /></span><span className="num font-bold" dir="ltr">{n(data.lent)}</span></span>
          <span className="flex flex-col"><span className="flex items-center gap-1 text-muted">{pick('lending.borrowed')}<Help term="lending.borrowed" size="sm" /></span><span className="num font-bold" dir="ltr">{n(data.borrowed)}</span></span>
          <span className="flex flex-col"><span className="flex items-center gap-1 text-muted">{pick('lending.fromBills')}<Help term="lending.fromBills" size="sm" /></span><span className="num font-bold" dir="ltr">{n(data.bills)}</span></span>
        </div>
      ) : null}
      {phone ? <MoneyDock buttons={[
        { title: 'lending.take', say: 'say.lendIn', tone: 'get', icon: <ArrowDownLeft size={20} />, onClick: () => setGiving('in'), testid: 'lending-take' },
        { title: 'lending.give', say: 'say.lendOut', tone: 'give', icon: <ArrowUpRight size={20} />, onClick: () => setGiving('out'), testid: 'lending-give' },
      ]} /> : <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <ActionButton tone="out" icon={<ArrowUpRight size={24} />} title="lending.give" say="say.lendOut" onClick={() => setGiving('out')} testid="lending-give" help={<Help term="lending.give" size="sm" />} />
        <ActionButton tone="in" icon={<ArrowDownLeft size={24} />} title="lending.take" say="say.lendIn" onClick={() => setGiving('in')} testid="lending-take" help={<Help term="lending.take" size="sm" />} />
      </div>}
      {canSettle ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-khata px-4 py-3 text-khata-fg" data-testid="lending-settle">
          <span className="flex items-center gap-1 [&_button]:text-current"><BiLabel text="lending.settleTitle" size="md" bold tone="text-current" /><Help term="lending.settle" size="sm" /></span>
          <Say k="say.settle" englishOnly className="opacity-90" />
          {(['in', 'out'] as const).map((d) => Number(data.settle[d].amount) > 0 ? (
            <span key={d} className={small}>{pick(d === 'in' ? 'lending.settleIn' : 'lending.settleOut').replace('{{amount}}', withCur(n(data.settle[d].amount)))}</span>
          ) : null)}
          {Number(data.settle.in.from_returns ?? 0) > 0 ? <span className={small} data-testid="lending-settle-returns">{pick('lending.settleReturn').replace('{{amount}}', withCur(n(data.settle.in.from_returns ?? 0)))}</span> : null}
          <BiButton text="lending.settle" variant="secondary" loading={busy} onClick={settle} />
        </div>
      ) : null}
      {done ? <span className={`font-bold text-in ${small}`} data-testid="lending-settled">{done}</span> : null}
      <ErrorText error={err} />
      {data.entries.length ? (
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1 pb-1"><BiLabel text="lending.entries" size="sm" tone="text-muted" bold /><Help term="lending.entries" size="sm" /></span>
          <ListView id="party-lending" rows={data.entries} cols={cols} rowKey={(e) => e.id} actions={actions} dim={(e) => e.status === 'voided'}>
          {(list) => <div className="flex flex-col divide-y divide-line" data-testid="lending-entries">{list.map((e) => (
            <div key={e.id} className={`flex items-center gap-3 py-2 ${e.status === 'voided' ? 'opacity-50 line-through' : ''}`}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{pick(e.direction === 'out' ? 'lending.give' : 'lending.take')}{e.status === 'voided' ? ` · ${pick('lending.cancelled')}` : ''}</span>
                <span className={`text-muted ${small}`}><span dir="ltr">{e.no} · {fmtDate(e.date)}</span>{e.notes ? ` · ${e.notes}` : ''}</span>
                {e.status === 'posted' && Number(e.open) > 0 ? (
                  <button type="button" onClick={() => { setDating(e); setNewDate(e.due_date ?? '') }} className={`relative z-10 mt-1 flex min-h-8 items-center gap-1 self-start text-emerald-deep underline ${small}`} data-testid="lending-date">
                    <CalendarClock size={14} />{e.due_date ? pick('lending.dueOn').replace('{{date}}', fmtDate(e.due_date)) : pick('lending.changeDate')}
                  </button>
                ) : null}
              </span>
              <span className={`num font-bold ${e.direction === 'out' ? 'text-out' : 'text-in'}`} dir="ltr">{e.direction === 'out' ? '-' : '+'}{n(e.amount)}</span>
              <PayReceipt id={e.id} />
              {/* ADR-090: correct the amount / date / note in place */}
              {canCancel && e.status === 'posted' ? <button type="button" onClick={() => setEditing({ ...e, purpose: 'lending' })} className={`tap min-h-9 shrink-0 rounded-xl border border-line px-2 font-bold text-emerald-deep ${small}`} data-testid="lending-edit">{pick('del.rowEdit')}</button> : null}
              {canCancel && e.status === 'posted' ? <button type="button" onClick={() => { setWhy(''); setErr(null); setCancelling(e) }} className={`tap min-h-9 shrink-0 rounded-xl border border-line px-2 font-bold text-payable ${small}`} data-testid="lending-cancel">{pick('lending.cancel')}</button> : null}
            </div>
          ))}</div>}
          </ListView>
        </div>
      ) : null}
      <Sheet open={dating !== null} onClose={() => setDating(null)} title="lending.changeDate">
        <div className="flex flex-col gap-3">
          <BiInput label="lending.dueDate" help={<Help term="lending.dueDate" size="sm" />} type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} dir="ltr" />
          <ErrorText error={err} />
          <BiButton text="lending.saveDate" full loading={busy} onClick={saveDate} />
        </div>
      </Sheet>
      <Sheet open={cancelling !== null} onClose={() => setCancelling(null)} title="lending.cancelTitle">
        {cancelling ? (
          <div className="flex flex-col gap-3" data-testid="lending-cancel-sheet">
            <div className="card flex items-center justify-between">
              <span className="flex flex-col"><span className="font-bold">{pick(cancelling.direction === 'out' ? 'lending.give' : 'lending.take')}</span><span className={`text-muted ${small}`} dir="ltr">{cancelling.no} · {fmtDate(cancelling.date)}</span></span>
              <span className="num text-lg font-bold" dir="ltr">{n(cancelling.amount)}</span>
            </div>
            <DeleteWarning kind="lending" />
            <BiLabel text="lending.cancelHint" size="sm" tone="text-muted" />
            <BiInput label="common.reason" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} help={<Help term="lending.cancel" size="sm" />} />
            <ErrorText error={err} />
            <BiButton text={cancelling.direction === 'in' ? 'lending.cancelAsGive' : 'lending.cancelAsTake'} full loading={busy} disabled={why.trim().length < 3} onClick={() => cancel(true)} data-testid="lending-cancel-flip" />
            <BiButton text="lending.cancelOnly" variant="secondary" full loading={busy} disabled={why.trim().length < 3} onClick={() => cancel(false)} data-testid="lending-cancel-only" />
          </div>
        ) : null}
      </Sheet>
      <Sheet open={giving !== null} onClose={() => { setGiving(null); setPrefill(null) }} title={giving === 'in' ? 'lending.take' : 'lending.give'}>
        {giving ? <PaymentForm key={`${giving}-${prefill ?? ''}`} party={party} direction={giving} lending amount={prefill ?? undefined} onDone={() => { setGiving(null); setPrefill(null) }} /> : null}
      </Sheet>
      <PaymentEditSheet p={editing} onClose={() => setEditing(null)} onDone={() => void inv()} />
    </section>
  )
}
