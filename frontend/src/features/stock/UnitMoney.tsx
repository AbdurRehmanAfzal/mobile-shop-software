/** One phone's money story (owner 2026-10-30): where it came from and what is still owed for it,
 *  who bought it and what is still to come in, every payment on it, the margin, and one timeline
 *  from the first day — with "pay / receive for this phone" that allocates to its bill. */

import { ArrowDown, ArrowUp, Printer, Receipt, RotateCcw, Tag, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { Chip, Loading, Section, Sheet, fmtDate } from '@/components/ui'
import PaymentForm, { type Allocation } from '@/features/payments/PaymentForm'
import { useAuth } from '@/lib/auth'
import { openPrintable } from '@/lib/files'
import DownloadButton from '@/components/DownloadButton'
import { useGet, useInvalidate } from '@/lib/queries'
import type { Party } from '@/lib/types'
import {withCur } from '@/lib/format'
import WaShare from '@/components/WaShare'

export interface PayRow { kind: 'payment_in' | 'payment_out'; at: string; date: string; payment_id: string; no: string; amount: string | null; payment_amount?: string; method: string; reference: string | null; notes: string | null; doc_no?: string; party_name?: string | null; party_id?: string | null; payable_after?: string; receivable_after?: string }
export interface Side { doc_type: 'purchase' | 'invoice'; doc_id: string; no: string; date: string; party_id: string | null; party_name: string | null; party_phone: string | null; line_total: string | null; doc_total: string | null; doc_paid: string | null; shared_bill: boolean; upfront: string | null; payments: PayRow[]; paid: string | null; remaining: string | null; returned_at: string | null; asking_at_sale?: string | null }
export interface UnitMoneyData {
  purchase: Side | null; sale: Side | null; purchases: Side[]; sales: Side[]
  returns: { kind: string; date: string; no: string; doc_no: string; amount: string; refund: string; kept: string; party_name: string | null; reason: string | null }[]
  summary: { status: string; source: 'purchase' | 'opening_stock' | 'branch' | null; cost: string | null; paid_out: string | null; payable: string | null; asking_price: string | null; original_asking: string | null; sold_for: string | null; received: string; receivable: string; margin: string | null; refunded: string }
  timeline: Record<string, unknown>[]
}
const n = (v: string | number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 }))

/** `historyOnly`: the page styles that already show the people and money beside the phone show
 *  only the timeline here (owner 2026-11-10) */
/** `noTiles`: the Details table already carries the money lines (ADR-114) */
export default function UnitMoney({ deviceId, historyOnly, noTiles }: { deviceId: string; historyOnly?: boolean; noTiles?: boolean }) {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const inv = useInvalidate()
  const canCost = useAuth((s) => s.me?.user.role === 'owner' || s.me?.user.role === 'manager')
  const { data } = useGet<UnitMoneyData>(['unit-money', deviceId], `/api/v1/devices/${deviceId}/money`)
  const [paying, setPaying] = useState<{ side: Side; direction: 'in' | 'out' } | null>(null)
  if (!data) return <Loading />
  const s = data.summary
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  const party = (side: Side): Party => ({ id: side.party_id!, name: side.party_name ?? '', phone: side.party_phone ?? '', balance: '0' } as unknown as Party)
  const alloc = (side: Side): Allocation => ({ document_type: side.doc_type, document_id: side.doc_id, document_no: side.no, remaining: Number(side.remaining ?? 0) })

  const SideCard = ({ side, role }: { side: Side; role: 'bought' | 'sold' }) => {
    const bought = role === 'bought'
    const hidden = bought && !canCost
    const rem = Number(side.remaining ?? 0)
    return (
      // shopkeepers 2026-11-20: a calm card — white, with a coloured edge that says bought or sold
      <div className={`flex flex-col gap-2 rounded-3xl border border-line bg-surface p-4 text-ink shadow-[0_8px_24px_-20px_rgba(27,31,36,.5)] ${bought ? 'border-s-4 border-s-payable' : 'border-s-4 border-s-emerald'}`} data-testid={bought ? 'unit-bought' : 'unit-sold'}>
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1"><BiLabel text={bought ? 'unit.boughtFrom' : 'unit.soldTo'} size="sm" tone="text-muted" />{bought ? <Help term="stock.unit.bought" size="sm" /> : <Help term="stock.unit.sold" size="sm" />}</span>
            <button type="button" onClick={() => side.party_id && nav(`/parties/${side.party_id}`)} className="truncate text-start text-lg font-extrabold underline-offset-2 hover:underline">{side.party_name ?? pick('sale.cashCustomer')}</button>
            <span className={`text-muted ${small}`} dir="ltr">{side.no} · {fmtDate(side.date)}{side.shared_bill ? ` · ${pick('unit.sharedBill').replace('{{t}}', n(side.doc_total))}` : ''}{!bought && side.asking_at_sale ? ` · ${pick('confirm.asking')} ${n(side.asking_at_sale)}` : ''}</span>
          </span>
          {side.returned_at ? <Chip text="unit.returned" tone="bad" /> : rem > 0 ? <Chip text={bought ? 'unit.weOwe' : 'unit.theyOwe'} tone="warn" /> : <Chip text="unit.settled" tone="ok" />}
        </div>
        {!hidden ? (
          <div className="grid grid-cols-3 gap-2">
            {([
              { k: 'unit.agreed', v: side.line_total, help: 'stock.unit.agreed' },
              bought ? { k: 'unit.paidOut', v: side.paid, help: 'stock.unit.paidOut' } : { k: 'unit.receivedIn', v: side.paid, help: 'stock.unit.receivedIn' },
              bought ? { k: 'unit.stillToPay', v: side.remaining, help: 'stock.unit.stillToPay' } : { k: 'unit.stillToGet', v: side.remaining, help: 'stock.unit.stillToGet' },
            ] as { k: string; v: string | null; help: string }[]).map(({ k, v, help }) => (
              <div key={k} className="flex flex-col rounded-2xl bg-ground px-3 py-2">
                <span className={`flex items-center gap-1 text-muted ${small}`}>{pick(k)}<Help term={help} size="sm" /></span>
                <span className="num text-lg" dir="ltr">{n(v)}</span>
              </div>
            ))}
          </div>
        ) : <BiLabel text="unit.costHidden" size="sm" tone="text-muted" />}
        {!hidden ? (
          <div className="flex flex-col gap-1 rounded-2xl bg-ground px-3 py-2">
            <div className="flex items-center justify-between"><span className={`flex items-center gap-1 ${small}`}><span>{pick(bought ? 'unit.upfrontPaid' : 'unit.upfrontReceived')} · <span dir="ltr">{fmtDate(side.date)}</span></span><Help term="stock.unit.upfront" size="sm" /></span><span className="num" dir="ltr">{n(side.upfront)}</span></div>
            {side.payments.map((p) => (
              <div key={p.payment_id} className="flex items-center justify-between gap-2">
                <span className={`flex min-w-0 items-center gap-1 ${small}`}><span dir="ltr">{p.no}</span> · <span dir="ltr">{fmtDate(p.date)}</span>{p.method !== 'cash' ? <span>· {pick(`pay.m.${p.method}`)}</span> : null}</span>
                <span className="flex shrink-0 items-center gap-2"><span className="num" dir="ltr">{n(p.amount)}</span><WaShare kind="payment" id={p.payment_id} look="row" /><button type="button" aria-label={pick('unit.printReceipt')} onClick={() => openPrintable(`/api/v1/payments/${p.payment_id}/receipt?format=thermal`)} className="tap rounded-full border border-line bg-surface p-1.5"><Printer size={14} /></button></span>
              </div>
            ))}
          </div>
        ) : null}
        {!side.returned_at && rem > 0 && side.party_id ? (
          <button type="button" onClick={() => setPaying({ side, direction: bought ? 'out' : 'in' })} className={`tap flex min-h-12 items-center justify-center gap-2 rounded-2xl font-extrabold shadow-cta active:translate-y-0.5 ${bought ? 'bg-ink text-ground' : 'bg-emerald text-white'} ${ur ? cls('md') : ''}`}>
            {bought ? <ArrowUp size={18} /> : <ArrowDown size={18} />}
            {pick(bought ? 'unit.payForThis' : 'unit.receiveForThis')}
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <>
      {historyOnly ? null : <Section title={noTiles ? 'unit.dealTitle' : 'unit.title'} help="stock.unit.title">
        {noTiles ? null : <div className="card grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="unit-tiles">
          {([
            canCost ? { k: 'unit.cost', v: s.cost, tone: 'text-ink', help: 'cost' } : null,
            canCost ? { k: 'unit.stillToPay', v: s.payable, tone: Number(s.payable) > 0 ? 'text-payable' : 'text-ink', help: 'stock.unit.stillToPay' } : null,
            { k: 'unit.askingNow', v: s.asking_price, tone: 'text-ink', help: 'stock.unit.askingNow' },
            s.original_asking != null && s.original_asking !== s.asking_price ? { k: 'unit.askingFirst', v: s.original_asking, tone: 'text-muted', help: 'stock.unit.askingFirst' } : null,
            { k: 'unit.soldFor', v: s.sold_for, tone: 'text-ink', help: 'stock.unit.soldFor' },
            { k: 'unit.stillToGet', v: s.sold_for != null ? s.receivable : null, tone: Number(s.receivable) > 0 ? 'text-receivable' : 'text-ink', help: 'stock.unit.stillToGet' },
            canCost && s.margin != null ? { k: 'unit.margin', v: s.margin, tone: Number(s.margin) >= 0 ? 'text-emerald-deep' : 'text-payable', help: 'stock.unit.margin' } : null,
          ].filter(Boolean) as { k: string; v: string | null; tone: string; help: string }[]).map(({ k, v, tone, help }) => (
            <div key={k} className="flex flex-col rounded-2xl bg-ground px-3 py-2">
              <span className={`flex items-center gap-1 text-muted ${small}`}>{pick(k)}<Help term={help} size="sm" /></span>
              <span className={`num text-xl ${tone}`} dir="ltr">{v == null ? '—' : n(v)}</span>
            </div>
          ))}
        </div>}
        {data.purchase ? <SideCard side={data.purchase} role="bought" /> : s.source === 'opening_stock' ? <span className="flex items-center gap-1"><BiLabel text="unit.openingStock" size="sm" tone="text-muted" /><Help term="opening" size="sm" /></span> : s.source === 'branch' ? <span className="flex items-center gap-1"><BiLabel text="unit.fromBranch" size="sm" tone="text-muted" /><Help term="transfer.page" size="sm" /></span> : null}
        {data.sale ? <SideCard side={data.sale} role="sold" /> : null}
      </Section>}

      <Section title="stock.history" help="stock.history" right={<DownloadButton path={`/api/v1/exports/devices/${deviceId}/history`} name={`history-${deviceId.slice(0, 8)}`} />}>
        <div className="card p-0">
          {[...data.timeline].reverse().map((t, i) => <TimelineRow key={i} t={t} first={i === 0} canCost={canCost} />)}
        </div>
      </Section>

      <Sheet open={paying !== null} onClose={() => setPaying(null)} title={paying?.direction === 'out' ? 'unit.payForThis' : 'unit.receiveForThis'}>
        {paying ? <PaymentForm party={party(paying.side)} direction={paying.direction} allocation={alloc(paying.side)} onDone={() => { setPaying(null); inv('unit-money', 'parties', 'party-units', 'statement', 'dashboard') }} /> : null}
      </Sheet>
    </>
  )
}

function TimelineRow({ t, first, canCost }: { t: Record<string, unknown>; first: boolean; canCost: boolean }) {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const kind = t.kind as string
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  const icon = kind === 'purchase' ? <Tag size={16} /> : kind === 'sale' ? <Receipt size={16} /> : kind === 'payment_out' ? <ArrowUp size={16} /> : kind === 'payment_in' ? <ArrowDown size={16} /> : kind.startsWith('return') ? <RotateCcw size={16} /> : <Wallet size={16} />
  const tone = kind === 'purchase' ? 'bg-buy text-buy-fg' : kind === 'sale' ? 'bg-sell text-sell-fg' : kind === 'payment_out' ? 'bg-payable-tint text-payable' : kind === 'payment_in' ? 'bg-emerald-tint text-emerald-deep' : kind.startsWith('return') ? 'bg-receivable-tint text-receivable' : 'bg-ground text-muted'
  const title = kind === 'event' ? pick(`stock.events.${t.event as string}`) : pick(`unit.k.${kind}`)
  const amount = t.amount as string | null | undefined
  const after = kind === 'payment_out' || kind === 'purchase' ? (t.payable_after as string | undefined) : kind === 'payment_in' || kind === 'sale' ? (t.receivable_after as string | undefined) : undefined
  // owner 2026-10-31: every row opens the record behind it
  const docType = (t.doc_type ?? t.document_type) as string | null | undefined
  const docId = (t.doc_id ?? t.document_id) as string | null | undefined
  const to = kind === 'payment_in' || kind === 'payment_out'
    ? (t.party_id ? `/parties/${String(t.party_id)}` : '/payments')
    : docType === 'invoice' && docId ? `/sales/${docId}`
    : docType === 'purchase' && docId ? `/purchases/${docId}`
    : docType === 'loan' && docId ? '/loans'
    : docType === 'repair' && docId ? `/repairs/${docId}`
    : docType === 'branch_transfer' && docId ? `/transfers/${docId}`
    : kind === 'event' && t.event === 'verified' ? `/stock/${String(t.device_id ?? '')}/verify`.replace('//verify', '/verify')
    : null
  const open = () => { if (to) nav(to) }
  return (
    <div role={to ? 'link' : undefined} tabIndex={to ? 0 : undefined} onClick={open} onKeyDown={(e) => { if (to && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open() } }} data-testid={to ? 'timeline-link' : undefined} className={`flex gap-3 px-4 py-3 ${first ? '' : 'border-t border-line'} ${to ? 'tap cursor-pointer' : ''}`}>
      <span className={`well mt-0.5 h-9 w-9 shrink-0 rounded-xl ${tone}`}>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[15px] font-bold text-ink">{title}{t.no ? <span className="font-medium text-muted" dir="ltr"> · {String(t.no)}</span> : null}</span>
          <span className="shrink-0 text-xs text-muted" dir="ltr">{fmtDate(String(t.date ?? t.at))}</span>
        </div>
        {t.party_name ? <button type="button" onClick={(e) => { e.stopPropagation(); if (t.party_id) nav(`/parties/${String(t.party_id)}`) }} className={`text-start text-muted ${small}`}>{String(t.party_name)}</button> : null}
        {amount != null && (kind !== 'event' || t.event !== 'purchased' || canCost) ? (
          <div className={`flex flex-wrap items-center gap-x-3 ${small}`} dir="auto">
            <span className="num text-ink" dir="ltr">{withCur(Number(amount).toLocaleString('en-US'))}</span>
            {kind === 'purchase' || kind === 'sale' ? <span className="text-muted">{pick(kind === 'purchase' ? 'unit.upfrontPaid' : 'unit.upfrontReceived')} <span className="num" dir="ltr">{Number(t.upfront ?? 0).toLocaleString('en-US')}</span></span> : null}
            {after != null ? <span className="text-muted">{pick(kind === 'payment_out' || kind === 'purchase' ? 'unit.leftToPay' : 'unit.leftToGet')} <span className="num" dir="ltr">{Number(after).toLocaleString('en-US')}</span></span> : null}
            {kind === 'payment_in' || kind === 'payment_out' ? <button type="button" onClick={(e) => { e.stopPropagation(); void openPrintable(`/api/v1/payments/${String(t.payment_id)}/receipt?format=thermal`) }} className="tap inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-ink"><Printer size={12} />{pick('unit.printReceipt')}</button> : null}
          </div>
        ) : null}
        {kind === 'event' && t.event === 'price_changed' && t.data ? <div className={`${small}`} dir="auto"><span className="num" dir="ltr">{Number((t.data as Record<string, unknown>).from ?? 0).toLocaleString('en-US')} → {Number((t.data as Record<string, unknown>).to ?? 0).toLocaleString('en-US')}</span>{(t.data as Record<string, unknown>).source === 'checkout' ? ` · ${pick('unit.atCheckout')}` : ''}{(t.data as Record<string, unknown>).reason ? ` · ${String((t.data as Record<string, unknown>).reason)}` : ''}{(t.data as Record<string, unknown>).approved_by ? ` · ${pick('unit.approved')}` : ''}</div> : null}
        {kind === 'event' && t.event === 'corrected' && t.data ? <div className={`${small}`} data-testid="timeline-corrected">{pick(`stock.fixImei.field.${String((t.data as Record<string, unknown>).field)}`)}: <span className="num" dir="ltr">{String((t.data as Record<string, unknown>).from ?? '—')} → {String((t.data as Record<string, unknown>).to ?? '—')}</span></div> : null}
        {kind.startsWith('return') ? <div className={`text-muted ${small}`}>{pick('unit.refund')} <span className="num" dir="ltr">{Number(t.refund ?? 0).toLocaleString('en-US')}</span>{t.reason ? ` · ${String(t.reason)}` : ''}</div> : null}
        {kind === 'event' && (t.event === 'transferred_out' || t.event === 'transferred_in') && t.data ? <div className={`text-muted ${small}`}>{pick(t.event === 'transferred_out' ? 'transfer.sentTo' : 'transfer.cameFrom').replace('{{shop}}', String((t.data as Record<string, unknown>).to_shop ?? (t.data as Record<string, unknown>).from_shop ?? '—'))}</div> : null}
        {t.data && typeof (t.data as Record<string, unknown>).note === 'string' ? <div className="text-sm text-muted">{String((t.data as Record<string, unknown>).note)}</div> : null}
        {t.data && typeof (t.data as Record<string, unknown>).reason === 'string' ? <div className="text-sm text-muted">{String((t.data as Record<string, unknown>).reason)}</div> : null}
        {t.user_name ? <div className={`text-muted ${small}`}>{String(t.user_name)}</div> : null}
      </div>
    </div>
  )
}
