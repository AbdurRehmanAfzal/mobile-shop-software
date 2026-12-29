/** Paid in several ways (shopkeepers 2026-12-29, ADR-211): a bill of 5,000 paid 2,000 in cash and
 *  3,000 to the bank. One switch under "How was it paid?"; when on, a row per way — its amount and
 *  its way (cash · online · cheque, with the same bank / TID details) — and the last row is always
 *  "the rest", so the parts add up by themselves. The app only helps: the server checks the sum
 *  (`parts_total`) and posts each part to its own money account.
 *  `free` (udhaar, owner 2026-12-30): nothing fixed is divided — every part is typed and what was
 *  paid now is their sum (the rest of the bill stays udhaar); `total` is then the most it may be. */

import { Banknote, Landmark, Plus, ScrollText, Split, Trash2, type LucideIcon } from 'lucide-react'
import { BiInput, BiLabel, useLang } from './Bilingual'
import Help from './Help'
import { PayExtra, newPay, payInfo, payReady, type PayMethod, type PayState } from './PayPicker'
import { withCur } from '@/lib/format'

export interface SplitRow { pay: PayState; amount: string }
export interface SplitState { on: boolean; rows: SplitRow[] }
export const MAX_PARTS = 4 // the server's paymode.MAX_PARTS

export const newSplit = (): SplitState => ({ on: false, rows: [{ pay: newPay('cash'), amount: '' }, { pay: newPay('online'), amount: '' }] })

const r2 = (n: number) => Math.round(n * 100) / 100
/** what each row comes to: the rows typed, and the last one is what is left of `total`
 *  (`free`: every row as typed) */
export function splitAmounts(s: SplitState, total: number, free = false): number[] {
  if (free) return s.rows.map((r) => r2(Number(r.amount || 0)))
  const typed = s.rows.slice(0, -1).map((r) => r2(Number(r.amount || 0)))
  return [...typed, r2(total - typed.reduce((a, b) => a + b, 0))]
}
/** `free`: what was paid now — the parts added up */
export const splitSum = (s: SplitState) => r2(s.rows.reduce((a, r) => a + Number(r.amount || 0), 0))
/** every part has an amount above 0, its details filled in, and together they make `total`
 *  (`free`: together no more than `total`) */
export function splitReady(s: SplitState, total: number, free = false): boolean {
  const am = splitAmounts(s, total, free)
  return s.rows.length >= 2 && am.every((a) => a > 0) && s.rows.every((r) => payReady(r.pay)) && (!free || splitSum(s) <= total)
}
/** the API's `parts` (undefined when the switch is off) */
export function splitParts(s: SplitState, total: number, free = false) {
  if (!s.on) return undefined
  const am = splitAmounts(s, total, free)
  return s.rows.map((r, i) => ({ amount: am[i], payment: payInfo(r.pay) ?? { method: 'cash' } }))
}

const WAYS: { m: PayMethod; Icon: LucideIcon; t: string }[] = [
  { m: 'cash', Icon: Banknote, t: 'counter.cash' },
  { m: 'online', Icon: Landmark, t: 'paym.online' },
  { m: 'cheque', Icon: ScrollText, t: 'paym.cheque' },
]

/** `total`: the money paid now that is being divided (`free`: the most the parts may come to) */
export default function SplitPay({ value, onChange, total, free = false }: { value: SplitState; onChange: (s: SplitState) => void; total: number; free?: boolean }) {
  const { pick, ur, cls } = useLang()
  if (!(total > 0)) return null
  const am = splitAmounts(value, total, free)
  // free: no row is "the rest" — every one is typed
  const last = free ? -1 : value.rows.length - 1
  const sum = free ? splitSum(value) : total
  const setRow = (i: number, patch: Partial<SplitRow>) => onChange({ ...value, rows: value.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
  const chip = (on: boolean) => `tap flex h-11 items-center gap-1.5 rounded-full border-2 px-3 text-[13px] font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`

  if (!value.on)
    return (
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onChange({ ...value, on: true })} className="tap flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl border-2 border-dashed border-line bg-surface px-4 py-2 text-start" data-testid="split-on">
          <span className="well h-9 w-9 shrink-0 bg-ground text-ink"><Split size={18} /></span>
          <span className="flex min-w-0 flex-1 flex-col">
            <BiLabel text="splitpay.toggle" size="md" bold />
            <BiLabel text={free ? 'splitpay.toggleHintUdhaar' : 'splitpay.toggleHint'} size="sm" tone="text-muted" />
          </span>
        </button>
        <Help term="pay.split" size="sm" />
      </div>
    )

  const short = free ? sum > total : am[last] <= 0
  return (
    <div className="flex flex-col gap-3 rounded-3xl border-2 border-ink/20 bg-ground p-3" data-testid="split-box">
      <div className="flex items-center gap-2">
        <Split size={18} className="text-ink" />
        <BiLabel text="splitpay.title" size="md" bold className="flex-1" />
        <Help term="pay.split" size="sm" />
      </div>
      {value.rows.map((row, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-2xl bg-surface p-3" data-testid={`split-row-${i}`}>
          <div className="flex items-center gap-2">
            <span className={`flex-1 font-bold text-ink ${ur ? cls('sm') : 'text-sm'}`}>{pick(i === last ? 'splitpay.rest' : 'splitpay.part').replace('{{n}}', String(i + 1))}</span>
            {value.rows.length > 2 ? (
              <button type="button" aria-label={pick('splitpay.remove')} onClick={() => onChange({ ...value, rows: value.rows.filter((_, j) => j !== i) })} className="tap grid h-10 w-10 place-items-center rounded-full text-muted" data-testid={`split-del-${i}`}><Trash2 size={18} /></button>
            ) : null}
          </div>
          <div className="pills flex flex-wrap gap-1.5">
            {WAYS.map(({ m, Icon, t }) => (
              <button key={m} type="button" aria-pressed={row.pay.method === m} onClick={() => setRow(i, { pay: { ...row.pay, method: m } })} className={chip(row.pay.method === m)} data-testid={`split-way-${i}-${m}`}>
                <Icon size={16} />{pick(t)}
              </button>
            ))}
          </div>
          {i === last ? (
            <div className="flex items-center justify-between rounded-2xl bg-ground px-4 py-3">
              <BiLabel text="splitpay.restIs" size="sm" tone="text-muted" />
              <span className={`num text-xl font-bold ${short ? 'text-payable' : 'text-ink'}`} dir="ltr" data-testid="split-rest">{withCur(am[last].toLocaleString('en-US'))}</span>
            </div>
          ) : (
            <BiInput label="splitpay.amount" type="number" inputMode="decimal" min={0} value={row.amount} onChange={(e) => setRow(i, { amount: e.target.value })} className="num" data-testid={`split-amt-${i}`} />
          )}
          <PayExtra value={row.pay} onChange={(pay) => setRow(i, { pay })} />
        </div>
      ))}
      {short ? <BiLabel text={free ? 'splitpay.overBill' : 'splitpay.tooMuch'} size="sm" tone="text-payable" /> : null}
      <div className="flex flex-col gap-0.5 rounded-2xl bg-surface px-4 py-3" data-testid="split-sum">
        {value.rows.map((r, i) => (
          <span key={i} className={`flex justify-between gap-2 text-ink ${ur ? cls('sm') : 'text-sm'}`}>
            <span>{pick(WAYS.find((w) => w.m === r.pay.method)?.t ?? 'counter.cash')}{r.pay.bank ? ` · ${r.pay.bank}` : ''}</span>
            <span className="num whitespace-nowrap" dir="ltr">{withCur(am[i].toLocaleString('en-US'))}</span>
          </span>
        ))}
        <span className={`mt-1 flex justify-between gap-2 border-t border-line pt-1 font-bold text-ink ${ur ? cls('sm') : 'text-sm'}`}>
          <span>{pick(free ? 'splitpay.paidNow' : 'splitpay.together')}</span>
          <span className="num whitespace-nowrap" dir="ltr" data-testid="split-total">{withCur(sum.toLocaleString('en-US'))}</span>
        </span>
        {free && !short ? (
          <span className={`flex justify-between gap-2 text-muted ${ur ? cls('sm') : 'text-sm'}`} data-testid="split-udhaar">
            <span>{pick('splitpay.restUdhaar')}</span>
            <span className="num whitespace-nowrap" dir="ltr">{withCur(r2(total - sum).toLocaleString('en-US'))}</span>
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {value.rows.length < MAX_PARTS ? (
          <button type="button" onClick={() => onChange({ ...value, rows: free ? [...value.rows, { pay: newPay('cash'), amount: '' }] : [...value.rows.slice(0, -1), { pay: newPay('cash'), amount: '' }, value.rows[last]] })} className="tap flex h-11 items-center gap-1.5 rounded-full border-2 border-line bg-surface px-4 text-sm font-bold text-ink" data-testid="split-add">
            <Plus size={16} />{pick('splitpay.add')}
          </button>
        ) : null}
        <button type="button" onClick={() => onChange(newSplit())} className="tap flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted" data-testid="split-off">{pick('splitpay.off')}</button>
      </div>
    </div>
  )
}

export interface PayPartOut { account_id: string; amount: string | number; name: string; name_ur: string | null; kind: string }
/** a bill paid in several ways, as the server read it from the books: "Cash 2,000 · Meezan Bank 3,000"
 *  (nothing when it was paid one way — the bill's own "How paid" says that) */
export function PayParts({ parts }: { parts?: PayPartOut[] | null }) {
  const { ur } = useLang()
  if (!parts || parts.length < 2) return null
  return (
    <span className="flex flex-wrap justify-end gap-x-3 gap-y-0.5" data-testid="pay-parts">
      {parts.map((p) => (
        <span key={p.account_id} className="whitespace-nowrap">
          {(ur && p.name_ur) || p.name} <span className="num" dir="ltr">{withCur(Number(p.amount).toLocaleString('en-US'))}</span>
        </span>
      ))}
    </span>
  )
}

/** ADR-211: a fee paid in several ways is words only (a fee payment never posts) — each part as
 *  the way it went ("Cash", the bank's name, "Cheque Meezan Bank") with its amount and TID */
export function splitWays(s: SplitState, total: number) {
  if (!s.on) return undefined
  const am = splitAmounts(s, total)
  return s.rows.map((r, i) => ({
    way: r.pay.method === 'cash' ? 'Cash' : r.pay.method === 'cheque' ? `Cheque${r.pay.bank ? ` ${r.pay.bank}` : ''}` : r.pay.bank || 'Online',
    amount: am[i],
    reference: r.pay.reference.trim() || undefined,
  }))
}
