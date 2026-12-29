import PayReceipt from '@/components/PayReceipt'
import { useState, type FormEvent } from 'react'
import Say from '@/components/Say'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import { isQueued } from '@/lib/offline'
import GoodsInstead from '@/components/GoodsInstead'
import PayPicker, { newPay, payInfo, payReady, remitPkr, type PayState } from '@/components/PayPicker'
import SplitPay, { newSplit, splitParts, splitReady, type SplitState } from '@/components/SplitPay'
import Help from '@/components/Help'
import { ErrorText, MoneyText } from '@/components/ui'
import { useDocMutation } from '@/lib/queries'
import { uid } from '@/lib/id'
import type { Party, Payment } from '@/lib/types'
import { isoDay, withCur } from '@/lib/format'
import WaShare from '@/components/WaShare'

/** owner 2026-10-30: a payment for one specific bill (one phone) — allocated to it, up to what is left */
export interface Allocation { document_type: 'invoice' | 'purchase' | 'repair'; document_id: string; document_no: string; remaining: number }

/** `lending` = len-den (docs/32): money given / taken with no bill, never put on a bill when it is made */
/** `amount`: prefilled (an open balance with no bill behind it); `noAllocation`: the money is for
 *  something that is not a bill (a lab charge, a return credit), so it must not be put on another
 *  bill of the same person; one Idempotency-Key per form, so a retry posts it once (ADR-058) */
export default function PaymentForm({ party, direction, onDone, allocation, allocations, lending, amount: start, noAllocation }: { party: Party; direction: 'in' | 'out'; onDone: (p: Payment) => void; allocation?: Allocation; allocations?: Allocation[]; lending?: boolean; amount?: number; noAllocation?: boolean }) {
  const { pick } = useLang()
  // owner 2026-11-13: several bills at once (a brand's or a model's phones); a bill shared by two
  // phones comes once with both remainders, never more than the bill has left
  const many = (() => {
    if (!allocations?.length) return null
    const by = new Map<string, Allocation>()
    for (const a of allocations) { const x = by.get(a.document_id); by.set(a.document_id, x ? { ...x, remaining: x.remaining + a.remaining } : { ...a }) }
    return [...by.values()]
  })()
  const manyTotal = many ? Math.round(many.reduce((t, a) => t + a.remaining, 0) * 100) / 100 : 0
  const [amount, setAmount] = useState(allocation ? String(allocation.remaining) : many ? String(manyTotal) : start ? String(start) : '')
  const [idem] = useState(uid)
  // cash / online / cheque / from abroad, the same as on a sale (owner 2026-10-28)
  const [pay, setPay] = useState<PayState>(() => newPay())
  // ADR-211: given / taken in several ways (some cash, some bank) — a payment per way
  const [split, setSplit] = useState<SplitState>(newSplit)
  const splitHere = ['cash', 'online', 'cheque'].includes(pay.method) && Number(amount) > 0
  const splitOn = split.on && splitHere
  const [notes, setNotes] = useState('')
  const [due, setDue] = useState('')
  // owner 2026-11-26 (ADR-136): an entry made late can carry the day it really happened
  const [day, setDay] = useState('')
  const [results, setResults] = useState<Payment[] | null>(null)
  const result = results ? results[results.length - 1] : null
  // ADR-164: a phone or an item instead of money — taken from him, or given to him
  const [goods, setGoods] = useState(false)
  const [queued, setQueued] = useState(false)
  const m = useDocMutation<Record<string, unknown>, Payment | Payment[]>('POST', (b) => (b.parts ? '/api/v1/payments/split' : '/api/v1/payments'), undefined, { kind: 'payment', label: (b) => `${pick(lending ? (direction === 'in' ? 'lending.take' : 'lending.give') : direction === 'in' ? 'pay.in' : 'pay.out')} · ${party.name} · ${withCur(Number((b as { amount?: number }).amount ?? 0).toLocaleString('en-US'))}` }, { key: () => idem })

  async function submit(e: FormEvent) {
    e.preventDefault()
    let alloc = allocation ? [{ document_type: allocation.document_type, document_id: allocation.document_id, amount: Math.min(Number(amount), allocation.remaining) }] : undefined
    if (many) {
      // oldest bill first, each up to what it has left; anything more stays on the khata
      let left = Number(amount)
      alloc = []
      for (const a of many) { if (left <= 0) break; const x = Math.min(left, a.remaining); if (x > 0) alloc.push({ document_type: a.document_type, document_id: a.document_id, amount: Math.round(x * 100) / 100 }); left -= x }
    }
    const res = await m.mutateAsync({ party_id: party.id, direction, amount: Number(amount), payment: splitOn ? undefined : payInfo(pay), parts: splitOn ? splitParts(split, Number(amount)) : undefined, notes: notes || undefined, allocations: alloc ?? (noAllocation ? [] : undefined), purpose: lending ? 'lending' : undefined, due_date: lending && due ? due : undefined, date: day || undefined })
    if (isQueued(res)) {
      setQueued(true)
      return
    }
    setResults(Array.isArray(res) ? res : [res])
  }

  if (queued) return <BiAlert text="offline.queued" kind="info" />

  if (results && result) {
    const allocs = results.flatMap((r) => r.allocations)
    const unalloc = results.reduce((s, r) => s + Number(r.unallocated || 0), 0)
    return (
      <div className="flex flex-col gap-3">
        <BiLabel text="pay.saved" size="lg" bold tone="text-emerald-deep" />
        {results.map((r) => (
          <div key={r.id} className="card flex items-center justify-between" data-testid="pay-saved-row">
            <span className="text-sm text-muted">{r.no}{results.length > 1 ? ` · ${pick(r.method === 'cash' ? 'counter.cash' : `paym.${r.method}`)}${r.payment?.bank ? ` · ${r.payment.bank}` : ''}` : ''}</span>
            <MoneyText value={r.amount} tone="ink" size="lg" />
          </div>
        ))}
        {allocs.length ? (
          <div className="card text-sm">
            <span className="flex items-center gap-1"><BiLabel text="pay.allocated" size="sm" tone="text-muted" /><Help term="payment.allocated" size="sm" /></span>
            {allocs.map((a, i) => (
              <div key={`${a.document_id}-${i}`} className="flex justify-between py-1" dir="ltr">
                <span>{a.document_no}</span>
                <MoneyText value={a.amount} tone="ink" size="sm" />
              </div>
            ))}
          </div>
        ) : null}
        {unalloc > 0 && !lending ? (
          <div className="flex items-center gap-1 text-sm text-muted">
            {pick('pay.unallocated')}<Help term="payment.advance" size="sm" />: <MoneyText value={unalloc} tone="ink" size="sm" />
          </div>
        ) : null}
        <div className="card flex items-center justify-between">
          <span className="flex items-center gap-1"><BiLabel text="party.balance" size="sm" tone="text-muted" /><Help term="payment.balance" size="sm" /></span>
          <MoneyText value={result.party_balance_after} />
        </div>
        {results.map((r) => (
          <div key={r.id} className="flex flex-col gap-2">
            <PayReceipt id={r.id} big={results.length === 1} />
            <WaShare kind="payment" id={r.id} />
          </div>
        ))}
        <BiButton text="common.done" full onClick={() => onDone(result)} />
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {/* ADR-112: what this form is for, in the shopkeeper's words */}
      <Say k={lending ? (direction === 'in' ? 'say.lendIn' : 'say.lendOut') : direction === 'in' ? 'say.got' : 'say.gave'} className="rounded-2xl bg-ground px-3 py-2 text-ink" />
      <div className="card flex items-center justify-between">
        <div>
          <div className="font-semibold">{party.name}</div>
          <div className="text-xs text-muted" dir="ltr">
            {party.phone}
          </div>
        </div>
        {party.balance === null ? null : <span className="flex items-center gap-1"><MoneyText value={party.balance} /><Help term="payment.balance" size="sm" /></span>}
      </div>
      {allocation ? (
        <div className="flex items-center justify-between rounded-2xl bg-khata px-4 py-3 text-khata-fg">
          <span className="flex flex-col"><span className="flex items-center gap-1"><BiLabel text="unit.forBill" size="sm" tone="text-current" /><span className="[&_button]:text-current"><Help term="payment.forBill" size="sm" /></span></span><span className="font-bold" dir="ltr">{allocation.document_no}</span></span>
          <span className="flex flex-col items-end"><BiLabel text={direction === 'in' ? 'unit.stillToGet' : 'unit.stillToPay'} size="sm" tone="text-current" /><span className="num text-lg" dir="ltr">{allocation.remaining.toLocaleString('en-US')}</span></span>
        </div>
      ) : null}
      {many ? (
        <div className="flex items-center justify-between rounded-2xl bg-khata px-4 py-3 text-khata-fg" data-testid="pay-many">
          <span className="flex flex-col"><span className="flex items-center gap-1"><BiLabel text="unit.forBills" size="sm" tone="text-current" /><span className="[&_button]:text-current"><Help term="payment.forBill" size="sm" /></span></span><span className="font-bold" dir="ltr">{many.map((a) => a.document_no).join(', ')}</span></span>
          <span className="flex flex-col items-end"><BiLabel text={direction === 'in' ? 'unit.stillToGet' : 'unit.stillToPay'} size="sm" tone="text-current" /><span className="num text-lg" dir="ltr">{manyTotal.toLocaleString('en-US')}</span></span>
        </div>
      ) : null}
      {/* ADR-188: old udhaar typed here as money paid pulled a shop's cash far below zero */}
      {direction === 'out' && !allocation && !many ? <BiLabel text="cd.payOldHint" size="sm" tone="text-muted" /> : null}
      {lending ? <span className="flex items-center gap-1"><BiLabel text={direction === 'in' ? 'lending.formHintIn' : 'lending.formHintOut'} size="sm" tone="text-muted" /><Help term="payment.lending" size="sm" /></span> : null}
      <BiInput label="common.amount" help={lending ? <Help term="payment.lendAmount" size="sm" /> : <Help term="payment.amount" size="sm" />} type="number" inputMode="decimal" min={1} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus hint={allocation && Number(amount) > allocation.remaining ? 'unit.moreThanLeft' : undefined} />
      <span className="flex items-center gap-1"><BiLabel text="pay.method" size="md" tone="text-muted" /><Help term="common.method" size="sm" /></span>
      <PayPicker goods={allocation || many ? undefined : () => setGoods(!goods)} goodsOn={goods} value={pay} onChange={(p) => { setGoods(false); setPay(p); if (p.method === 'remittance' && remitPkr(p) > 0) setAmount(String(remitPkr(p))) }} udhaar={false} remittance={direction === 'in'} />
      {splitHere && !goods ? <SplitPay value={split} onChange={setSplit} total={Number(amount)} /> : null}
      {goods ? <GoodsInstead dir={direction === 'in' ? 'take' : 'give'} where="khata" party={party} /> : null}
      {lending ? <BiInput label="lending.dueDate" help={<Help term="payment.lendDue" size="sm" />} type="date" value={due} onChange={(e) => setDue(e.target.value)} dir="ltr" /> : null}
      <BiInput label="pkh.e.date" hint="pkh.e.dateHint" type="date" value={day} max={isoDay(0)} onChange={(e) => setDay(e.target.value)} dir="ltr" data-testid="pay-date" />
      <BiInput label="common.notes" help={<Help term="common.notes" size="sm" />} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <ErrorText error={m.error} />
      <BiButton type="submit" text={lending ? (direction === 'in' ? 'lending.saveTake' : 'lending.saveGive') : direction === 'in' ? 'party.receive' : 'party.pay'} full loading={m.isPending} disabled={splitOn ? !splitReady(split, Number(amount)) : !payReady(pay)} act={direction === 'in' ? 'in' : 'out'} />
    </form>
  )
}
