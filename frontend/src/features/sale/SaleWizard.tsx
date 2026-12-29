/** Sale in three steps (docs/11 v2): which phone → how much and how paid (cash / an account / udhaar)
 *  → done. Customer is asked only for udhaar. Warranty and box/charger are shown under each phone
 *  (owner, 2026-10-27: hidden behind "more options" nobody found them); discount stays behind it. */

import { Check, CirclePause, FileText, HandCoins, Headphones, Plus, Printer, Receipt, ShieldAlert, ShieldCheck, SlidersHorizontal, Smartphone, Trash2, TriangleAlert, UserCheck, UserRound, Watch } from 'lucide-react'
import { useStepUrl } from '@/lib/steps'
import { useEffect, useState } from 'react'
import { clearDrafts, useDraft } from '@/lib/draft'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import PartyPicker from '@/components/PartyPicker'
import { CnicInput, PhoneInput } from '@/components/FieldInputs'
import GoodsInstead from '@/components/GoodsInstead'
import PayPicker, { PartPay, billPayReady, billPayment, newPay, payInfo, remitPkr, type PayState } from '@/components/PayPicker'
import SplitPay, { newSplit, splitParts, splitReady, splitSum, type SplitState } from '@/components/SplitPay'
import StockItemPicker, { type StockItem } from '@/components/StockItemPicker'
import SaleItemHits from './SaleItemHits'
import type { PriceFor } from '@/features/accessories/types'
import { AccessoryPicker, type AccValue } from '@/components/AccessoryPicker'
import { BtnText, Chip, ErrorText, IconChip, List, PageHeader, SearchBox, Sheet, Stepper } from '@/components/ui'
import { uid } from '@/lib/id'
import { ApiError, api, get } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { openPrintable } from '@/lib/files'
import { isQueued } from '@/lib/offline'
import { useModules, useTrade } from '@/lib/modules'
import { useLaptop } from '@/lib/useMedia'
import { beep, useScan } from '@/lib/scanner'
import { lookupCode } from '@/components/ScanListener'
import { useDevices, useDocMutation, useGet } from '@/lib/queries'
import type { Device, DeviceDetail, Invoice, Party } from '@/lib/types'
import { DeviceRow } from '@/features/stock/StockPage'
import { FaultChip } from '@/features/stock/Faults'
import DocActions from '@/components/DocShare'
import DocLangPicker from '@/components/DocLangPicker'
import SaleConfirm from './SaleConfirm'
import { Tag as TagIcon } from 'lucide-react'
import PriceHint from '@/components/PriceHint'
import { HeldButton, HeldSalesSheet, useHeldSales, type HeldSale } from './HeldSales'
import {withCur } from '@/lib/format'
import WaShare from '@/components/WaShare'

interface Line {
  device: Device
  price: string
  warranty_days: string
  acc: AccValue
  // owner 2026-10-30: the asking price may be revised at checkout (recorded, rule-gated)
  revise?: boolean
  new_asking?: string
  asking_reason?: string
}
interface Misc {
  key: string
  description: string
  qty: string
  unit_price: string
  /** from the shop's counted stock (accessory / watch): its count goes down when sold */
  accessory_id?: string
  stock?: number
  /** owner addendum 5: which price was pre-filled (retail / dealer / promo), the floor, the warranty */
  tier?: 'retail' | 'wholesale' | 'promo'
  min_price?: string | null
  warranty_days?: number
  /** the item's own GST % (owner 2026-11-03): used instead of the bill's rate when the sale is taxed */
  tax_rate?: string | null
  /** the price is still the pre-filled one, so a change of customer may re-price it */
  auto?: boolean
}
// what came with the phone goes with it unless the seller changes it
export const newLine = (d: Device): Line => ({
  device: d,
  price: d.asking_price ? String(Number(d.asking_price)) : '',
  warranty_days: '0',
  acc: Object.fromEntries(((d as Partial<DeviceDetail>).accessories ?? []).filter((a) => a.came_with && a.kind !== 'other').map((a) => [a.kind, { state: 'now', date: '' }])),
})
const WARRANTY = [0, 7, 30, 90, 180, 365] as const
/** paisa rounding half-up, as the server's money() */
const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100
/** The bill's tax exactly as the server works it out (sales.service): one rate on the whole bill, or
 *  — when an item carries its own GST % — each line at its rate after its share of the discount
 *  (the remainder of the discount on the last line). Must match, or a walk-in's full payment would
 *  differ from the bill by a paisa. */
export function billTax(phonePrices: number[], misc: { qty: string; unit_price: string; tax_rate?: string | null }[], discount: number, rate: number, phoneRates?: (number | null)[]): number {
  if (rate <= 0) return 0
  const amounts = [...phonePrices, ...misc.map((m) => r2(Number(m.qty || 0) * Number(m.unit_price || 0)))]
  // docs/36: a phone line may carry its own rate — 0 when the shop's phones are taxed at import
  const rates = [...phonePrices.map((_, i) => phoneRates?.[i] ?? rate), ...misc.map((m) => (m.tax_rate != null && m.tax_rate !== '' ? Number(m.tax_rate) : rate))]
  const total = amounts.reduce((s, a) => s + a, 0)
  const base = r2(Math.max(0, total - discount))
  if (rates.every((r) => r === rate)) return r2((base * rate) / 100)
  const shares = discount > 0 && total > 0 ? amounts.map((a) => r2((discount * a) / total)) : amounts.map(() => 0)
  if (shares.length && discount > 0 && total > 0) shares[shares.length - 1] = r2(shares[shares.length - 1] + r2(discount - shares.reduce((s, x) => s + x, 0)))
  return r2(amounts.reduce((s, a, i) => s + r2(((a - shares[i]) * rates[i]) / 100), 0))
}
/** what a held sale keeps: the screen's cart as it was */
interface Cart { lines: Line[]; misc: Misc[]; discount: string; pay: PayState; party: Party | null; paidNow: string; taxOn: boolean; taxRate: string; more: boolean }

export default function SaleWizard() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { pick, ur, cls } = useLang()
  const role = useAuth((s) => s.me?.user.role)
  const has = useModules()
  const trade = useTrade() // ADR-109: no phone picker for a shop that keeps no phones or laptops
  const laptop = useLaptop()
  const [step, setStepRaw] = useDraft('sale.step', 0)
  const { go: setStep, back } = useStepUrl(step, setStepRaw, 2)
  const [lines, setLines] = useDraft<Line[]>('sale.lines', [])
  const [misc, setMisc] = useDraft<Misc[]>('sale.misc', [])
  const [picking, setPicking] = useState(false)
  const [pickingItem, setPickingItem] = useState(false)
  const [more, setMore] = useDraft('sale.more', false)
  const [q, setQ] = useState('')
  const [discount, setDiscount] = useDraft('sale.discount', '')
  const [pay, setPay] = useDraft<PayState>('sale.payment', () => newPay())
  // on udhaar: how the part paid now was paid (cash / online / cheque)
  const [part, setPart] = useDraft<PayState>('sale.partPay', () => newPay())
  // ADR-211: the money paid now given in several ways (some cash, some bank)
  const [split, setSplit] = useDraft<SplitState>('sale.split', newSplit)
  const [party, setParty] = useDraft<Party | null>('sale.party', null)
  // the shop's item settings: may the count go below zero?
  const { data: itemOpts } = useGet<{ allow_negative_stock: boolean }>(['item-options'], has('accessories') ? '/api/v1/accessories/options' : null)
  const negativeOk = !!itemOpts?.allow_negative_stock
  const [paidNow, setPaidNow] = useDraft('sale.paidNow', '')
  // docs/36: the cash the customer hands over, for the change on the bill (optional)
  const [cashGiven, setCashGiven] = useDraft('sale.cashGiven', '')
  // owner 2026-11-06: the extra cash kept against the customer's old udhaar instead of handed back
  const [toKhata, setToKhata] = useDraft('sale.toKhata', false)
  // owner 2026-11-12: the customer is chosen, or "Walk-in" is ticked on purpose (no silent walk-in)
  const [walkIn, setWalkIn] = useDraft('sale.walkIn', false)
  const [dueDate, setDueDate] = useDraft('sale.dueDate', '')
  const [overrideReason, setOverrideReason] = useDraft('sale.overrideReason', '')
  const [lossOk, setLossOk] = useDraft('sale.lossOk', false)
  const [limitOk, setLimitOk] = useDraft('sale.limitOk', false)
  // owner 2026-10-29: sold on installments (qist): advance now, the rest monthly, a guarantor
  const [inst, setInst] = useDraft('sale.inst', { on: false, months: '6', monthly: '', dueDay: '10', firstDue: '', gName: '', gPhone: '', gCnic: '' })
  const setI = (patch: Partial<typeof inst>) => setInst({ ...inst, ...patch })
  // owner 2026-10-28: tax only when the shopkeeper ticks it; the rate starts at the shop's setting
  const [taxOn, setTaxOn] = useDraft('sale.taxOn', false)
  const [taxRate, setTaxRate] = useDraft('sale.taxRate', '')
  const { data: shopSet } = useGet<{ tax_rate: string; phones_tax_at_import?: boolean }>(['shop-full'], '/api/v1/shops/current')
  const rateShown = taxRate !== '' ? taxRate : String(Number(shopSet?.tax_rate) || 18)
  const [result, setResult] = useState<Invoice | null>(null)
  const [confirming, setConfirming] = useState(false)
  // 'items' (ADR-176): the shop's accessories, in the same list and the same search as the phones
  const [devCat, setDevCat] = useState<'' | 'phone' | 'tablet' | 'watch' | 'laptop' | 'items'>('')
  // owner 2026-11-19 (ADR-110): several phones of one model in one go — tick them in the list, then one price for all
  const [multi, setMulti] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [groupPrice, setGroupPrice] = useState<Record<string, string>>({})
  const groupOf = (x: Device) => [x.brand_name, x.model_name, x.storage_name].filter(Boolean).join(' ')
  // owner 2026-11-12 (ADR-066): a faulty phone can be sold as it is
  const { data: stock } = useDevices({ status: 'in_stock', with_faulty: true, q: q || undefined, category: devCat && devCat !== 'items' ? devCat : undefined })
  // the accessories that match what was typed (under "All"), or all the sellable ones (their own pill)
  const itemsOn = has('accessories') && trade.devices && (devCat === 'items' || (devCat === '' && q.trim().length >= 2))
  const { data: itemHits } = useGet<StockItem[]>(['stock-items', 'sale', q.trim()], itemsOn ? `/api/v1/accessories?sale_only=true${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}` : null)
  const shownItems = itemsOn ? itemHits ?? [] : []
  const m = useDocMutation<Record<string, unknown>, Invoice>('POST', () => '/api/v1/sales', undefined, { kind: 'sale', label: (b) => `${pick('counter.sell')} · ${withCur(Number((b as { paid?: number }).paid ?? 0).toLocaleString('en-US'))}` })
  // POS hold (owner 2026-10-28): park this bill, serve the next customer, resume it later
  const { data: held } = useHeldSales<Cart>()
  const [holding, setHolding] = useState(false)
  const [holdName, setHoldName] = useState('')
  const [heldOpen, setHeldOpen] = useState(false)
  const [holdMsg, setHoldMsg] = useState<{ k: 'held' } | { k: 'sold'; n: number } | null>(null)
  const hold = useDocMutation<Record<string, unknown>, HeldSale>('POST', () => '/api/v1/sales/held')

  // ADR-090: Edit a bill — the form opens filled from it; saving replaces it (the old one kept as Deleted)
  const [replaceId] = useState(() => params.get('replace'))
  const [goods, setGoods] = useState(false)
  const [onKhata] = useState(() => !!params.get('onkhata'))
  const [replaceNo, setReplaceNo] = useState('')
  const [replaceWhy, setReplaceWhy] = useState('')
  const rep = useDocMutation<Record<string, unknown>, Invoice>('POST', () => `/api/v1/sales/${replaceId}/replace`)
  useEffect(() => {
    if (!replaceId) return
    void (async () => {
      const inv = await get<Invoice>(`/api/v1/sales/${replaceId}`)
      setReplaceNo(inv.no)
      const live = inv.lines.filter((l) => !l.returned_at)
      const devs = await Promise.all(live.filter((l) => l.device_id).map((l) => get<DeviceDetail>(`/api/v1/devices/${l.device_id}`)))
      // what went with each phone (given now / later) as on the old bill
      const accOf = (l: (typeof live)[number]): AccValue => ({ ...Object.fromEntries(l.accessories_given.map((k) => [k, { state: 'now', date: '' }])), ...Object.fromEntries(l.accessories_pending.map((p) => [p.kind, { state: 'later', date: p.promised_at ?? '' }])) })
      setLines(live.filter((l) => l.device_id).map((l, i) => { const base = newLine(devs[i] as unknown as Device); return { ...base, acc: { ...base.acc, ...accOf(l) }, price: String(Number(l.unit_price)), warranty_days: String(l.warranty_days ?? 0) } }))
      setMisc(live.filter((l) => !l.device_id).map((l) => ({ key: uid(), description: l.description ?? '', qty: String(l.qty), unit_price: String(Number(l.unit_price)), accessory_id: (l as unknown as { accessory_id?: string | null }).accessory_id ?? undefined })))
      setDiscount(Number(inv.discount) ? String(Number(inv.discount)) : '')
      setPaidNow(String(Number(inv.paid)))
      // part-paid: the rest was udhaar, so the form opens on udhaar with what was paid
      if (Number(inv.paid) < Number(inv.total)) setPay({ ...newPay(), method: 'udhaar' })
      if (Number(inv.tax_rate)) { setTaxOn(true); setTaxRate(String(Number(inv.tax_rate))) }
      if (inv.party_id) setParty(await get<Party>(`/api/v1/parties/${inv.party_id}`))
      else setWalkIn(true)
      setStep(1)
    })().catch(() => undefined)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ADR-097: after a return, "sell another phone to this customer" opens the form on him
  useEffect(() => {
    const pid = params.get('party')
    if (pid) get<Party>(`/api/v1/parties/${pid}`).then((p) => { setParty(p); setWalkIn(false) }).catch(() => undefined)
    // ADR-164: goods given instead of money — the bill goes on his khata, nothing is received
    if (pid && params.get('onkhata')) setPay(newPay('udhaar'))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = params.get('device')
    if (id && !lines.length)
      get<Device>(`/api/v1/devices/${id}`).then((d) => { setLines([newLine(d)]); setStep(1) }).catch(() => undefined)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps


  const subtotal = lines.reduce((s, l) => s + Number(l.price || 0), 0) + misc.reduce((s, x) => s + Number(x.qty || 0) * Number(x.unit_price || 0), 0)
  const base = Math.max(0, subtotal - Number(discount || 0))
  const phoneRates = lines.map((l) => (shopSet?.phones_tax_at_import && (l.device.category ?? 'phone') === 'phone' ? 0 : null))
  const taxAmount = taxOn ? billTax(lines.map((l) => Number(l.price || 0)), misc, Number(discount || 0), Number(rateShown || 0), phoneRates) : 0
  const total = Math.round((base + taxAmount) * 100) / 100
  const udhaar = pay.method === 'udhaar' || inst.on
  // a remittance may cover only part of the bill: the rest goes on the customer's khata
  // ADR-211 (owner 2026-12-30): on udhaar the part paid now may be given in several ways — then
  // what was paid now is those parts added up (`free`), and the rest stays udhaar
  const freeSplit = split.on && pay.method === 'udhaar' && !inst.on
  const paid = udhaar ? Math.min(freeSplit ? splitSum(split) : Number(paidNow || 0), total) : pay.method === 'remittance' ? Math.min(remitPkr(pay), total) : total
  const owes = paid < total
  // owner 2026-11-06: cash given above the bill — change, or (customer owes from before) his old udhaar
  // ADR-211: a payment in several ways — on a bill paid in full, or on the part paid now on udhaar
  const splitHere = !inst.on && (pay.method === 'udhaar' || ['cash', 'online', 'cheque'].includes(pay.method))
  const splitOn = split.on && splitHere
  const extra = pay.method === 'cash' && !udhaar && !splitOn && cashGiven !== '' ? Math.max(0, Number(cashGiven) - paid) : 0
  const oldDue = party ? Math.max(0, Number(party.balance) || 0) : 0
  const adjust = toKhata && party ? Math.min(extra, oldDue) : 0
  const pendingLine = lines.find((l) => l.device.verification_status === 'pending')
  const flaggedLine = lines.find((l) => l.device.verification_status === 'flagged')
  const manager = role === 'owner' || role === 'manager'
  // a pending check may be skipped by whoever sells; a stolen flag needs the owner/manager and a reason
  // FR-VER-04: only the owner may sell a phone flagged as possibly stolen (backend Cap.VERIFY_OVERRIDE)
  const isOwner = role === 'owner'
  const checkOk = (!pendingLine || !!overrideReason) && (!flaggedLine || (isOwner && overrideReason.trim().length >= 3))
  const notSellableErr = m.error instanceof ApiError && (m.error.code === 'not_sellable' || m.error.code === 'device_flagged')
  // owner: no selling below the buying price; only the owner/manager may, after saying so
  // (the buying price is only sent to them; for others the server refuses with below_cost)
  const belowCost = (l: Line) => l.device.cost_price != null && l.price !== '' && Number(l.price) < Number(l.device.cost_price)
  const lossLine = lines.some(belowCost)
  // ADR-193: the customer's udhaar limit is said before the tap, never first by the server's refusal
  const limit = party?.credit_limit != null ? Number(party.credit_limit) : null
  const owedAfter = (Number(party?.balance) || 0) + (total - paid)
  const overLimit = limit !== null && owes && owedAfter > limit
  const instRest = Math.max(0, total - paid)
  const instMonthly = inst.monthly !== '' ? Number(inst.monthly) : Math.ceil(instRest / Math.max(1, Number(inst.months) || 1))
  const instOk = !inst.on || (!!party && instRest > 0 && Number(inst.months) >= 1 && instMonthly > 0 && instMonthly * (Number(inst.months) - 1) < instRest)
  const canSave = instOk && (!lossLine || (manager && lossOk)) && (!overLimit || (manager && limitOk)) && checkOk && total > 0 && (splitOn ? splitReady(split, freeSplit ? total : paid, freeSplit) : billPayReady(pay, part, paid)) && (!!party || walkIn) && (!owes || !!party) && lines.every((l) => Number(l.price) > 0) && misc.every((x) => x.description.trim() && Number(x.unit_price) > 0 && (x.stock === undefined || negativeOk || Number(x.qty) <= x.stock))
  // owner addendum 5: the price pre-filled for an item depends on the customer (dealer → wholesale,
  // a running promo → promo, else retail); lines the seller has not touched follow a customer change
  const priceItem = async (it: { id: string; qty: number; price: string; name: string; name_ur: string | null }, pid: string | null) => {
    try { return await get<PriceFor>(`/api/v1/accessories/${it.id}/price${pid ? `?party_id=${pid}` : ''}`) } catch { return { price: it.price, tier: 'retail' as const, min_price: null, qty: it.qty, warranty_days: 0 } }
  }
  const addItem = async (it: { id: string; qty: number; price: string; name: string; name_ur: string | null }) => {
    const pr = await priceItem(it, party?.id ?? null)
    setMisc((ms) => {
      const same = ms.find((m) => m.accessory_id === it.id)
      if (same) return ms.map((m) => (m === same ? { ...m, qty: String(negativeOk ? Number(m.qty || 0) + 1 : Math.min(Number(m.qty || 0) + 1, it.qty)) } : m))
      return [...ms, { key: uid(), description: ur && it.name_ur ? it.name_ur : it.name, qty: '1', unit_price: String(Number(pr.price) || ''), accessory_id: it.id, stock: pr.qty, tier: pr.tier, min_price: pr.min_price, warranty_days: pr.warranty_days, tax_rate: pr.tax_rate ?? null, auto: true }]
    })
  }
  useEffect(() => {
    const auto = misc.filter((x) => x.accessory_id && x.auto)
    if (!auto.length) return
    void Promise.all(auto.map((x) => priceItem({ id: x.accessory_id!, qty: x.stock ?? 0, price: x.unit_price, name: x.description, name_ur: null }, party?.id ?? null).then((pr) => [x.key, pr] as const))).then((rows) => {
      const by = new Map(rows)
      setMisc((ms) => ms.map((x) => (by.has(x.key) && x.auto ? { ...x, unit_price: String(Number(by.get(x.key)!.price) || ''), tier: by.get(x.key)!.tier, min_price: by.get(x.key)!.min_price } : x)))
    })
  }, [party?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const setLine = (l: Line, patch: Partial<Line>) => setLines((ls) => ls.map((x) => (x.device.id === l.device.id ? { ...x, ...patch } : x)))

  function pickMany(ds: Device[]) {
    if (!ds.length) return
    setLines((ls) => [...ls, ...ds.filter((x) => !ls.some((l) => l.device.id === x.id)).map(newLine)])
    setPicked([])
    setMulti(false)
    setStep(1)
    for (const x of ds) get<DeviceDetail>(`/api/v1/devices/${x.id}`).then((full) => setLines((ls) => ls.map((l) => (l.device.id === x.id && !Object.keys(l.acc).length ? { ...l, acc: newLine(full).acc } : l)))).catch(() => undefined)
  }

  function pickDevice(d: Device) {
    setLines((ls) => (ls.some((l) => l.device.id === d.id) ? ls : [...ls, newLine(d)]))
    setPicking(false)
    setStep(1)
    // the stock list has no box/charger details; fetch them so they start as "given"
    get<DeviceDetail>(`/api/v1/devices/${d.id}`)
      .then((full) => setLines((ls) => ls.map((x) => (x.device.id === d.id && !Object.keys(x.acc).length ? { ...x, acc: newLine(full).acc } : x))))
      .catch(() => undefined)
  }

  // owner addendum 4: a hardware scan puts the phone (asking price prefilled) or item on the bill;
  // a second scan of an item adds one more; a sold phone says so instead of being added
  const [scanNote, setScanNote] = useState<{ code: string; status?: string; deviceId?: string } | null>(null)
  useScan(step === 2 ? null : async (code) => {
    try {
      const r = await lookupCode(code)
      if (r.kind === 'device' && r.device) {
        if (r.sellable) { beep('ok'); setScanNote(null); const full = await get<DeviceDetail>(`/api/v1/devices/${r.device.id}`); pickDevice(full as unknown as Device); return }
        beep('error'); setScanNote({ code, status: r.status, deviceId: r.device.id }); return
      }
      if (r.kind === 'item' && r.item) {
        const it = r.item
        if (!r.sellable) { beep('error'); setScanNote({ code, status: 'no_qty' }); return }
        beep('ok'); setScanNote(null)
        await addItem(it)
        setStep(1)
        return
      }
      beep('error'); setScanNote({ code })
    } catch { beep('error'); setScanNote({ code }) }
  })

  function resetCart() {
    setLines([]); setMisc([]); setParty(null); setPaidNow(''); setCashGiven(''); setDiscount(''); setPay(newPay()); setPart(newPay()); setSplit(newSplit()); setWalkIn(false); setTaxOn(false); setTaxRate(''); setMore(false); setOverrideReason(''); setLossOk(false); setInst({ on: false, months: '6', monthly: '', dueDay: '10', firstDue: '', gName: '', gPhone: '', gCnic: '' })
  }

  async function holdSale() {
    const cart: Cart = { lines, misc, discount, pay, party, paidNow, taxOn, taxRate, more }
    await hold.mutateAsync({ label: holdName.trim() || party?.name || null, total, items: lines.length + misc.length, cart })
    clearDrafts('sale.')
    resetCart()
    setHolding(false)
    setHoldName('')
    setHoldMsg({ k: 'held' })
    setStep(0)
  }

  async function resume(h: HeldSale<Cart>) {
    const c = h.cart
    // a phone may have been sold while the bill was held: it comes off this bill
    const now = await Promise.all(c.lines.map((l) => get<Device>(`/api/v1/devices/${l.device.id}`).catch(() => null)))
    const still = c.lines.filter((_, i) => now[i]?.status === 'in_stock' || now[i]?.status === 'faulty')
    await api('DELETE', `/api/v1/sales/held/${h.id}`).catch(() => undefined)
    setLines(still); setMisc(c.misc ?? []); setDiscount(c.discount ?? ''); setPay(c.pay ?? newPay()); setParty(c.party ?? null)
    setPaidNow(c.paidNow ?? ''); setTaxOn(!!c.taxOn); setTaxRate(c.taxRate ?? ''); setMore(!!c.more)
    setHoldMsg(still.length < c.lines.length ? { k: 'sold', n: c.lines.length - still.length } : null)
    setHeldOpen(false)
    m.reset()
    setStep(1)
  }

  async function submit(pin: string | null = null) {
    const body = {
      party_id: party?.id ?? null,
      approval_pin: pin || undefined,
      due_date: udhaar && !inst.on && dueDate ? dueDate : undefined,
      devices: lines.map((l) => ({ device_id: l.device.id, price: Number(l.price || 0), warranty_days: Number(l.warranty_days || 0), new_asking_price: l.revise && l.new_asking !== '' && l.new_asking != null ? Number(l.new_asking) : undefined, asking_reason: l.revise && l.asking_reason ? l.asking_reason : undefined, ...accOut(l.acc) })),
      misc: misc.map((x) => ({ description: x.description.trim(), qty: Number(x.qty || 1), unit_price: Number(x.unit_price || 0), accessory_id: x.accessory_id })),
      discount: Number(discount || 0),
      tax_rate: taxOn ? Number(rateShown || 0) : 0,
      paid,
      cash_tendered: !splitOn && pay.method === 'cash' && cashGiven !== '' && Number(cashGiven) >= paid ? Number(cashGiven) : undefined,
      khata_adjust: adjust > 0 ? adjust : undefined,
      payment: splitOn ? undefined : pay.method === 'udhaar' ? billPayment(pay, part, paid) : payInfo(pay),
      parts: splitOn ? splitParts(split, paid, freeSplit) : undefined,
      override_reason: overrideReason || undefined,
      below_cost_ok: lossLine && lossOk,
      over_limit_ok: overLimit && limitOk ? true : undefined,
      installments: inst.on ? { months: Number(inst.months), monthly: inst.monthly !== '' ? Number(inst.monthly) : null, due_day: Number(inst.dueDay) || 10, first_due: inst.firstDue || null, guarantor_name: inst.gName || null, guarantor_phone: inst.gPhone || null, guarantor_cnic: inst.gCnic || null } : undefined,
    }
    const res = replaceId ? await rep.mutateAsync({ ...body, reason: replaceWhy.trim() }) : await m.mutateAsync(body)
    clearDrafts('sale.')
    if (isQueued(res)) {
      // no internet: the sale waits on the phone (the strip under the header says so)
      resetCart()
      m.reset()
      setConfirming(false)
      setStep(0)
      return
    }
    setConfirming(false)
    setResult(res)
    setStep(2)
  }

  const chip = (on: boolean) => `tap flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('md') : 'text-[15px]'}`

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="counter.sell" help={<Help term="sale.page" />} onBack={back} />
      <div className="lg:hidden"><Stepper steps={[trade.mobiles ? 'counter.whichPhone' : 'goods.sellWhat', 'counter.howMuch', 'counter.doneTitle']} current={step} onStep={step < 2 ? setStep : undefined} /></div>

      {replaceId ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-gold/40 bg-gold/15 px-3 py-2.5" data-testid="sale-editing">
          <span className="text-sm font-bold text-ink">{pick('sedit.editing').replace('{{no}}', replaceNo)}</span>
          <BiInput label="common.reason" value={replaceWhy} onChange={(e) => setReplaceWhy(e.target.value)} minLength={3} data-testid="sale-edit-reason" />
        </div>
      ) : null}
      {holdMsg?.k === 'held' ? <BiAlert text="hold.done" kind="success" /> : null}
      {scanNote ? (
        <div className="flex items-center gap-3 rounded-2xl border border-payable/30 bg-payable-tint/40 px-4 py-3" role="alert" data-testid="scan-note">
          <span className="flex min-w-0 flex-1 flex-col">
            <BiLabel text={scanNote.status === 'no_qty' ? 'barcode.noQty' : scanNote.status ? 'barcode.notSellable' : 'barcode.notFound'} size="sm" bold tone="text-payable" />
            <span className="num truncate text-xs text-muted" dir="ltr">{scanNote.code}{scanNote.status && scanNote.status !== 'no_qty' ? ` · ${pick(`stock.status.${scanNote.status}`)}` : ''}</span>
          </span>
          {scanNote.deviceId ? <button type="button" onClick={() => nav(`/stock/${scanNote.deviceId}`)} className="tap h-9 rounded-xl border border-line px-3 text-xs font-bold">{pick('barcode.openHistory')}</button> : null}
          {scanNote.deviceId && scanNote.status === 'sold' ? <button type="button" onClick={() => nav(`/return/new?device=${scanNote.deviceId}`)} className="tap h-9 rounded-xl bg-ink px-3 text-xs font-bold text-ground">{pick('counter.returnJob')}</button> : null}
          {!scanNote.deviceId ? <button type="button" onClick={() => nav(`/purchase/new?code=${encodeURIComponent(scanNote.code)}`)} className="tap h-9 rounded-xl bg-ink px-3 text-xs font-bold text-ground">{pick('barcode.addIt')}</button> : null}
        </div>
      ) : null}
      {holdMsg?.k === 'sold' ? <BiAlert text={soldText(pick, holdMsg.n)} kind="info" /> : null}

      <div className={laptop && step !== 2 ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-start gap-6' : 'contents'}>
      {step === 0 || (laptop && step !== 2) ? (
        <div className="flex flex-col gap-3">
          {has('held_sales') ? <HeldButton count={held?.length ?? 0} onClick={() => setHeldOpen(true)} /> : null}
          {trade.devices ? (<>
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1"><SearchBox value={q} onChange={setQ} placeholder={has('accessories') ? 'sale.searchAll' : 'stock.searchPlaceholder'} scan /></div>
            <Help term="sale.search" size="sm" />
          </div>
          <div className="pills flex flex-wrap items-center gap-1.5">
            {(['', ...(trade.mobiles ? (['phone', 'tablet', 'watch'] as const) : []), ...(has('laptops') ? (['laptop'] as const) : []), ...(has('accessories') ? (['items'] as const) : [])] as const).map((c) => (
              <button key={c || 'all'} type="button" aria-pressed={devCat === c} onClick={() => setDevCat(c)} data-testid={`sale-cat-${c || 'all'}`} className={`tap h-10 rounded-full border-2 px-3.5 font-bold ${devCat === c ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[13px]'}`}>
                {pick(c === 'items' ? 'stock.accessories' : c ? `devcat.${c}` : 'common.all')}
              </button>
            ))}
            <Help term="sale.devCat" size="sm" />
          </div>
          {devCat === 'items' ? null : (<>
          <div className="flex items-center gap-1">
            <button type="button" role="switch" aria-checked={multi} onClick={() => { setMulti(!multi); setPicked([]) }} className={`tap inline-flex h-10 items-center gap-2 rounded-full border-2 px-3.5 font-bold ${multi ? 'border-emerald bg-emerald-tint text-emerald-deep' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[13px]'}`} data-testid="sale-multi">
              <span className={`flex h-4 w-4 items-center justify-center rounded border ${multi ? 'border-emerald bg-emerald text-white' : 'border-line'}`}>{multi ? <Check size={12} /> : null}</span>{pick('sale.multi')}
            </button>
            <Help term="sale.multiPick" size="sm" />
          </div>
          <span className="flex items-center gap-1"><BiLabel text="counter.tapPhone" size="sm" tone="text-muted" /><Help term="sale.pickPhone" size="sm" /></span>
          </>)}
          {devCat !== 'items' && stock?.length ? (
            <List>
              {stock.map((d) => multi ? (
                <div key={d.id} className={`flex items-center ${picked.includes(d.id) ? 'bg-emerald-tint/50' : ''}`} data-testid="sale-pick-row">
                  <span className={`ms-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${picked.includes(d.id) ? 'border-emerald bg-emerald text-white' : 'border-line bg-surface'}`}>{picked.includes(d.id) ? <Check size={16} /> : null}</span>
                  <div className="min-w-0 flex-1"><DeviceRow d={d} onClick={() => setPicked((p) => (p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id]))} /></div>
                </div>
              ) : <DeviceRow key={d.id} d={d} onClick={() => pickDevice(d)} />)}
            </List>
          ) : shownItems.length ? null : (
            <BiLabel text={devCat === 'items' ? 'items.noneSell' : 'counter.noStock'} size="md" tone="text-muted" align="center" className="py-6" />
          )}
          <SaleItemHits items={shownItems} heading={devCat !== 'items'} onPick={async (it) => { await addItem(it); setStep(1) }} />
          {multi && picked.length ? <BiButton text={{ en: pick('sale.addPicked').replace('{{n}}', String(picked.length)), ur: pick('sale.addPicked').replace('{{n}}', String(picked.length)), roman: pick('sale.addPicked').replace('{{n}}', String(picked.length)) }} icon={<Check size={20} />} full onClick={() => pickMany((stock ?? []).filter((x) => picked.includes(x.id)))} data-testid="sale-add-picked" /> : null}
          </>) : <BiLabel text="goods.tapItem" size="md" tone="text-muted" />}
          {has('accessories') ? <BiButton text={trade.devices ? 'items.sellButton' : 'goods.sellItem'} icon={<Watch size={20} />} variant={trade.devices ? 'secondary' : 'primary'} full onClick={() => setPickingItem(true)} data-testid="sell-item" /> : null}
          <div className="flex items-center gap-1">
            <IconChip icon={<Headphones size={18} />} text="counter.otherItem" onClick={() => { setMisc([{ key: uid(), description: '', qty: '1', unit_price: '' }]); setStep(1) }} />
            <Help term="sale.items" size="sm" />
          </div>
        </div>
      ) : null}

      {step === 1 || (laptop && step !== 2) ? (
        <div className="flex flex-col gap-3">
          {laptop && !lines.length && !misc.length ? <div className="card flex items-center gap-3 border-dashed"><Smartphone size={20} className="shrink-0 text-muted" /><BiLabel text={trade.devices ? 'counter.tapPhone' : 'goods.tapItem'} size="md" tone="text-muted" /></div> : null}
          {/* several of one model on the bill: one price typed once for all of them */}
          {Object.entries(lines.reduce<Record<string, number>>((m, l) => ({ ...m, [groupOf(l.device)]: (m[groupOf(l.device)] ?? 0) + 1 }), {})).filter(([, c]) => c >= 2).map(([g, c]) => (
            <div key={g} className="flex flex-wrap items-end gap-2 rounded-2xl border-2 border-dashed border-emerald/50 bg-emerald-tint/30 p-3" data-testid="sale-group">
              <span className="flex min-w-0 basis-full items-center gap-1"><span className="truncate text-[15px] font-extrabold">{g} × {c}</span><Help term="sale.priceAll" size="sm" /></span>
              <div className="min-w-0 flex-1"><BiInput label="sale.priceEach" help={null} type="number" inputMode="numeric" min={0} value={groupPrice[g] ?? ''} onChange={(e) => setGroupPrice({ ...groupPrice, [g]: e.target.value })} className="num" data-testid="sale-group-price" /></div>
              <BiButton text={{ en: pick('sale.setAll').replace('{{n}}', String(c)), ur: pick('sale.setAll').replace('{{n}}', String(c)), roman: pick('sale.setAll').replace('{{n}}', String(c)) }} size="md" variant="secondary" disabled={!groupPrice[g] || Number(groupPrice[g]) <= 0} onClick={() => setLines(lines.map((x) => (groupOf(x.device) === g ? { ...x, price: String(Number(groupPrice[g])) } : x)))} data-testid="sale-group-set" />
            </div>
          ))}
          {lines.map((l) => (
            <div key={l.device.id} className="card flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-extrabold">{l.device.brand_name} {l.device.model_name}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <span dir="ltr">{l.device.imei1}</span>
                    {l.device.verification_status === 'pending' || l.device.verification_status === 'flagged' ? <Chip text={`stock.verification.${l.device.verification_status}`} tone={l.device.verification_status === 'flagged' ? 'bad' : 'warn'} /> : null}
                    <FaultChip faults={l.device.faults} />
                  </div>
                </div>
                <button type="button" aria-label={pick('crud.delete')} onClick={() => setLines(lines.filter((x) => x.device.id !== l.device.id))} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1 text-payable">
                  <Trash2 size={16} />
                <BtnText k={'crud.delete'} /></button>
              </div>
              {l.device.asking_price ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full bg-ground px-3 py-1 font-bold ${ur ? cls('sm') : 'text-xs'}`}><TagIcon size={12} />{pick('confirm.asking')}: <span className="num" dir="ltr">{Number(l.new_asking && l.revise ? l.new_asking : l.device.asking_price).toLocaleString('en-US')}</span></span>
                  <Help term="asking" size="sm" />
                  <label className="tap inline-flex cursor-pointer items-center gap-2"><input type="checkbox" checked={!!l.revise} onChange={(e) => setLine(l, { revise: e.target.checked, new_asking: e.target.checked ? String(Number(l.device.asking_price)) : '' })} className="h-5 w-5 accent-[rgb(var(--emerald))]" /><span className={`font-bold ${ur ? cls('sm') : 'text-xs'}`}>{pick('confirm.reviseAsking')}</span></label>
                  <Help term="sale.reviseAsking" size="sm" />
                  {Number(l.price) > 0 && Number(l.price) < Number(l.revise && l.new_asking ? l.new_asking : l.device.asking_price) ? <span className={`text-warn ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick('confirm.underAskingShort')}</span> : null}
                </div>
              ) : null}
              {l.revise ? (
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-ground p-2">
                  <BiInput label="confirm.newAsking" help={<Help term="sale.newAsking" size="sm" />} type="number" inputMode="numeric" min={0} value={l.new_asking ?? ''} onChange={(e) => setLine(l, { new_asking: e.target.value })} className="num" />
                  <BiInput label="confirm.reason" help={<Help term="sale.askingReason" size="sm" />} value={l.asking_reason ?? ''} onChange={(e) => setLine(l, { asking_reason: e.target.value })} />
                </div>
              ) : null}
              <BiInput label="counter.soldFor" help={<Help term="sale.soldFor" size="sm" />} type="number" inputMode="numeric" min={0} value={l.price} onChange={(e) => setLines(lines.map((x) => (x.device.id === l.device.id ? { ...x, price: e.target.value } : x)))} className="num text-2xl" />
              <PriceHint modelId={l.device.model_id} storageId={l.device.storage_id} condition={l.device.condition} excludeDeviceId={l.device.id} onUse={(p) => setLine(l, { price: String(p) })} />
              {belowCost(l) ? (
                <div className="flex flex-col gap-2 rounded-2xl bg-expense p-3 text-expense-fg">
                  <div className="flex items-start gap-2">
                    <TriangleAlert size={20} className="mt-0.5 shrink-0" />
                    <span className={`flex-1 font-semibold ${cls('sm')}`}>{pick('field.belowCost').replace('{{cost}}', `${withCur(Number(l.device.cost_price).toLocaleString('en-US'))}`)}</span>
                    <span className="[&_button]:text-current"><Help term="sale.belowCost" size="sm" /></span>
                  </div>
                  {manager ? (
                    <button type="button" aria-pressed={lossOk} onClick={() => setLossOk(!lossOk)} className={chip(lossOk)}><Check size={20} />{pick('field.belowCostOk')}</button>
                  ) : (
                    <BiLabel text="field.belowCostBlocked" size="sm" bold tone="text-current" />
                  )}
                </div>
              ) : null}
              <div>
                <div className="mb-1.5 flex items-center gap-1"><BiLabel text="accx.warranty" size="md" bold /><Help term="warranty" /></div>
                <div className="pills flex flex-wrap gap-1.5">
                  {WARRANTY.map((w) => (
                    <button key={w} type="button" aria-pressed={Number(l.warranty_days) === w} onClick={() => setLine(l, { warranty_days: String(w) })} className={`tap h-11 rounded-full border-2 px-3.5 font-bold ${Number(l.warranty_days) === w ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[13px]'}`}>
                      {pick(`accx.w${w}`)}
                    </button>
                  ))}
                </div>
              </div>
              <AccessoryPicker mode="sell" category={l.device.category ?? 'phone'} value={l.acc} onChange={(acc) => setLine(l, { acc })} />
            </div>
          ))}
          {misc.map((x) => (
            <div key={x.key} className={`card grid items-end gap-2 ${x.accessory_id ? 'grid-cols-[1fr_1fr_auto]' : 'grid-cols-[1fr_64px_104px_auto]'}`}>
              {x.accessory_id ? (
                // an item from stock: its whole name on its own line, then how many and the price
                <div className="col-span-3 flex min-w-0 flex-col">
                  <span className="text-base font-extrabold">{x.description}</span>
                  <span className={`flex flex-wrap items-center gap-1.5 text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick('items.inStock')} <span className="num">{x.stock}</span>
                    {x.tier && x.tier !== 'retail' ? <><Chip text={`acc.tier.${x.tier}`} tone={x.tier === 'promo' ? 'warn' : 'ink'} /><Help term="sale.tier" size="sm" /></> : null}
                    {x.warranty_days ? <span dir="ltr">· {pick('sale.warrantyDays')} {x.warranty_days}</span> : null}
                    {x.min_price != null && Number(x.unit_price) > 0 && Number(x.unit_price) < Number(x.min_price) ? <><Chip text="acc.belowMin" tone="bad" /><Help term="sale.belowMin" size="sm" /></> : null}
                  </span>
                </div>
              ) : (
                <BiInput label="counter.itemName" help={<Help term="sale.itemName" size="sm" />} value={x.description} onChange={(e) => setMisc(misc.map((y) => (y.key === x.key ? { ...y, description: e.target.value } : y)))} />
              )}
              <BiInput label="purchase.qty" help={<Help term="common.qty" size="sm" />} type="number" inputMode="numeric" min={1} max={negativeOk ? undefined : x.stock} error={x.stock !== undefined && !negativeOk && Number(x.qty) > x.stock ? 'items.tooMany' : null} value={x.qty} onChange={(e) => setMisc(misc.map((y) => (y.key === x.key ? { ...y, qty: e.target.value } : y)))} />
              <BiInput label="sale.unitPrice" help={<Help term="sale.unitPrice" size="sm" />} type="number" inputMode="numeric" min={0} value={x.unit_price} onChange={(e) => setMisc(misc.map((y) => (y.key === x.key ? { ...y, unit_price: e.target.value, auto: false } : y)))} />
              <button type="button" aria-label={pick('crud.delete')} onClick={() => setMisc(misc.filter((y) => y.key !== x.key))} className="tap mb-2 inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-payable">
                <Trash2 size={16} />
              <BtnText k={'crud.delete'} /></button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {trade.devices ? <IconChip icon={<Smartphone size={18} />} text="counter.addAnother" onClick={() => setPicking(true)} /> : null}
            {has('accessories') ? <IconChip icon={<Watch size={18} />} text={trade.devices ? 'items.sellButton' : 'goods.sellItem'} onClick={() => setPickingItem(true)} /> : null}
            <IconChip icon={<Headphones size={18} />} text="counter.otherItem" onClick={() => setMisc([...misc, { key: uid(), description: '', qty: '1', unit_price: '' }])} />
            {!more ? <IconChip icon={<SlidersHorizontal size={18} />} text="counter.moreOptions" onClick={() => setMore(true)} /> : null}
            <Help term="sale.items" size="sm" />
          </div>
          {more ? <BiInput label="common.discount" help={<Help term="common.discount" size="sm" />} type="number" inputMode="numeric" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} /> : null}

          {has('tax') ? <div className="flex items-center gap-1"><label className="tap flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface px-4">
            <input type="checkbox" checked={taxOn} onChange={(e) => setTaxOn(e.target.checked)} className="h-6 w-6 accent-[rgb(var(--emerald))]" />
            <BiLabel text="saleTax.add" size="md" bold className="flex-1" />
            {taxOn ? <span className="num text-sm text-muted" dir="ltr">+ {withCur(taxAmount.toLocaleString('en-US'))}</span> : null}
          </label><Help term="common.tax" size="sm" /></div> : null}
          {taxOn ? <BiInput label="saleTax.rate" help={<Help term="sale.taxRate" size="sm" />} type="number" inputMode="decimal" min={0} max={100} value={rateShown} onChange={(e) => setTaxRate(e.target.value)} className="num" /> : null}

          <div className="flex items-center gap-1"><BiLabel text="counter.howPaid" size="md" bold /><Help term="udhaar" /></div>
          {onKhata && party ? <span className={`rounded-2xl bg-gold/15 px-3 py-2 font-semibold text-ink ${ur ? cls('sm') : 'text-sm'}`} data-testid="goods-banner">{pick('gpay.banner.out').replace('{{name}}', party.name)}</span> : null}
          <PayPicker value={pay} onChange={(p) => { setGoods(false); setPay(p) }} remittance goods={trade.devices ? () => setGoods(!goods) : undefined} goodsOn={goods} />
          {splitHere && !udhaar && !goods ? <SplitPay value={split} onChange={setSplit} total={paid} /> : null}
          {/* ADR-164: the buyer gives his old phone or an item for part of the bill */}
          {goods ? <GoodsInstead dir="take" where="sale" party={walkIn ? null : party} exchangeTo={lines.length === 1 && !misc.length ? `/exchange/new?device=${lines[0].device.id}&price=${lines[0].price}${party && !walkIn ? `&party=${party.id}` : ''}` : null} onGo={() => nav(`/purchase/new?party=${party!.id}&onkhata=1&then=sale`)} /> : null}
          {has('installments') && lines.length ? (
            <div className="flex items-center gap-1">
              <label className="tap flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface px-4">
                <input type="checkbox" checked={inst.on} onChange={(e) => { setI({ on: e.target.checked }); if (e.target.checked && pay.method === 'udhaar') setPay(newPay()) }} className="h-6 w-6 accent-[rgb(var(--emerald))]" />
                <HandCoins size={20} className="text-khata-icon" />
                <BiLabel text="inst.sellOn" size="md" bold className="flex-1" />
              </label>
              <Help term="sale.inst.on" size="sm" />
            </div>
          ) : null}
          {inst.on ? (
            <div className="flex flex-col gap-3 rounded-3xl bg-khata p-3 text-khata-fg">
              <PartyPicker value={party} onChange={setParty} kind="customer" label="counter.whoTakes" />
              <BiInput label="inst.advance" help={<Help term="sale.inst.advance" size="sm" />} type="number" inputMode="numeric" min={0} max={total} value={paidNow} onChange={(e) => setPaidNow(e.target.value)} className="num" hint="inst.advanceHint" />
              <div>
                <span className="mb-1.5 flex items-center gap-1"><BiLabel text="inst.months" size="md" bold tone="text-current" /><Help term="sale.inst.months" size="sm" /></span>
                <div className="pills flex flex-wrap gap-1.5">
                  {['3', '6', '9', '12', '18', '24'].map((m) => (
                    <button key={m} type="button" aria-pressed={inst.months === m} onClick={() => setI({ months: m, monthly: '' })} className={`tap num h-11 rounded-full border-2 px-4 text-sm ${inst.months === m ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`}>{m}</button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <BiInput label="inst.monthly" help={<Help term="sale.inst.monthly" size="sm" />} type="number" inputMode="numeric" min={1} value={inst.monthly !== '' ? inst.monthly : String(instMonthly || '')} onChange={(e) => setI({ monthly: e.target.value })} className="num" />
                <BiInput label="inst.dueDay" help={<Help term="sale.inst.dueDay" size="sm" />} type="number" inputMode="numeric" min={1} max={28} value={inst.dueDay} onChange={(e) => setI({ dueDay: e.target.value })} className="num" />
              </div>
              <BiInput label="inst.firstDue" help={<Help term="sale.inst.firstDue" size="sm" />} type="date" value={inst.firstDue} onChange={(e) => setI({ firstDue: e.target.value })} dir="ltr" hint="inst.firstDueHint" />
              <span className={`font-semibold ${ur ? cls('sm') : 'text-sm'}`}>{pick('inst.summary').replace('{{rest}}', instRest.toLocaleString('en-US')).replace('{{m}}', inst.months).replace('{{x}}', instMonthly.toLocaleString('en-US'))}</span>
              <span className="flex items-center gap-1"><BiLabel text="inst.guarantor" size="md" bold tone="text-current" /><Help term="sale.inst.guarantor" size="sm" /></span>
              <BiInput label="inst.gName" help={<Help term="sale.inst.gName" size="sm" />} value={inst.gName} onChange={(e) => setI({ gName: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <PhoneInput label="inst.gPhone" value={inst.gPhone} onChange={(gPhone) => setI({ gPhone })} />
                <CnicInput label="inst.gCnic" help={<Help term="sale.inst.gCnic" size="sm" />} value={inst.gCnic} onChange={(gCnic) => setI({ gCnic })} />
              </div>
              {!instOk && party ? <BiAlert text="inst.badPlan" /> : null}
            </div>
          ) : null}

          {!udhaar && !(owes && remitPkr(pay) > 0) ? (
            <div className={`flex flex-col gap-2 rounded-3xl border-2 p-3 ${party || walkIn ? 'border-line' : 'border-gold'}`} data-testid="customer-box">
              {!walkIn ? <PartyPicker value={party} onChange={(p) => { setParty(p); if (p) setWalkIn(false); else setToKhata(false) }} kind="customer" label="sale.whoBuys" /> : null}
              {!party ? (
                <div className="flex items-center gap-1">
                  <label className={`tap flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2 ${walkIn ? 'border-ink bg-ground' : 'border-line bg-surface'}`} data-testid="walk-in">
                    <input type="checkbox" checked={walkIn} onChange={(e) => setWalkIn(e.target.checked)} className="h-6 w-6 shrink-0 accent-[rgb(var(--emerald))]" data-testid="walk-in-tick" />
                    <span className="well h-9 w-9 shrink-0 bg-ground text-muted"><UserRound size={18} /></span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <BiLabel text="sale.walkInTick" size="md" bold />
                      <BiLabel text="sale.walkInHint" size="sm" tone="text-muted" />
                    </span>
                  </label>
                  <Help term="picker.walkIn" size="sm" />
                </div>
              ) : null}
              {!party && !walkIn ? <BiLabel text="sale.pickOrWalkIn" size="sm" tone="text-gold-text" /> : null}
            </div>
          ) : null}

          {pay.method === 'cash' && !udhaar && !splitOn && total > 0 ? (
            <div className="flex flex-col gap-2">
            <div className="flex items-end gap-3" data-testid="cash-given">
              <div className="min-w-0 flex-1"><BiInput label="sale.cashGiven" help={<Help term="sale.cashGiven" size="sm" />} type="number" inputMode="numeric" min={0} value={cashGiven} onChange={(e) => setCashGiven(e.target.value)} className="num" /></div>
              {cashGiven !== '' && Number(cashGiven) >= paid ? (
                <div className="flex flex-col items-end pb-2">
                  <BiLabel text="sale.change" size="sm" tone="text-muted" />
                  <span className="num text-xl font-bold text-emerald-deep" dir="ltr" data-testid="change">{withCur((extra - adjust).toLocaleString('en-US'))}</span>
                </div>
              ) : cashGiven !== '' ? <BiLabel text="sale.cashShort" size="sm" tone="text-payable" /> : null}
            </div>
            {/* the customer owes from before: the extra may go against that instead of back as change */}
            {extra > 0 && oldDue > 0 ? (
              <div className="flex items-center gap-1">
                <label className="tap flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-khata px-4 py-2 text-khata-fg" data-testid="to-khata">
                  <input type="checkbox" checked={toKhata} onChange={(e) => setToKhata(e.target.checked)} className="h-6 w-6 shrink-0 accent-[rgb(var(--emerald))]" />
                  <span className={`min-w-0 flex-1 font-bold ${ur ? cls('sm') : 'text-sm'}`}>
                    {pick('sale.toKhata').replace('{{n}}', withCur(Math.min(extra, oldDue).toLocaleString('en-US'))).replace('{{due}}', withCur(oldDue.toLocaleString('en-US')))}
                  </span>
                </label>
                <Help term="sale.toKhata" size="sm" />
              </div>
            ) : null}
            </div>
          ) : null}

          {udhaar && !inst.on ? (
            <div className="flex flex-col gap-2 rounded-3xl bg-khata p-3 text-khata-fg">
              <BiInput label="counter.promiseDate" help={<Help term="sale.promiseDate" size="sm" />} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} dir="ltr" hint="counter.promiseHint" />
              <PartyPicker value={party} onChange={setParty} kind="customer" label="counter.whoTakes" />
              {splitOn ? null : <BiInput label="counter.paidNowOpt" help={<Help term="common.paid" size="sm" />} type="number" inputMode="numeric" min={0} max={total} value={paidNow} onChange={(e) => setPaidNow(e.target.value)} />}
              {splitOn ? null : <PartPay value={part} onChange={setPart} amount={paid} />}
              {splitHere ? <SplitPay value={split} onChange={setSplit} total={total} free /> : null}
            </div>
          ) : owes && remitPkr(pay) > 0 ? (
            <div className="flex flex-col gap-2 rounded-3xl bg-khata p-3 text-khata-fg">
              <span className={`font-bold ${cls('sm')}`}>{pick('paym.restUdhaar').replace('{{n}}', (total - paid).toLocaleString('en-US'))}</span>
              <PartyPicker value={party} onChange={setParty} kind="customer" label="counter.whoTakes" />
            </div>
          ) : null}

          {flaggedLine ? (
            <div className="flex flex-col gap-2 rounded-3xl bg-expense p-3 text-expense-fg">
              <div className="flex items-center gap-2"><ShieldAlert size={20} /><BiLabel text="counter.flaggedSale" size="md" bold tone="text-current" /><span className="[&_button]:text-current"><Help term="sale.flagged" size="sm" /></span></div>
              {isOwner ? <BiInput label="sale.override" help={<Help term="sale.override" size="sm" />} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} /> : null}
            </div>
          ) : pendingLine ? (
            <div className="flex flex-col gap-2 rounded-3xl bg-khata p-3 text-khata-fg">
              <div className="flex items-center gap-2"><ShieldAlert size={20} /><BiLabel text="counter.pendingSale" size="md" bold tone="text-current" /><span className="[&_button]:text-current"><Help term="sale.pendingCheck" size="sm" /></span></div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => nav(`/stock/${pendingLine.device.id}/verify`)} className={chip(false)}><ShieldCheck size={20} />{pick('counter.checkNow')}</button>
                <button type="button" aria-pressed={!!overrideReason} onClick={() => setOverrideReason(overrideReason ? '' : pick('purchase.skipReason'))} className={chip(!!overrideReason)}><UserCheck size={20} />{pick('counter.skipAndSell')}</button>
              </div>
            </div>
          ) : null}

          {overLimit ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-expense p-3 text-expense-fg" data-testid="sale-over-limit">
              <div className="flex items-start gap-2">
                <TriangleAlert size={20} className="mt-0.5 shrink-0" />
                <span className={`flex-1 font-semibold ${cls('sm')}`}>{pick('climit.over').replace('{{limit}}', withCur(limit!.toLocaleString('en-US'))).replace('{{after}}', withCur(owedAfter.toLocaleString('en-US')))}</span>
                <span className="[&_button]:text-current"><Help term="party.creditLimit" size="sm" /></span>
              </div>
              {manager ? (
                <button type="button" aria-pressed={limitOk} onClick={() => setLimitOk(!limitOk)} className={chip(limitOk)} data-testid="sale-over-limit-ok"><Check size={20} />{pick('climit.allow')}</button>
              ) : (
                <BiLabel text="climit.blocked" size="sm" bold tone="text-current" />
              )}
            </div>
          ) : null}

          <div className="hero flex flex-col gap-1 px-5 py-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1"><BiLabel text="common.total" size="md" tone="text-hero-text" bold /><span className="[&_button]:text-hero-text"><Help term="sale.total" size="sm" /></span></span>
              <span className="num text-3xl" dir="ltr">{withCur(total.toLocaleString('en-US'))}</span>
            </div>
            {taxOn && taxAmount > 0 ? (
              <span className={`text-hero-text/75 ${ur ? cls('sm') : 'text-xs font-semibold'}`} dir="ltr">
                {pick('saleTax.incl')} {withCur(taxAmount.toLocaleString('en-US'))} ({misc.some((m) => m.tax_rate != null && m.tax_rate !== '' && Number(m.tax_rate) !== Number(rateShown)) ? pick('saleTax.byItem') : `${rateShown}%`})
              </span>
            ) : null}
            {owes ? (
              <div className="flex items-center justify-between border-t border-white/15 pt-1.5">
                <span className="flex items-center gap-1"><BiLabel text="counter.remaining" size="sm" tone="text-gold-text" bold /><span className="[&_button]:text-gold-text"><Help term="common.remaining" size="sm" /></span></span>
                <span className="num text-xl text-gold-text" dir="ltr">{(total - paid).toLocaleString('en-US')}</span>
              </div>
            ) : null}
          </div>
          {notSellableErr ? <Chip text="sale.notSellable" tone="bad" /> : null}
          <ErrorText error={m.error ?? rep.error} />
          <BiButton text="sale.complete" icon={<Check size={20} />} full loading={(m.isPending || rep.isPending) && !confirming} disabled={!canSave || (!!replaceId && replaceWhy.trim().length < 3)} onClick={() => { if (lines.length) { m.reset(); setConfirming(true) } else void submit() }} />
          {(lines.length || misc.length) && has('held_sales') ? <BiButton text="hold.button" icon={<CirclePause size={20} />} full variant="secondary" onClick={() => { setHoldName(party?.name ?? ''); hold.reset(); setHolding(true) }} /> : null}
          {!lines.length && !misc.length && !laptop ? <BiButton text="counter.whichPhone" variant="secondary" full onClick={() => setStep(0)} /> : null}
        </div>
      ) : null}
      </div>

      {step === 2 && result ? (
        <div className="flex flex-col gap-3 lg:mx-auto lg:w-full lg:max-w-xl">
          <div className="flex flex-col items-center gap-1 rounded-3xl bg-sell px-5 py-7 text-sell-fg">
            <span className="well mb-1 h-16 w-16 rounded-full bg-emerald text-white"><Check size={34} /></span>
            <BiLabel text="sale.created" size="lg" bold tone="text-current" align="center" />
            <span className="num text-[34px]" dir="ltr">{withCur(Number(result.total).toLocaleString('en-US'))}</span>
            <span className="num text-sm opacity-80" dir="ltr">{result.no}</span>
            {result.party_balance_after && Number(result.party_balance_after) !== 0 ? (
              <span className={ur ? cls('sm') : 'text-sm font-semibold'}>{pick('party.balance')}: <span className="num" dir="ltr">{Number(result.party_balance_after).toLocaleString('en-US')}</span></span>
            ) : null}
          </div>
          <DocLangPicker />
          <BiButton text="sale.printThermal" icon={<Printer size={20} />} full onClick={() => openPrintable(`/api/v1/sales/${result.id}/receipt?format=thermal`)} />
          <BiButton text="sale.printA4" icon={<FileText size={20} />} full variant="secondary" onClick={() => openPrintable(`/api/v1/sales/${result.id}/receipt?format=a4`)} />
          <WaShare kind="sale" id={result.id} />
          <DocActions path={`/api/v1/sales/${result.id}/receipt?format=a4`} name={`invoice-${result.no}`} title={result.no} picker={false} />
          <BiButton text="counter.newSale" icon={<Plus size={20} />} full variant="ghost" onClick={() => { resetCart(); setResult(null); setHoldMsg(null); setStep(0); m.reset() }} />
          <BiButton text="sale.viewSale" icon={<Receipt size={20} />} full variant="ghost" onClick={() => nav(`/sales/${result.id}`)} />
        </div>
      ) : null}

      <SaleConfirm
        open={confirming}
        onClose={() => setConfirming(false)}
        lines={lines.map((l) => ({ label: `${l.device.brand_name} ${l.device.model_name}`, imei: l.device.imei1, asking: l.device.asking_price ? Number(l.device.asking_price) : null, newAsking: l.revise && l.new_asking ? Number(l.new_asking) : null, sold: Number(l.price || 0), cost: l.device.cost_price != null ? Number(l.device.cost_price) : null, reason: l.asking_reason }))}
        misc={misc.reduce((s, x) => s + Number(x.qty || 0) * Number(x.unit_price || 0), 0)}
        total={total}
        paid={paid}
        partyName={party?.name ?? null}
        error={m.error ?? rep.error}
        onConfirm={async (pin) => { try { await submit(pin) } catch { /* shown in the sheet */ } }}
      />
      <Sheet open={picking} onClose={() => setPicking(false)} title="counter.whichPhone">
        <div className="flex flex-col gap-3">
          <SearchBox value={q} onChange={setQ} placeholder="stock.searchPlaceholder" scan />
          <List>
            {stock?.filter((d) => !lines.some((l) => l.device.id === d.id)).map((d) => <DeviceRow key={d.id} d={d} onClick={() => pickDevice(d)} />)}
          </List>
        </div>
      </Sheet>

      <Sheet open={holding} onClose={() => setHolding(false)} title="hold.title">
        <div className="flex flex-col gap-3">
          <BiLabel text="hold.explain" size="sm" tone="text-muted" />
          <BiInput label="hold.name" help={<Help term="sale.held" size="sm" />} value={holdName} onChange={(e) => setHoldName(e.target.value)} maxLength={80} />
          <ErrorText error={hold.error} />
          <BiButton text="hold.save" icon={<CirclePause size={20} />} full loading={hold.isPending} onClick={holdSale} />
        </div>
      </Sheet>

      <HeldSalesSheet<Cart> open={heldOpen} onClose={() => setHeldOpen(false)} onResume={resume} />

      <Sheet open={pickingItem} onClose={() => setPickingItem(false)} title="items.sellTitle">
        {pickingItem ? (
          <StockItemPicker
            mode="sell"
            onPick={async (it) => {
              await addItem(it)
              setPickingItem(false)
              setStep(1)
            }}
          />
        ) : null}
      </Sheet>

    </div>
  )
}

/** "n phones were sold meanwhile", already in the shown language */
function soldText(pick: (k: string) => string, n: number) {
  const t = pick('hold.sold').replace('{{n}}', String(n))
  return { en: t, ur: t, roman: t }
}

/** given now / promised for later, as the sales API takes them */
function accOut(acc: AccValue) {
  const rows = Object.entries(acc)
  return {
    accessories_given: rows.filter(([, v]) => v.state === 'now').map(([k]) => k),
    accessories_pending: rows.filter(([, v]) => v.state === 'later').map(([k, v]) => ({ kind: k, promised_at: v.date || null })),
  }
}
