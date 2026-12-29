/** "How was it paid?" for sales and purchases (owner, 2026-10-28): Cash · Online · Cheque ·
 *  Remittance (sales) · Udhaar, each asking only what is needed to find the payment later. */

import { ArrowLeftRight, BookOpen, Banknote, Globe, Landmark, ScrollText, type LucideIcon } from 'lucide-react'
import { BiInput, BiLabel, useLang } from './Bilingual'
import Help from './Help'
import { cur, formatMoney, isoDay } from '@/lib/format'
import { ALL_BANKS, CURRENCIES, POPULAR_BANKS, REMIT_SERVICES } from '@/lib/pkPayments'

export type PayMethod = 'cash' | 'online' | 'cheque' | 'remittance' | 'udhaar'
export interface PayState {
  method: PayMethod
  bank: string
  reference: string
  chequeDate: string
  currency: string
  foreign: string
  rate: string
  sender: string
  service: string
  fee: string
  status: '' | 'pending' | 'received' | 'settled'
}
export const newPay = (method: PayMethod = 'cash'): PayState => ({ method, bank: '', reference: '', chequeDate: isoDay(0), currency: 'SAR', foreign: '', rate: '', sender: '', service: '', fee: '', status: '' })

/** rupees a remittance comes to: foreign amount × rate */
export const remitPkr = (p: PayState) => Math.round(Number(p.foreign || 0) * Number(p.rate || 0) * 100) / 100

/** everything needed for the chosen way is filled in */
export function payReady(p: PayState): boolean {
  if (p.method === 'online') return !!p.bank
  if (p.method === 'cheque') return !!p.bank && !!p.reference.trim()
  if (p.method === 'remittance') return Number(p.foreign) > 0 && Number(p.rate) > 0 && !!p.sender.trim()
  return true
}

/** the API's `payment` field (nothing for cash and udhaar: the part paid now is cash) */
export function payInfo(p: PayState): Record<string, unknown> | undefined {
  const ref = p.reference.trim() || undefined
  if (p.method === 'online') return { method: 'online', bank: p.bank, reference: ref }
  if (p.method === 'cheque') return { method: 'cheque', bank: p.bank, reference: ref, cheque_date: p.chequeDate || undefined }
  if (p.method === 'remittance') {
    const c = CURRENCIES.find((x) => x.code === p.currency)
    return { method: 'remittance', currency: p.currency, country: c?.country, foreign_amount: Number(p.foreign), rate: Number(p.rate), sender_name: p.sender.trim(), service: p.service || undefined, reference: ref, fee: Number(p.fee) > 0 ? Number(p.fee) : undefined, status: p.status || undefined }
  }
  return undefined
}

const METHODS: { m: PayMethod; Icon: LucideIcon; t: string; help: string }[] = [
  { m: 'cash', Icon: Banknote, t: 'counter.cash', help: 'pay.cash' },
  { m: 'online', Icon: Landmark, t: 'paym.online', help: 'pay.online' },
  { m: 'cheque', Icon: ScrollText, t: 'paym.cheque', help: 'cheque' },
  { m: 'remittance', Icon: Globe, t: 'paym.remittance', help: 'remittance' },
  { m: 'udhaar', Icon: BookOpen, t: 'counter.udhaar', help: 'udhaar' },
]

/** `goods`: ADR-164 — a tile "Phone / item instead of money"; it is not a way of paying, the form
 *  shows what to do (`GoodsInstead`). `goodsOn`: that panel is open. */
export default function PayPicker({ value, onChange, remittance = false, udhaar = true, goods, goodsOn = false }: { value: PayState; onChange: (p: PayState) => void; remittance?: boolean; udhaar?: boolean; goods?: () => void; goodsOn?: boolean }) {
  const { pick, ur, cls } = useLang()
  const set = (patch: Partial<PayState>) => onChange({ ...value, ...patch })
  const big = (on: boolean) => `tap flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('md') : 'text-[15px]'}`
  const methods = METHODS.filter((x) => (remittance || x.m !== 'remittance') && (udhaar || x.m !== 'udhaar'))

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {methods.map(({ m, Icon, t, help }) => (
          // the "?" sits beside the button (not inside it), in its corner (docs/33)
          <div key={m} className="relative">
            <button type="button" aria-pressed={value.method === m} onClick={() => set({ method: m })} className={`${big(value.method === m)} w-full`}>
              <Icon size={20} />
              <span className="leading-tight">{pick(t)}</span>
            </button>
            <span className={`absolute end-0.5 top-0.5 ${value.method === m ? '[&_button]:text-ground' : ''}`}><Help term={help} size="sm" /></span>
          </div>
        ))}
        {goods ? (
          <div className="relative">
            <button type="button" aria-pressed={goodsOn} onClick={goods} className={`${big(goodsOn)} w-full`} data-testid="pay-goods">
              <ArrowLeftRight size={20} />
              <span className="leading-tight">{pick('gpay.tile')}</span>
            </button>
            <span className={`absolute end-0.5 top-0.5 ${goodsOn ? '[&_button]:text-ground' : ''}`}><Help term="gpay" size="sm" /></span>
          </div>
        ) : null}
      </div>

      <PayExtra value={value} onChange={onChange} />
    </div>
  )
}

/** the details the chosen way needs (bank and TID, cheque, remittance) — also used by each part
 *  of a payment made in several ways (ADR-211, `SplitPay`) */
export function PayExtra({ value, onChange }: { value: PayState; onChange: (p: PayState) => void }) {
  const { pick } = useLang()
  const set = (patch: Partial<PayState>) => onChange({ ...value, ...patch })
  const small = (on: boolean) => `tap h-10 shrink-0 rounded-full border-2 px-3 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} text-[13px]`
  const select = 'mt-1.5 block min-h-14 w-full rounded-2xl border border-line bg-surface px-4 text-base font-semibold text-ink'
  const otherBank = value.bank && !POPULAR_BANKS.includes(value.bank)
  const bankChooser = (label: string) => (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-1"><BiLabel text={label} size="md" bold tone="text-current" /><Help term="pay.bank" size="sm" /></span>
      <div className="pills flex flex-wrap gap-1.5">
        {POPULAR_BANKS.map((b) => (
          <button key={b} type="button" aria-pressed={value.bank === b} onClick={() => set({ bank: b })} className={small(value.bank === b)}>{b}</button>
        ))}
      </div>
      <label className="block">
        <BiLabel text="paym.otherBank" size="sm" tone="text-muted" />
        <select aria-label={pick('paym.otherBank')} value={otherBank ? value.bank : ''} onChange={(e) => set({ bank: e.target.value })} className={select}>
          <option value="">—</option>
          {ALL_BANKS.filter((b) => !POPULAR_BANKS.includes(b)).map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </label>
    </div>
  )

  return (
    <>
      {value.method === 'online' ? (
        <div className="card flex flex-col gap-3">
          {bankChooser('paym.whichBank')}
          <BiInput label="paym.tid" help={<Help term="tid" />} value={value.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="TID / Ref" maxLength={80} />
        </div>
      ) : null}

      {value.method === 'cheque' ? (
        <div className="card flex flex-col gap-3">
          {bankChooser('paym.chequeBank')}
          <div className="grid grid-cols-2 items-start gap-2">
            <BiInput label="paym.chequeNo" help={<Help term="cheque" />} inputMode="numeric" value={value.reference} onChange={(e) => set({ reference: e.target.value })} maxLength={30} />
            <BiInput label="paym.chequeDate" help={<Help term="pay.chequeDate" size="sm" />} type="date" value={value.chequeDate} onChange={(e) => set({ chequeDate: e.target.value })} />
          </div>
        </div>
      ) : null}

      {value.method === 'remittance' ? (
        <div className="card flex flex-col gap-3">
          <div className="flex items-center gap-1"><BiLabel text="paym.fromWhere" size="md" bold /><Help term="remittance" /></div>
          <div className="pills flex flex-wrap gap-1.5">
            {CURRENCIES.map((c) => (
              <button key={c.code} type="button" aria-pressed={value.currency === c.code} onClick={() => set({ currency: c.code })} className={small(value.currency === c.code)}>
                <span dir="ltr">{c.code}</span> <span className="font-semibold opacity-75">{c.country}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 items-start gap-2">
            <BiInput label={{ en: `Amount (${value.currency})`, ur: `رقم (${value.currency})`, roman: `Kitne ${value.currency}` }} help={<Help term="pay.foreign" size="sm" />} type="number" inputMode="decimal" min={0} value={value.foreign} onChange={(e) => set({ foreign: e.target.value })} className="num" />
            <BiInput label={{ en: `1 ${value.currency} = ${cur()}`, ur: `1 ${value.currency} = روپے`, roman: `1 ${value.currency} = ${cur()}` }} help={<Help term="pay.rate" size="sm" />} type="number" inputMode="decimal" min={0} value={value.rate} onChange={(e) => set({ rate: e.target.value })} className="num" />
          </div>
          <div className="flex items-center justify-between rounded-2xl bg-ground px-4 py-3">
            <span className="flex items-center gap-1"><BiLabel text="paym.inRupees" size="md" tone="text-muted" /><Help term="pay.inRupees" size="sm" /></span>
            <span className="num text-2xl text-ink" dir="ltr">{formatMoney(remitPkr(value))}</span>
          </div>
          <BiInput label="paym.sender" help={<Help term="pay.sender" size="sm" />} value={value.sender} onChange={(e) => set({ sender: e.target.value })} maxLength={120} />
          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1"><BiLabel text="paym.service" size="sm" tone="text-muted" /><Help term="pay.service" size="sm" /></span>
            <div className="pills flex flex-wrap gap-1.5">
              {REMIT_SERVICES.map((s) => (
                <button key={s} type="button" aria-pressed={value.service === s} onClick={() => set({ service: value.service === s ? '' : s })} className={small(value.service === s)}>{s}</button>
              ))}
            </div>
          </div>
          <BiInput label="paym.refOpt" help={<Help term="pay.mtcn" size="sm" />} value={value.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="MTCN / Ref" maxLength={80} />
          <div className="grid grid-cols-2 items-start gap-2">
            <BiInput label="paym.fee" help={<Help term="pay.fee" size="sm" />} type="number" inputMode="decimal" min={0} value={value.fee} onChange={(e) => set({ fee: e.target.value })} className="num" hint="paym.feeHint" />
            <div className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1"><BiLabel text="paym.status" size="md" tone="text-muted" /><Help term="pay.status" size="sm" /></span>
              <div className="pills flex flex-wrap gap-1.5">
                {(['pending', 'received', 'settled'] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={value.status === s} onClick={() => set({ status: value.status === s ? '' : s })} className={small(value.status === s)}>{pick(`paym.st.${s}`)}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

/** Udhaar with something paid now (owner 2026-11-10): how that part was paid — cash, online or
 *  cheque — with the same bank / TID / cheque details, so the khata shows where it went. */
export function PartPay({ value, onChange, amount }: { value: PayState; onChange: (p: PayState) => void; amount: number }) {
  if (!(amount > 0)) return null
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-surface p-3 text-ink" data-testid="part-pay">
      <span className="flex items-center gap-1"><BiLabel text="paym.partHow" size="md" bold /><Help term="pay.part" size="sm" /></span>
      <PayPicker value={value.method === 'udhaar' || value.method === 'remittance' ? { ...value, method: 'cash' } : value} onChange={onChange} udhaar={false} />
    </div>
  )
}

/** the `payment` sent for a bill: the chosen way, or — on udhaar — how the part paid now was paid */
export const billPayment = (pay: PayState, part: PayState, paid: number) => pay.method === 'udhaar' ? (paid > 0 ? payInfo(part) : undefined) : payInfo(pay)
/** the details needed are filled in, the part paid now on udhaar included */
export const billPayReady = (pay: PayState, part: PayState, paid: number) => payReady(pay) && (pay.method !== 'udhaar' || !(paid > 0) || payReady(part))
