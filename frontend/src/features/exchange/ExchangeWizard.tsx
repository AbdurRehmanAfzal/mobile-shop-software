/** Exchange: the customer's old phone comes in, a new one goes out, the difference is settled in one
 *  go. Owner 2026-10-29: brought onto the v2 look — four clear steps, the old and new phones as
 *  cards, a settlement card that says in words who pays whom, a done screen like the sale's. */

import { ArrowLeftRight, Check, FileText, Pencil, Plus, Printer, Receipt, ShieldAlert, ShieldCheck, Smartphone, Undo2, UserCheck } from 'lucide-react'
import { useStepUrl } from '@/lib/steps'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import DocActions from '@/components/DocShare'
import DocLangPicker from '@/components/DocLangPicker'
import Help from '@/components/Help'
import PartyPicker from '@/components/PartyPicker'
import { ErrorText, KV, List, PageHeader, SearchBox, Sheet, Stepper } from '@/components/ui'
import { openPrintable } from '@/lib/files'
import { useDevice, useDevices, useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { api, get } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { Device, Party } from '@/lib/types'
import { DeviceRow } from '@/features/stock/StockPage'
import DeviceLineSheet, { draftToApi, emptyDraft, type DeviceLineDraft } from '@/features/purchase/DeviceLineSheet'
import {withCur } from '@/lib/format'
import PayPicker, { newPay, payInfo, payReady, type PayState } from '@/components/PayPicker'
import { uid } from '@/lib/id'
import { Capacitor } from '@capacitor/core'
import WaShare from '@/components/WaShare'

interface ExchangeOut { no: string; invoice_id: string; invoice_no: string | null; previous_balance: string; trade_in_value: string; new_total: string; new_balance: string; original_invoice_id?: string | null; original_invoice_no?: string | null; refund?: string; returns?: { id: string; no: string; invoice_no: string; cut: string }[] }
/** ADR-213: a phone this shop sold the customer (the Return screen's list, one person's) */
export interface OwnPhone { line_id: string; doc_id: string; doc_no: string; date: string; device_id: string | null; label: string | null; detail: string | null; imei1: string | null; amount: string; bill_total: string; bill_paid: string; bill_due: string; cost: string | null; profit: string | null }
const n = (v: number | string) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })
const STEPS = ['sale.steps.customer', 'exchange.oldDevice', 'exchange.newDevice', 'exchange.settle']

/** 2026-11-30 (ADR-153): "Check now" opens the phone's check in another window, so the exchange
 *  being filled stays. The Android app has one window: there the exchange is put aside for a
 *  moment (this tab's storage, 30 minutes) and is back when the user returns from the check. */
const HOLD = 'mobileshop.exchangeHold'
interface Held { at: number; step: number; party: Party | null; old: DeviceLineDraft | null; newDev: Device | null; price: string; paid: string; giveBack: string | null; skipOld: boolean }
function takeHold(): Held | null {
  try {
    const raw = sessionStorage.getItem(HOLD)
    if (!raw) return null
    sessionStorage.removeItem(HOLD)
    const h = JSON.parse(raw) as Held
    return Date.now() - h.at < 30 * 60_000 ? h : null
  } catch { return null }
}

export default function ExchangeWizard() {
  const nav = useNavigate()
  const inv = useInvalidate()
  const { pick, ur, cls } = useLang()
  const [held] = useState(takeHold)
  const [step, setStepRaw] = useState(held?.step ?? 0)
  const { go: setStep, back: stepBack } = useStepUrl(step, setStepRaw, 4)
  const [party, setParty] = useState<Party | null>(held?.party ?? null)
  const [old, setOld] = useState<DeviceLineDraft | null>(held?.old ?? null)
  const [editingOld, setEditingOld] = useState(false)
  const [newDev, setNewDev] = useState<Device | null>(held?.newDev ?? null)
  const [price, setPrice] = useState(held?.price ?? '')
  const [picking, setPicking] = useState(false)
  const [q, setQ] = useState('')
  const [paid, setPaid] = useState(held?.paid ?? '')
  // ADR-213 (owner 2026-12-30): the phone he hands in may be one this shop sold him — then it comes
  // back as a return of that bill line, less the shop's cut, and is never bought again
  const [back, setBack] = useState<OwnPhone | null>(null)
  const [cut, setCut] = useState('')
  // ADR-215: the cost the phone keeps once back — as before, or after the cut when that is lower
  const [restock, setRestock] = useState<'old' | 'after_cut'>('old')
  const { data: own } = useGet<OwnPhone[]>(['returns', 'candidates', 'own', party?.id], party ? `/api/v1/returns/candidates?mode=sale&party_id=${party.id}` : null)
  const phones = (own ?? []).filter((x) => x.device_id)
  const oursTyped = old?.imei1 ? phones.find((x) => x.imei1 === old.imei1) : undefined
  // owner 2026-11-10 (ADR-057): the shop may pay back all, part or none of what it owes now
  const [giveBack, setGiveBack] = useState<string | null>(held?.giveBack ?? null)
  const [pay, setPay] = useState<PayState>(() => newPay())
  const [idem, setIdem] = useState(uid)
  const [result, setResult] = useState<ExchangeOut | null>(null)
  const { data: stock } = useDevices({ status: 'in_stock', with_faulty: true, q: q || undefined }) // ADR-189
  const m = useDocMutation<Record<string, unknown>, ExchangeOut>('POST', () => '/api/v1/exchanges', undefined, undefined, { key: () => idem })
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  // ADR-164: a sale's "phone instead of money" opens the exchange on that customer and that phone
  const [sp] = useSearchParams()
  useEffect(() => {
    if (held) return
    const pid = sp.get('party')
    const did = sp.get('device')
    void (async () => {
      const [p, d] = await Promise.all([pid ? get<Party>(`/api/v1/parties/${pid}`).catch(() => null) : null, did ? get<Device>(`/api/v1/devices/${did}`).catch(() => null) : null])
      if (d && (d.status === 'in_stock' || d.status === 'faulty')) { setNewDev(d); setPrice(sp.get('price') || (d.asking_price ? String(Number(d.asking_price)) : '')) }
      if (p) { setParty(p); setStep(1) }
    })()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // ADR-128: the ID check never stops an exchange without a way on. The phone going out: check it
  // or skip it here (a stolen flag still needs the owner and a reason, as in a sale). The phone
  // coming in: skip its check now, or leave it for later, as in a purchase.
  const isOwner = useAuth((s) => s.me?.user.role) === 'owner'
  const { data: live } = useDevice(newDev?.id)
  const check = (live ?? newDev)?.verification_status
  const [skipNew, setSkipNew] = useState(false)
  const [why, setWhy] = useState('')
  const [skipOld, setSkipOld] = useState(held?.skipOld ?? false)
  const checkNow = () => {
    const to = `/stock/${newDev!.id}/verify`
    if (!Capacitor.isNativePlatform()) { window.open(to, '_blank'); return }
    try { sessionStorage.setItem(HOLD, JSON.stringify({ at: Date.now(), step, party, old, newDev, price, paid, giveBack, skipOld } satisfies Held)) } catch { /* the check still opens */ }
    nav(to)
  }
  const checkOk = check === 'flagged' ? isOwner && why.trim().length >= 5 : check !== 'pending' || skipNew
  const chip = (on: boolean) => `tap flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 text-center font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('md') : 'text-[15px]'}`

  const tradeIn = Number(old?.cost || 0)
  const total = Number(price || 0)
  const previous = Number(party?.balance ?? 0)
  // a phone of the shop's own: back for its bill price less the cut; what it frees for the new bill
  // is what was paid for it less the cut (anything still owed on that bill is cleared first)
  const soldFor = back ? Number(back.amount) : 0
  const cutNum = back ? Math.min(soldFor, Math.max(0, Number(cut || 0))) : 0
  const backFor = soldFor - cutNum
  const frees = back ? Math.max(0, Math.max(0, soldFor - Number(back.bill_due)) - cutNum) : 0
  const credit = back ? frees : tradeIn
  const costNow = back?.cost != null ? Number(back.cost) : null
  const lowerOk = costNow !== null && cutNum > 0 && backFor < costNow
  const keepLow = lowerOk && restock === 'after_cut'
  const profitNow = cutNum - (keepLow ? costNow! - backFor : 0)
  const diff = total - credit // > 0 the customer pays, < 0 the shop gives back
  const paidNow = diff > 0 ? Number(paid || 0) : 0
  const refundNow = diff < 0 ? Math.min(-diff, Math.max(0, giveBack === null ? -diff : Number(giveBack || 0))) : 0
  const moneyMoves = paidNow > 0 || refundNow > 0
  const newBalance = back ? previous + total - backFor - paidNow + refundNow : previous + diff - paidNow + refundNow
  const owesWord = (b: number) => (b > 0 ? 'exchange.toGet' : b < 0 ? 'exchange.toGive' : 'exchange.settled')
  const reset = () => { setStep(0); setParty(null); setOld(null); setNewDev(null); setPrice(''); setPaid(''); setGiveBack(null); setBack(null); setCut(''); setRestock('old'); setPay(newPay()); setIdem(uid()); setResult(null); setSkipNew(false); setWhy(''); setSkipOld(false); m.reset() }

  const backCard = back ? (
    <div className="card flex flex-col gap-2" data-testid="ex-back-card">
      <div className="flex items-center gap-3">
        <span className="well h-12 w-12 shrink-0 bg-sell-soft text-sell-icon"><Undo2 size={20} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-bold">{back.label ?? '—'}</span>
          <span className={`text-muted ${small}`} dir="ltr">{back.imei1}</span>
        </span>
        <span className={`rounded-full bg-ok-tint px-2.5 py-1 text-ok ${small}`}>{pick('exchange.own.badge')}</span>
      </div>
      <KV k="exchange.own.bill" help="exchange.takeBack" v={<span className="num" dir="ltr">{back.doc_no} · {back.date}</span>} />
      <KV k="exchange.own.soldFor" help="exchange.takeBack" v={<span className="num" dir="ltr">{n(soldFor)}</span>} />
      <KV k="exchange.own.paid" help="common.paid" v={<span className="num" dir="ltr">{n(back.bill_paid)}</span>} />
      {Number(back.bill_due) > 0 ? <KV k="exchange.own.owed" help="udhaar" v={<span className="num text-get" dir="ltr" data-testid="ex-back-owed">{n(back.bill_due)}</span>} /> : null}
      {back.cost !== null ? <KV k="exchange.own.cost" help="exchange.takeBack" v={<span className="num" dir="ltr">{n(back.cost)}</span>} /> : null}
      {back.profit !== null ? <KV k="exchange.own.profit" help="exchange.takeBack" v={<span className="num" dir="ltr">{n(back.profit)}</span>} /> : null}
    </div>
  ) : null

  const oldCard = old ? (
    <div className="card flex items-center gap-3">
      <span className="well h-12 w-12 shrink-0 bg-buy-soft text-buy-icon"><Smartphone size={20} /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-bold">{old.brand_name} {old.model_name}</span>
        <span className={`text-muted ${small}`} dir="ltr">{old.imei1}</span>
      </span>
      <span className="flex flex-col items-end">
        <span className="flex items-center gap-0.5"><span className={`text-muted ${small}`}>{pick('exchange.tradeValue')}</span><Help term="exchange.tradeValue" size="sm" /></span>
        <span className="num text-lg" dir="ltr">{n(tradeIn)}</span>
      </span>
    </div>
  ) : null

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="exchange.title" help={<Help term="exchange.page" />} onBack={result ? undefined : stepBack} />
      {!result ? (
        <>
          <div className="flex items-center gap-3 rounded-3xl bg-sell p-4 text-sell-fg">
            <span className="well h-12 w-12 shrink-0 bg-white/15 text-current"><ArrowLeftRight size={20} /></span>
            <BiLabel text="counter.exchangeHint" size="sm" tone="text-current" className="opacity-90" />
          </div>
          <Stepper steps={STEPS} current={Math.min(step, 3)} onStep={result ? undefined : setStep} />
        </>
      ) : null}

      {step === 0 ? (
        <>
          <PartyPicker value={party} onChange={setParty} kind="customer" label="sale.selectCustomer" />
          <BiButton text="common.next" icon={<Check size={20} />} full disabled={!party} onClick={() => setStep(1)} />
        </>
      ) : null}

      {step === 1 && back ? (
        <>
          {backCard}
          <BiInput label="exchange.own.cut" help={<Help term="exchange.cut" size="sm" />} type="number" inputMode="numeric" min={0} max={soldFor} value={cut} onChange={(e) => setCut(e.target.value)} className="num text-2xl" placeholder="0" data-testid="ex-cut" />
          <div className="flex flex-col gap-1 rounded-2xl bg-surface p-3" data-testid="ex-back-sum">
            <KV k="exchange.own.backFor" help="exchange.cut" v={<span className="num font-bold" dir="ltr" data-testid="ex-back-for">{n(backFor)}</span>} />
            {Number(back.bill_due) > 0 ? <KV k="exchange.own.clears" help="udhaar" v={<span className="num" dir="ltr">− {n(Math.min(Number(back.bill_due), backFor))}</span>} /> : null}
            <KV k="exchange.own.frees" help="exchange.takeBack" v={<span className="num font-bold text-ok" dir="ltr" data-testid="ex-frees">{n(frees)}</span>} />
            {lowerOk ? (
              <div className="flex flex-col gap-1.5 pt-1" data-testid="ex-cost-choice">
                <span className="flex items-center gap-1 text-sm font-extrabold">{pick('ret.cw.title')}<Help term="ret.costChoice" size="sm" /></span>
                <div className="grid grid-cols-2 gap-2">
                  {(['old', 'after_cut'] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={restock === k} onClick={() => setRestock(k)} className={`tap flex flex-col items-start rounded-2xl border-2 px-3 py-2 text-start ${restock === k ? 'border-ink bg-ink text-ground' : 'border-line bg-ground text-ink'}`} data-testid={`ex-cost-${k}`}>
                      <span className={small}>{pick(`ret.cw.${k}`)}</span>
                      <span className="num text-base font-extrabold" dir="ltr">{n(k === 'old' ? costNow! : backFor)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {back.profit !== null ? <KV k="ret.t.left" help="ret.left" v={<span className="num font-bold" dir="ltr" data-testid="ex-profit-left">{n(profitNow)}</span>} /> : null}
            {back.profit !== null ? <BiLabel text="exchange.own.profitBack" size="sm" tone="text-muted" /> : null}
          </div>
          <BiButton text="exchange.own.notThis" icon={<Pencil size={18} />} variant="ghost" full onClick={() => { setBack(null); setCut('') }} />
          <BiButton text="common.next" icon={<Check size={20} />} full onClick={() => setStep(2)} data-testid="ex-back-next" />
        </>
      ) : null}

      {step === 1 && !back ? (
        <>
          {phones.length ? (
            <div className="flex flex-col gap-2 rounded-3xl border border-line bg-surface p-3" data-testid="ex-own">
              <span className="flex items-center gap-1"><span className={`font-bold text-ink ${ur ? cls('sm') : 'text-sm'}`}>{pick('exchange.own.title').replace('{{name}}', party?.name ?? '')}</span><Help term="exchange.takeBack" size="sm" /></span>
              <BiLabel text="exchange.own.hint" size="sm" tone="text-muted" />
              {phones.map((x) => (
                <button key={x.line_id} type="button" onClick={() => { setBack(x); setOld(null); setCut('') }} className="tap flex items-center gap-3 rounded-2xl border border-line bg-ground px-3 py-2 text-start" data-testid="ex-own-phone">
                  <Smartphone size={18} className="shrink-0 text-muted" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-bold text-ink">{x.label ?? '—'}</span>
                    <span className={`text-muted ${small}`} dir="ltr">{x.imei1} · {x.doc_no}</span>
                  </span>
                  <span className="num shrink-0 text-sm font-bold" dir="ltr">{n(x.amount)}</span>
                </button>
              ))}
              <span className={`pt-1 text-muted ${small}`}>{pick('exchange.own.orOther')}</span>
            </div>
          ) : null}
          <span className="flex items-center gap-1"><BiLabel text="exchange.oldHint" size="sm" tone="text-muted" /><Help term="exchange.oldPhone" size="sm" /></span>
          {oursTyped ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-ok-tint p-3 text-ok" data-testid="ex-ours-typed">
              <span className={`font-bold ${ur ? cls('sm') : 'text-sm'}`}>{pick('exchange.own.ours').replace('{{bill}}', oursTyped.doc_no)}</span>
              <BiButton text="exchange.own.useReturn" icon={<Undo2 size={18} />} size="md" full onClick={() => { setBack(oursTyped); setOld(null); setCut('') }} data-testid="ex-use-return" />
            </div>
          ) : null}
          {old ? (
            <>
              {oldCard}
              <BiButton text="exchange.changeOld" icon={<Pencil size={18} />} variant="ghost" full onClick={() => setEditingOld(true)} />
            </>
          ) : <BiButton text="exchange.addOld" icon={<Plus size={20} />} variant="secondary" full onClick={() => setEditingOld(true)} data-testid="ex-add-old" />}
          <BiButton text="common.next" icon={<Check size={20} />} full disabled={!old || !tradeIn} onClick={() => setStep(2)} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          {newDev ? (
            <>
              <div className="card p-0"><DeviceRow d={newDev} onClick={() => setPicking(true)} /></div>
              <BiInput label="sale.price" help={<Help term="exchange.newPrice" size="sm" />} type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="num text-2xl" />
            </>
          ) : <BiButton text="exchange.pickNew" icon={<Smartphone size={20} />} variant="secondary" full onClick={() => setPicking(true)} />}
          <BiButton text="common.next" icon={<Check size={20} />} full disabled={!newDev || !total} onClick={() => setStep(3)} />
        </>
      ) : null}

      {step === 3 && !result ? (
        <>
          {back ? backCard : oldCard}
          {newDev ? <div className="card p-0"><DeviceRow d={newDev} /></div> : null}
          <div className="card">
            <KV k="exchange.newDevice" help="exchange.newPrice" v={<span className="num" dir="ltr">{n(total)}</span>} />
            {back ? (
              <KV k="exchange.own.frees" help="exchange.takeBack" v={<span className="num" dir="ltr">− {n(frees)}</span>} />
            ) : <KV k="exchange.tradeValue" help="exchange.tradeValue" v={<span className="num" dir="ltr">− {n(tradeIn)}</span>} />}
            {back && cutNum > 0 ? <KV k="exchange.own.cutShort" help="exchange.cut" v={<span className="num" dir="ltr">{n(cutNum)}</span>} /> : null}
            {previous ? <KV k="exchange.previous" help="exchange.previous" v={<span className="num" dir="ltr">{n(previous)}</span>} /> : null}
          </div>
          <div className={`flex flex-col gap-1 rounded-3xl p-4 ${diff > 0 ? 'bg-get-tint text-get' : diff < 0 ? 'bg-payable-tint text-payable' : 'bg-ok-tint text-ok'}`}>
            <span className="flex items-center gap-1"><BiLabel text={diff > 0 ? 'exchange.customerPays' : diff < 0 ? 'exchange.shopPays' : 'exchange.even'} size="md" bold tone="text-current" /><span className="[&_button]:text-current"><Help term="exchange.difference" size="sm" /></span></span>
            {diff !== 0 ? <span className="num text-[32px] leading-none" dir="ltr">{withCur(n(Math.abs(diff)))}</span> : null}
          </div>
          {diff > 0 ? <BiInput label="sale.paidNow" help={<Help term="common.paid" size="sm" />} type="number" inputMode="numeric" min={0} max={diff} value={paid} onChange={(e) => setPaid(e.target.value)} className="num text-2xl" hint="exchange.paidHint" data-testid="exchange-paid" /> : null}
          {diff < 0 ? <BiInput label="exchange.shopPaysNow" help={<Help term="exchange.shopPaysNow" size="sm" />} type="number" inputMode="numeric" min={0} max={-diff} value={giveBack ?? String(-diff)} onChange={(e) => setGiveBack(e.target.value)} className="num text-2xl" hint="exchange.shopPaysHint" data-testid="exchange-give" /> : null}
          {moneyMoves ? <PayPicker value={pay} onChange={setPay} udhaar={false} /> : null}
          <div className="hero flex items-center justify-between p-4" data-testid="exchange-balance">
            <span className="flex items-center gap-1"><BiLabel text={owesWord(newBalance)} size="md" tone="text-gold-text" bold /><span className="[&_button]:text-gold-text"><Help term="exchange.newBalance" size="sm" /></span></span>
            {newBalance !== 0 ? <span className="num text-2xl text-gold-text" dir="ltr">{n(Math.abs(newBalance))}</span> : null}
          </div>
          {back ? null : <div className="flex flex-col gap-2 rounded-3xl border border-line bg-surface p-3" data-testid="exchange-old-check">
            <span className="flex items-center gap-1"><BiLabel text="exchange.oldCheck" size="sm" bold /><Help term="idcheck" size="sm" /></span>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={!skipOld} onClick={() => setSkipOld(false)} className={chip(!skipOld)}><ShieldCheck size={20} />{pick('exchange.oldCheckLater')}</button>
              <button type="button" aria-pressed={skipOld} onClick={() => setSkipOld(true)} className={chip(skipOld)}><UserCheck size={20} />{pick('counter.skipCheck')}</button>
            </div>
          </div>}
          {check === 'flagged' ? (
            <div className="flex flex-col gap-2 rounded-3xl bg-expense p-3 text-expense-fg" data-testid="exchange-flagged">
              <div className="flex items-center gap-2"><ShieldAlert size={20} /><BiLabel text="counter.flaggedSale" size="md" bold tone="text-current" /><span className="[&_button]:text-current"><Help term="sale.flagged" size="sm" /></span></div>
              {isOwner ? <BiInput label="sale.override" help={<Help term="sale.override" size="sm" />} value={why} onChange={(e) => setWhy(e.target.value)} /> : null}
            </div>
          ) : check === 'pending' ? (
            <div className="flex flex-col gap-2 rounded-3xl bg-khata p-3 text-khata-fg" data-testid="exchange-pending">
              <div className="flex items-center gap-2"><ShieldAlert size={20} /><BiLabel text="exchange.pendingNew" size="md" bold tone="text-current" /><span className="[&_button]:text-current"><Help term="sale.pendingCheck" size="sm" /></span></div>
              <div className="grid grid-cols-2 gap-2">
                {/* in another window: the exchange being filled stays as it is, and the phone's state is read again on return */}
                <button type="button" onClick={checkNow} className={chip(false)} data-testid="exchange-check-now"><ShieldCheck size={20} />{pick('counter.checkNow')}</button>
                <button type="button" aria-pressed={skipNew} onClick={() => setSkipNew(!skipNew)} className={chip(skipNew)} data-testid="exchange-skip"><UserCheck size={20} />{pick('exchange.skipAndGive')}</button>
              </div>
            </div>
          ) : null}
          <ErrorText error={m.error} />
          <BiButton
            text="exchange.confirm"
            icon={<Check size={20} />}
            full
            loading={m.isPending}
            disabled={!checkOk || paidNow > Math.max(0, diff) || (moneyMoves && !payReady(pay))}
            onClick={async () => {
              const res = await m.mutateAsync({ party_id: party!.id, ...(back ? { take_back: [{ invoice_id: back.doc_id, line_id: back.line_id, cut: cutNum, restock: keepLow ? 'after_cut' : 'old' }] } : { trade_in: [draftToApi(old!)] }), devices: [{ device_id: newDev!.id, price: total }], paid: paidNow, refund: refundNow, payment: moneyMoves ? payInfo(pay) : undefined, override_reason: check === 'flagged' ? why.trim() : check === 'pending' && skipNew ? pick('purchase.skipReason') : undefined })
              // the phone that came in: its check is skipped after the exchange is saved, and never undoes it
              if (!back && skipOld && old?.imei1) {
                try {
                  const hit = await get<{ device: { id: string; verification_status: string } | null }>(`/api/v1/devices/imei/${encodeURIComponent(old.imei1)}`)
                  if (hit.device?.verification_status === 'pending') await api('POST', `/api/v1/devices/${hit.device.id}/verification/override`, { reason: pick('purchase.skipReason') })
                } catch { /* it stays pending and shows under "Needs attention" */ }
              }
              setResult(res)
              setStep(4)
              inv('devices', 'parties', 'dashboard', 'sales', 'purchases')
            }}
          />
        </>
      ) : null}

      {result ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col items-center gap-1 rounded-3xl bg-sell px-5 py-7 text-sell-fg">
            <span className="well mb-1 h-16 w-16 rounded-full bg-emerald text-white"><Check size={34} /></span>
            <BiLabel text="exchange.done" size="lg" bold tone="text-current" align="center" />
            <span className="num text-sm opacity-80" dir="ltr">{result.no}{result.invoice_no ? ` · ${result.invoice_no}` : ''}</span>
            <span className={ur ? cls('sm') : 'text-sm font-semibold'} data-testid="exchange-result-balance">{pick(owesWord(Number(result.new_balance)))}{Number(result.new_balance) ? <>: <span className="num" dir="ltr">{n(Math.abs(Number(result.new_balance)))}</span></> : null}</span>
            {result.original_invoice_no ? <span className="num text-xs opacity-80" dir="ltr">{pick('exchange.firstBill')} {result.original_invoice_no}</span> : null}
            {result.returns?.map((r) => <span key={r.id} className="num text-xs opacity-80" dir="ltr" data-testid="ex-done-return">{pick('exchange.own.returnNo')} {r.no}{Number(r.cut) ? ` · ${pick('exchange.own.cutShort')} ${n(r.cut)}` : ''}</span>)}
          </div>
          <DocLangPicker />
          <BiButton text="sale.printThermal" icon={<Printer size={20} />} full onClick={() => openPrintable(`/api/v1/sales/${result.invoice_id}/receipt?format=thermal`)} />
          <BiButton text="sale.printA4" icon={<FileText size={20} />} full variant="secondary" onClick={() => openPrintable(`/api/v1/sales/${result.invoice_id}/receipt?format=a4`)} />
          {result.invoice_id ? <WaShare kind="sale" id={result.invoice_id} /> : null}
          <DocActions path={`/api/v1/sales/${result.invoice_id}/receipt?format=a4`} name={`invoice-${result.invoice_no ?? result.no}`} title={result.no} picker={false} />
          <BiButton text="exchange.another" icon={<Plus size={20} />} full variant="ghost" onClick={reset} />
          <BiButton text="exchange.viewBill" icon={<Receipt size={20} />} full variant="ghost" onClick={() => nav(`/sales/${result.invoice_id}`)} />
        </div>
      ) : null}

      <Sheet open={editingOld} onClose={() => setEditingOld(false)} title="exchange.oldDevice" wide>
        {editingOld ? <DeviceLineSheet initial={old ?? emptyDraft('', 'trade_in')} onSave={(d) => { setOld(d); setEditingOld(false) }} /> : null}
      </Sheet>
      <Sheet open={picking} onClose={() => setPicking(false)} title="exchange.pickNew">
        <div className="flex flex-col gap-3">
          <SearchBox value={q} onChange={setQ} placeholder="stock.searchPlaceholder" scan />
          <List>{stock?.map((d) => <DeviceRow key={d.id} d={d} onClick={() => { setNewDev(d); setPrice(Number(d.asking_price) ? String(Number(d.asking_price)) : ''); setPicking(false) }} />)}</List>
        </div>
      </Sheet>
    </div>
  )
}
