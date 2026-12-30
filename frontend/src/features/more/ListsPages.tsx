import BillActions from './BillActions'
import { PayParts } from '@/components/SplitPay'
import PaymentEditSheet, { type EditablePayment } from './PaymentEditSheet'
import DeleteBlockers from '@/components/DeleteBlockers'
import DeleteWarning from '@/components/DeleteWarning'
import PurchaseReturnSheet from './PurchaseReturnSheet'
import DownloadButton from '@/components/DownloadButton'
import Help from '@/components/Help'
import { useState } from 'react'
import { ClipboardList, Undo2 } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import PeriodPicker, { periodOf, periodQuery, type Period } from '@/features/counter/PeriodPicker'
import ReturnsReport from './ReturnsReport'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import { Chip, Empty, ErrorText, KV, List, Loading, MoneyText, PageHeader, Row, Sheet, fmtDate, fmtDateTime } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useDocMutation, usePayments, usePurchase, usePurchases } from '@/lib/queries'
import type { Party, Payment, Purchase } from '@/lib/types'
import ListView, { amt, type Col } from '@/components/ListView'
import PartyPicker from '@/components/PartyPicker'
import PaidFixSheet from '@/features/purchase/PaidFix'
import WaShare from '@/components/WaShare'

export function PurchasesPage() {
  const nav = useNavigate()
  const { data, isLoading } = usePurchases()
  const listRole = useAuth((s) => s.me?.user.role)
  const { pick } = useLang()
  const cols: Col<Purchase>[] = [
    { key: 'person', label: 'lv.c.boughtFrom', get: (p) => p.party_name },
    { key: 'no', label: 'lv.c.bill', get: (p) => p.no, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (p) => p.date, date: true },
    { key: 'kind', label: 'lv.c.kind', get: (p) => pick(`purchase.${p.kind === 'walk_in' ? 'walkIn' : p.kind === 'trade_in' ? 'tradeIn' : p.kind}`) },
    { key: 'what', label: 'lv.c.what', get: (p) => p.lines.map((l) => `${l.device_label ?? l.description ?? ''}${l.qty > 1 ? ` × ${l.qty}` : ''}`).join(', ') },
    { key: 'total', label: 'lv.c.total', get: (p) => amt(p.total), money: true },
    { key: 'paid', label: 'lv.c.paid', get: (p) => amt(p.paid), money: true },
    { key: 'left', label: 'lv.c.left', get: (p) => amt(p.balance_due), money: 'give' },
    { key: 'imei', label: 'lv.c.imei', get: (p) => p.lines.map((l) => l.imei1).filter(Boolean).join(', '), ltr: true, off: true },
    { key: 'by', label: 'lv.c.by', get: (p) => p.created_by_name, off: true },
  ]
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="more.purchases" help={<Help term="more.tile.purchases" />} right={<DownloadButton path="/api/v1/exports/purchases" name="purchases" />} />
      {/* ADR-192: what was asked of a supplier and has not come yet */}
      {listRole === 'owner' || listRole === 'manager' ? (
        <button type="button" onClick={() => nav('/purchases/orders')} className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-sm font-bold" data-testid="open-orders">
          <ClipboardList size={18} />{pick('po.open')}
        </button>
      ) : null}
      {isLoading ? <Loading /> : !data?.length ? <Empty text="common.nothingFound" /> : (
        <ListView
          id="purchases"
          rows={data}
          cols={cols}
          rowKey={(p) => p.id}
          dim={(p) => p.status === 'voided'}
          onOpen={(p) => nav(`/purchases/${p.id}`)}
          actions={(p) => (p.status !== 'voided' ? <><WaShare kind="purchase" id={p.id} look="row" /><BillActions kind="purchase" id={p.id} no={p.no} canDelete={listRole === 'owner' || listRole === 'manager'} /></> : null)}
        >
        {(sorted) => (
        <List>
          {sorted.map((p) => (
            <div key={p.id} className="flex items-center">
            <div className="min-w-0 flex-1">
            <Row title={p.party_name} sub={<span className="flex items-center gap-1.5"><span dir="ltr">{p.no}</span> · <span dir="ltr">{fmtDate(p.date)}</span> <Chip text={`purchase.${p.kind === 'walk_in' ? 'walkIn' : p.kind === 'trade_in' ? 'tradeIn' : p.kind}`} />{p.status === 'voided' ? <Chip text="sale.status.void" tone="muted" /> : null}</span>} right={<div className="flex flex-col items-end"><MoneyText value={p.total} tone="ink" />{Number(p.balance_due) > 0 ? <MoneyText value={-Number(p.balance_due)} size="sm" /> : null}</div>} onClick={() => nav(`/purchases/${p.id}`)} />
            </div>
            {/* owner 2026-11-15 (ADR-086): edit / delete a purchase entered by mistake from its row */}
            {p.status !== 'voided' ? <BillActions kind="purchase" id={p.id} no={p.no} canDelete={listRole === 'owner' || listRole === 'manager'} /> : null}
            </div>
          ))}
        </List>
        )}
        </ListView>
      )}
    </div>
  )
}

export function PurchaseDetailPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const { pick } = useLang()
  const role = useAuth((s) => s.me?.user.role)
  const { data: p, isLoading } = usePurchase(id)
  // owner 2026-11-15 (ADR-081): opened from a phone's page with ?return=<device id>
  const returnFor = new URLSearchParams(window.location.search).get('return')
  // ADR-158: the Return screen names the line that goes back (`?return=1&line=`)
  const returnLine = new URLSearchParams(window.location.search).get('line')
  const [returning, setReturning] = useState(() => !!returnFor)
  const [lineBack, setLineBack] = useState<string | null>(null)
  // ADR-090: opened from a phone's page with ?delete=1, the delete sheet opens by itself
  const [voiding, setVoiding] = useState(() => new URLSearchParams(window.location.search).get('delete') === '1')
  const [reason, setReason] = useState('')
  const voidM = useDocMutation<{ reason: string }, Purchase>('POST', () => `/api/v1/purchases/${id}/void`)
  // owner 2026-11-09 (ADR-056): the wrong dealer / customer was picked
  // opened from a phone's page with ?change=1: the change sheet opens by itself
  const [moving, setMoving] = useState(() => new URLSearchParams(window.location.search).get('change') === '1')
  const [to, setTo] = useState<Party | null>(null)
  const move = useDocMutation<{ party_id: string; reason: string }, Purchase>('POST', () => `/api/v1/purchases/${id}/party`)
  // owner 2026-11-13 (ADR-067): what was paid at the purchase was entered wrong; ?paid=1 opens it
  const [paidFix, setPaidFix] = useState(() => new URLSearchParams(window.location.search).get('paid') === '1')
  if (isLoading || !p) return <Loading />
  const canManage = role === 'owner' || role === 'manager'
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={{ en: p.no, ur: p.no }} help={<Help term="more.purchaseDoc" />} right={p.status === 'voided' ? <Chip text="sale.status.void" tone="muted" /> : null} />
      <div className="card">
        <KV k="purchase.steps.from" v={<button type="button" className="text-emerald" onClick={() => nav(`/parties/${p.party_id}`)}>{p.party_name}</button>} help="more.purchaseFrom" />
        <KV k="common.date" v={<span dir="ltr">{p.purchased_at ? fmtDateTime(p.purchased_at) : fmtDate(p.date)}</span>} help="common.date" />
        {p.created_by_name ? <KV k="counter.addedBy" v={p.created_by_name} help="more.addedBy" /> : null}
      </div>
      <List>
        {p.lines.map((l) => (
          <Row key={l.id} title={<span className={l.returned_at ? 'line-through opacity-60' : ''}>{l.device_label ?? l.description}</span>} sub={
            <span className="flex flex-wrap items-center gap-1.5">
              {l.imei1 ? <span dir="ltr">{l.imei1}</span> : <span dir="ltr">× {l.qty}</span>}
              {/* ADR-213: this line goes back to the seller — the live return sheet, on this line */}
              {p.status === 'posted' && !l.returned_at ? (
                <button type="button" onClick={(e) => { e.stopPropagation(); setLineBack(l.id); setReturning(true) }} className="tap inline-flex min-h-[32px] items-center gap-1 rounded-full border border-line bg-surface px-2.5 text-xs font-bold text-ink" data-testid="line-give-back">
                  <Undo2 size={14} />{pick('unit.giveBackThis')}
                </button>
              ) : null}
            </span>
          } right={<MoneyText value={l.net_cost} tone="ink" />} onClick={l.device_id ? () => nav(`/stock/${l.device_id}`) : undefined} />
        ))}
      </List>
      <div className="hero flex flex-col gap-1 p-4">
        <KV k="common.total" v={<MoneyText value={p.total} tone="ink" />} help="more.purchaseTotal" />
        <KV k="common.paid" v={<MoneyText value={p.paid} tone="ink" />} help="more.purchasePaid" />
        {p.pay_parts && p.pay_parts.length > 1 ? <KV k="splitpay.paidAs" help="pay.split" v={<PayParts parts={p.pay_parts} />} /> : null}
        {Number(p.returned_total) > 0 ? <KV k="sale.return" v={<MoneyText value={-Number(p.returned_total)} tone="ink" />} help="more.purchaseReturned" /> : null}
        <div className="mt-1 flex items-center justify-between border-t border-white/15 pt-2">
          <span className="flex items-center gap-1 [&_button]:text-gold-text"><BiLabel text="common.due" size="md" tone="text-gold-text" bold /><Help term="more.purchaseDue" size="sm" /></span>
          <MoneyText value={p.balance_due} tone="ink" size="lg" />
        </div>
      </div>
      <WaShare kind="purchase" id={p.id} />
      {p.status === 'posted' ? (
        <div className="grid grid-cols-2 gap-2">
          <BiButton text="pret.button" size="md" variant="secondary" onClick={() => { setLineBack(null); setReturning(true) }} data-testid="purchase-return" />
          {/* ADR-090: edit the lines / costs / payment — the form opens filled; saving replaces this bill */}
          {canManage && !p.exchange_id ? <div className="col-span-2 flex items-center gap-1"><div className="min-w-0 flex-1"><BiButton text="sedit.purchaseButton" size="md" variant="secondary" full onClick={() => nav(`/purchase/new?replace=${p.id}`)} data-testid="purchase-edit-bill" /></div><Help term="sedit.button" size="sm" /></div> : null}
          {/* ADR-090: an exchange's trade-in is deleted with its sale, as one */}
          {canManage ? (p.exchange_id ? <BillActions kind="exchange" id={p.exchange_id} no={p.no} canDelete editTo={null} label="del.deleteExchange" /> : <BiButton text="common.void" size="md" variant="danger" onClick={() => setVoiding(true)} />) : null}
          {canManage ? <div className="col-span-2 flex items-center gap-1"><div className="flex-1"><BiButton text="purchase.paidFix.button" size="md" variant="secondary" full onClick={() => setPaidFix(true)} data-testid="purchase-paid-change" /></div><Help term="purchase.paidFix" size="sm" /></div> : null}
          {canManage ? <div className="col-span-2 flex items-center gap-1"><div className="flex-1"><BiButton text="purchase.fix.partyButton" size="md" variant="secondary" full onClick={() => { setTo(null); setReason(''); move.reset(); setMoving(true) }} data-testid="purchase-party-change" /></div><Help term="purchase.fixParty" size="sm" /></div> : null}
        </div>
      ) : null}
      {canManage && p.status === 'posted' ? <PaidFixSheet p={p} open={paidFix} onClose={() => setPaidFix(false)} /> : null}
      <Sheet open={moving} onClose={() => setMoving(false)} title="purchase.fix.partyTitle">
        <div className="flex flex-col gap-3">
          <BiLabel text="purchase.fix.partyHint" size="sm" tone="text-muted" />
          {/* owner 2026-11-13: anyone — a dealer bill may really be a customer's, and the other way */}
          <PartyPicker value={to} onChange={setTo} label="purchase.fix.partyNew" />
          <BiInput label="common.reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} help={<Help term="purchase.fixReason" size="sm" />} />
          <ErrorText error={move.error} />
          <BiButton text="common.save" full loading={move.isPending} disabled={!to || to.id === p.party_id || reason.trim().length < 2} onClick={async () => { await move.mutateAsync({ party_id: to!.id, reason: reason.trim() }); setMoving(false) }} data-testid="purchase-party-save" />
        </div>
      </Sheet>
      {p.status === 'posted' ? <PurchaseReturnSheet p={p} open={returning} onClose={() => setReturning(false)} preselect={lineBack ? [lineBack] : returnFor ? p.lines.filter((l) => (returnLine ? l.id === returnLine : l.device_id === returnFor) && !l.returned_at).map((l) => l.id) : undefined} /> : null}
      <Sheet open={voiding} onClose={() => setVoiding(false)} title="common.void">
        <div className="flex flex-col gap-3">
          <DeleteBlockers kind="purchase" id={p.id} open={voiding} onGo={() => setVoiding(false)} />
          <DeleteWarning kind="purchase" />
          <BiInput label="common.reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} autoFocus help={<Help term="void" size="sm" />} />
          <ErrorText error={voidM.error} />
          <BiButton text="common.confirm" variant="danger" full loading={voidM.isPending} disabled={reason.trim().length < 3} onClick={async () => { await voidM.mutateAsync({ reason }); setVoiding(false) }} />
        </div>
      </Sheet>
    </div>
  )
}

export function PaymentsPage() {
  const nav = useNavigate()
  const { pick } = useLang()
  const { data, isLoading } = usePayments()
  const payRole = useAuth((s) => s.me?.user.role)
  const payManage = payRole === 'owner' || payRole === 'manager'
  const [editing, setEditing] = useState<EditablePayment | null>(null)
  const cols: Col<Payment>[] = [
    { key: 'person', label: 'lv.c.name', get: (p) => p.party_name },
    { key: 'no', label: 'lv.c.number', get: (p) => p.no, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (p) => p.date, date: true },
    { key: 'in', label: 'lv.c.received', get: (p) => (p.direction === 'in' ? amt(p.amount) : null), money: 'get' },
    { key: 'out', label: 'lv.c.gave', get: (p) => (p.direction === 'out' ? amt(p.amount) : null), money: 'give' },
    { key: 'method', label: 'lv.c.method', get: (p) => pick(`pay.${p.method}`) },
    { key: 'bills', label: 'lv.c.forBills', get: (p) => p.allocations.map((a) => a.document_no).filter(Boolean).join(', '), ltr: true },
    { key: 'ref', label: 'lv.c.reference', get: (p) => p.reference, ltr: true },
  ]
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="more.payments" help={<Help term="more.tile.payments" />} />
      {isLoading ? <Loading /> : !data?.length ? <Empty text="common.nothingFound" /> : (
        <ListView
          id="payments"
          rows={data}
          cols={cols}
          rowKey={(p) => p.id}
          dim={(p) => p.status === 'voided'}
          onOpen={(p) => nav(`/parties/${p.party_id}`)}
          actions={(p) => (p.status !== 'voided' ? <><WaShare kind="payment" id={p.id} look="row" /><BillActions kind={p.purpose === 'lending' ? 'lending' : 'payment'} id={p.id} no={p.no} canDelete={payManage} editTo={`/parties/${p.party_id}`} onEdit={payManage ? () => setEditing(p) : undefined} /></> : null)}
        >
        {(sorted) => (
        <List>
          {sorted.map((p) => (
            <div key={p.id} className="flex items-center">
            <div className="min-w-0 flex-1">
            <Row title={p.party_name} sub={<span className="flex items-center gap-1.5"><span dir="ltr">{p.no}</span> · <span dir="ltr">{fmtDate(p.date)}</span> · {pick(`pay.${p.method}`)}{p.status === 'voided' ? <Chip text="sale.status.void" tone="muted" /> : null}</span>} right={<MoneyText value={p.direction === 'in' ? p.amount : -Number(p.amount)} />} onClick={() => nav(`/parties/${p.party_id}`)} />
            </div>
            {/* ADR-087 / ADR-090: the owner / manager edit (amount, date, note) or delete it from the row */}
            {p.status !== 'voided' ? <WaShare kind="payment" id={p.id} look="row" className="me-1.5" /> : null}
            {p.status !== 'voided' ? <BillActions kind={p.purpose === 'lending' ? 'lending' : 'payment'} id={p.id} no={p.no} canDelete={payManage} editTo={`/parties/${p.party_id}`} onEdit={payManage ? () => setEditing(p) : undefined} /> : null}
            </div>
          ))}
        </List>
        )}
        </ListView>
      )}
      <PaymentEditSheet p={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

export function ReturnsPage() {
  // owner 2026-11-17 (ADR-097): the list is now the returns report — totals, why, who, and every
  // return with all its details; `?from=&to=` opens it on those days (the overview's card)
  const [sp] = useSearchParams()
  const [period, setPeriod] = useState<Period>(() => (sp.get('from') && sp.get('to') ? { from: sp.get('from')!, to: sp.get('to')! } : periodOf('month')))
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="more.returns" help={<Help term="ret.page" />} />
      <PeriodPicker value={period} onChange={setPeriod} size="sm" />
      <ReturnsReport url={`/api/v1/returns/report?${periodQuery(period)}`} qk={['returns-report', period.from, period.to]} />
    </div>
  )
}
