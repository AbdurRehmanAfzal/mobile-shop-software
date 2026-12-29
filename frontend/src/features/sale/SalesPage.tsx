import WarrantyChip from '@/components/WarrantyChip'
import { PayParts } from '@/components/SplitPay'
import BillActions from '@/features/more/BillActions'
import DeleteBlockers from '@/components/DeleteBlockers'
import DeleteWarning from '@/components/DeleteWarning'
import DownloadButton from '@/components/DownloadButton'
import { FbrBillStatus } from '@/features/more/FbrCard'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import DocActions from '@/components/DocShare'
import DocLangPicker from '@/components/DocLangPicker'
import Help from '@/components/Help'
import { BtnText, Chip, Empty, ErrorText, fmtDate, KV, List, Loading, MoneyText, PageHeader, Row, Sheet } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { openPrintable } from '@/lib/files'
import { useDocMutation, useSale, useSales } from '@/lib/queries'
import type { Invoice, Party, PaymentDetail, ReturnDoc } from '@/lib/types'
import ListView, { amt, type Col } from '@/components/ListView'
import PartyPicker from '@/components/PartyPicker'
import WaShare from '@/components/WaShare'
import BillMoves from './BillMoves'

const TONE: Record<Invoice['status'], 'ok' | 'warn' | 'bad' | 'muted' | 'ink'> = { paid: 'ok', partially_paid: 'warn', open: 'bad', returned: 'muted', void: 'muted' }

export function SalesPage() {
  const nav = useNavigate()
  const { pick } = useLang()
  const [status, setStatus] = useState<'all' | 'open' | 'partially_paid' | 'paid'>('all')
  const { data, isLoading } = useSales({ status: status === 'all' ? undefined : status })
  const listRole = useAuth((s) => s.me?.user.role)
  const cols: Col<Invoice>[] = [
    { key: 'person', label: 'lv.c.customer', get: (i) => i.party_name ?? pick('sale.cashCustomer') },
    { key: 'no', label: 'lv.c.bill', get: (i) => i.no, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (i) => i.date, date: true },
    { key: 'what', label: 'lv.c.what', get: (i) => i.lines.map((l) => `${l.device_label ?? l.description ?? ''}${l.qty > 1 ? ` × ${l.qty}` : ''}`).join(', ') },
    { key: 'total', label: 'lv.c.total', get: (i) => amt(i.total), money: true },
    { key: 'paid', label: 'lv.c.paid', get: (i) => amt(i.paid), money: true },
    { key: 'left', label: 'lv.c.left', get: (i) => amt(i.balance_due), money: 'get' },
    { key: 'profit', label: 'lv.c.profit', get: (i) => (i.status === 'void' ? null : amt(i.profit)), money: 'signed', auto: true },
    { key: 'status', label: 'lv.c.status', get: (i) => pick(`sale.status.${i.status}`), cell: (i) => <Chip text={`sale.status.${i.status}`} tone={TONE[i.status]} /> },
    { key: 'imei', label: 'lv.c.imei', get: (i) => i.lines.map((l) => l.imei1).filter(Boolean).join(', '), ltr: true, off: true },
    { key: 'by', label: 'lv.c.by', get: (i) => i.created_by_name, off: true },
  ]
  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="more.sales"
        help={<Help term="sale.list" />}
        back={false}
        right={
          <div className="flex gap-2">
          <DownloadButton path="/api/v1/exports/sales" name="sales" />
          <button type="button" aria-label={pick('sale.title')} onClick={() => nav('/sale/new')} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1 bg-add-fill text-white">
            <Plus size={20} />
          <BtnText k={'sale.title'} /></button>
          </div>
        }
      />
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1"><BiSegmented value={status} onChange={setStatus} options={[{ value: 'all', text: 'common.all' }, { value: 'open', text: 'sale.status.open' }, { value: 'partially_paid', text: 'sale.status.partially_paid' }, { value: 'paid', text: 'sale.status.paid' }]} /></div>
        <Help term="sale.statusFilter" size="sm" />
      </div>
      {isLoading ? (
        <Loading />
      ) : !data?.length ? (
        <Empty text="common.nothingFound" />
      ) : (
        <ListView
          id="sales"
          rows={data}
          cols={cols}
          rowKey={(i) => i.id}
          dim={(i) => i.status === 'void'}
          onOpen={(i) => nav(`/sales/${i.id}`)}
          actions={(i) => (i.status !== 'void' ? <><WaShare kind="sale" id={i.id} look="row" /><BillActions kind="sale" id={i.id} no={i.no} canDelete={listRole === 'owner' || listRole === 'manager'} /></> : null)}
        >
        {(sorted) => (
        <List>
          {sorted.map((inv) => (
            <div key={inv.id} className="flex items-center">
            <div className="min-w-0 flex-1">
            <Row
              title={inv.party_name ?? pick('sale.cashCustomer')}
              sub={
                <span className="flex items-center gap-1.5">
                  <span dir="ltr">{inv.no}</span> · <span dir="ltr">{fmtDate(inv.date)}</span> <Chip text={`sale.status.${inv.status}`} tone={TONE[inv.status]} />
                </span>
              }
              right={
                <div className="flex flex-col items-end">
                  <MoneyText value={inv.total} tone="ink" />
                  {Number(inv.balance_due) > 0 ? <MoneyText value={inv.balance_due} size="sm" /> : null}
                </div>
              }
              onClick={() => nav(`/sales/${inv.id}`)}
            />
            </div>
            {/* owner 2026-11-15 (ADR-086): edit / delete a sale entered by mistake from its row */}
            {inv.status !== 'void' ? <BillActions kind="sale" id={inv.id} no={inv.no} canDelete={listRole === 'owner' || listRole === 'manager'} /> : null}
            </div>
          ))}
        </List>
        )}
        </ListView>
      )}
    </div>
  )
}

export function SaleDetailPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const { pick } = useLang()
  const role = useAuth((s) => s.me?.user.role)
  const { data: inv, isLoading } = useSale(id)
  const [returning, setReturning] = useState(false)
  // ADR-090: opened from a phone's page with ?delete=1, the delete sheet opens by itself
  const [voiding, setVoiding] = useState(() => new URLSearchParams(window.location.search).get('delete') === '1')
  const [reason, setReason] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [settlement, setSettlement] = useState<'refund' | 'credit' | 'income'>('refund')
  const ret = useDocMutation<Record<string, unknown>, ReturnDoc>('POST', () => '/api/v1/returns/sale')
  const voidM = useDocMutation<{ reason: string }, Invoice>('POST', () => `/api/v1/sales/${id}/void`)
  // owner 2026-11-12 (ADR-065): sold to "Walk-in" or the wrong person by mistake; ?change=1 opens it
  const [moving, setMoving] = useState(() => new URLSearchParams(window.location.search).get('change') === '1')
  const [to, setTo] = useState<Party | null>(null)
  const [why, setWhy] = useState('')
  const move = useDocMutation<{ party_id: string; reason: string }, Invoice>('POST', () => `/api/v1/sales/${id}/customer`)
  if (isLoading || !inv) return <Loading />
  const active = inv.status !== 'void' && inv.status !== 'returned'
  const canManage = role === 'owner' || role === 'manager'

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={{ en: inv.no, ur: inv.no }} help={<Help term="sale.detail" />} right={<Chip text={`sale.status.${inv.status}`} tone={TONE[inv.status]} />} />
      <FbrBillStatus invoiceId={inv.id} />
      <div className="card">
        <KV k="sale.steps.customer" help="sale.customer" v={inv.party_name ? <button type="button" className="text-emerald" onClick={() => nav(`/parties/${inv.party_id}`)}>{inv.party_name}</button> : pick('sale.cashCustomer')} />
        {canManage && inv.status !== 'void' ? <div className="mt-2 flex items-center gap-1"><div className="flex-1"><BiButton text={inv.party_id ? 'sale.fix.button' : 'sale.fix.buttonWalkIn'} size="md" variant={inv.party_id ? 'secondary' : 'primary'} full onClick={() => { setTo(null); setWhy(''); move.reset(); setMoving(true) }} data-testid="sale-customer-change" /></div><Help term="sale.fixCustomer" size="sm" /></div> : null}
        <KV k="common.date" help="common.date" v={<span dir="ltr">{fmtDate(inv.date)}</span>} />
        {inv.created_by_name ? <KV k="counter.soldBy" help="sale.soldBy" v={inv.created_by_name} /> : null}
        {inv.payment && !(inv.pay_parts && inv.pay_parts.length > 1) ? <KV k="counter.howPaid" help="common.method" v={<span dir="ltr">{paidBy(inv.payment, pick)}</span>} /> : null}
        {inv.pay_parts && inv.pay_parts.length > 1 ? <KV k="splitpay.paidAs" help="pay.split" v={<PayParts parts={inv.pay_parts} />} /> : null}
      </div>
      <List>
        {inv.lines.map((l) => (
          <Row
            key={l.id}
            title={<span className={l.returned_at ? 'line-through opacity-60' : ''}>{l.device_label ?? l.description}</span>}
            sub={
              <span className="flex flex-wrap items-center gap-1.5">
                {l.imei1 ? <span dir="ltr">{l.imei1}</span> : null}
                {l.qty > 1 ? <span dir="ltr">× {l.qty}</span> : null}
                {l.accessories_given.length ? <Chip text={{ en: l.accessories_given.join(', '), ur: l.accessories_given.map((g) => pick(`stock.acc.${g}`)).join('، ') }} tone="ok" /> : null}
                {l.accessories_pending.length ? <Chip text={{ en: `pending: ${l.accessories_pending.map((p) => p.kind).join(', ')}`, ur: `باقی: ${l.accessories_pending.map((p) => pick(`stock.acc.${p.kind}`)).join('، ')}` }} tone="warn" /> : null}
                {l.warranty_days && active && !l.returned_at ? <WarrantyChip from={inv.date} days={l.warranty_days} /> : null}
              </span>
            }
            right={
              <div className="flex flex-col items-end">
                <MoneyText value={l.line_total} tone="ink" />
                {l.profit != null ? <span className="text-[11px] font-bold text-in" dir="ltr">+{Number(l.profit).toLocaleString('en-US')}</span> : null}
              </div>
            }
            onClick={l.device_id ? () => nav(`/stock/${l.device_id}`) : undefined}
          />
        ))}
      </List>
      <div className="hero flex flex-col gap-1 p-4">
        <KV k="common.total" help="sale.subtotal" v={<MoneyText value={inv.subtotal} tone="ink" />} />
        {Number(inv.discount) > 0 ? <KV k="common.discount" help="common.discount" v={<MoneyText value={-Number(inv.discount)} tone="ink" />} /> : null}
        {Number(inv.tax_amount) > 0 ? <KV k="settings.tax" help="common.tax" v={<MoneyText value={inv.tax_amount} tone="ink" />} /> : null}
        <KV k="common.total" help="sale.total" v={<MoneyText value={inv.total} tone="ink" />} />
        <KV k="common.paid" help="sale.paidSoFar" v={<MoneyText value={inv.paid} tone="ink" />} />
        {Number(inv.returned_total) > 0 ? <KV k="sale.return" help="sale.returnedTotal" v={<MoneyText value={-Number(inv.returned_total)} tone="ink" />} /> : null}
        <div className="mt-1 flex items-center justify-between border-t border-white/15 pt-2">
          <span className="flex items-center gap-1"><BiLabel text="common.due" size="md" tone="text-current" bold /><span className="[&_button]:text-current"><Help term="common.remaining" size="sm" /></span></span>
          <MoneyText value={inv.balance_due} tone="ink" size="lg" />
        </div>
        {inv.profit != null ? <KV k="dashboard.profit" help="sale.billProfit" v={<MoneyText value={inv.profit} tone="ink" />} /> : null}
      </div>
      <BillMoves id={inv.id} moved_in={inv.moved_in} moved_out={inv.moved_out} />
      <DocLangPicker />
      <div className="grid grid-cols-2 gap-2">
        <BiButton text="sale.printThermal" act="paper" size="md" onClick={() => openPrintable(`/api/v1/sales/${inv.id}/receipt?format=thermal`)} />
        <BiButton text="sale.printA4" size="md" variant="secondary" onClick={() => openPrintable(`/api/v1/sales/${inv.id}/receipt?format=a4`)} />
        {active && inv.party_id ? <BiButton text="sale.return" size="md" variant="secondary" onClick={() => { setSelected(inv.lines.filter((l) => !l.returned_at).map((l) => l.id)); setReturning(true) }} /> : null}
        {/* ADR-090: edit the lines / prices / payment — the form opens filled; saving replaces this bill */}
        {active && canManage && !inv.exchange_id ? <span className="col-span-2 flex items-center gap-1"><span className="min-w-0 flex-1"><BiButton text="sedit.button" size="md" variant="secondary" full onClick={() => nav(`/sale/new?replace=${inv.id}`)} data-testid="sale-edit-bill" /></span><Help term="sedit.button" size="sm" /></span> : null}
        {/* ADR-090: an exchange's sale is deleted with its trade-in, as one */}
        {active && canManage ? (inv.exchange_id ? <span className="col-span-2 flex items-center gap-1"><BillActions kind="exchange" id={inv.exchange_id} no={inv.no} canDelete editTo={null} label="del.deleteExchange" /><Help term="void" /></span> : <span className="flex items-center gap-1"><BiButton text="common.void" size="md" variant="danger" onClick={() => setVoiding(true)} /><Help term="void" /></span>) : null}
      </div>
      <WaShare kind="sale" id={inv.id} />
      <DocActions path={`/api/v1/sales/${inv.id}/receipt?format=a4`} name={`invoice-${inv.no}`} title={inv.no} picker={false} />

      <Sheet open={moving} onClose={() => setMoving(false)} title="sale.fix.title">
        <div className="flex flex-col gap-3" data-testid="sale-customer-sheet">
          <BiLabel text={inv.party_id ? 'sale.fix.hint' : 'sale.fix.hintWalkIn'} size="sm" tone="text-muted" />
          <PartyPicker value={to} onChange={setTo} kind="customer" label="sale.fix.new" />
          <BiInput label="common.reason" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} help={<Help term="sale.fixReason" size="sm" />} />
          <ErrorText error={move.error} />
          <BiButton text="common.save" full loading={move.isPending} disabled={!to || to.id === inv.party_id || why.trim().length < 2} onClick={async () => { await move.mutateAsync({ party_id: to!.id, reason: why.trim() }); setMoving(false) }} data-testid="sale-customer-save" />
        </div>
      </Sheet>
      <Sheet open={returning} onClose={() => setReturning(false)} title="sale.return">
        <div className="flex flex-col gap-3">
          <BiLabel text="sale.selectLines" size="sm" tone="text-muted" />
          {inv.lines.filter((l) => !l.returned_at).map((l) => (
            <label key={l.id} className="card flex items-center gap-3">
              <input type="checkbox" checked={selected.includes(l.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, l.id] : selected.filter((x) => x !== l.id))} className="h-6 w-6 accent-[#136F56]" />
              <span className="flex-1 text-sm font-semibold">{l.device_label ?? l.description}</span>
              <MoneyText value={l.line_total} tone="ink" size="sm" />
            </label>
          ))}
          <span className="flex items-center gap-1"><BiLabel text="sale.settlement" size="md" tone="text-muted" /><Help term="sale.settlement" size="sm" /></span>
          <BiSegmented value={settlement} onChange={setSettlement} options={[{ value: 'refund', text: 'sale.refund' }, { value: 'credit', text: 'sale.credit' }, { value: 'income', text: 'sale.income' }]} />
          <BiInput label="common.reason" help={<Help term="sale.returnReason" size="sm" />} value={reason} onChange={(e) => setReason(e.target.value)} />
          <ErrorText error={ret.error} />
          <BiButton text="common.confirm" full loading={ret.isPending} disabled={!selected.length} onClick={async () => { await ret.mutateAsync({ invoice_id: inv.id, line_ids: selected, settlement, reason: reason || undefined }); setReturning(false) }} />
        </div>
      </Sheet>
      <Sheet open={voiding} onClose={() => setVoiding(false)} title="common.void">
        <div className="flex flex-col gap-3">
          <DeleteBlockers kind="sale" id={inv.id} open={voiding} onGo={() => setVoiding(false)} />
          <DeleteWarning kind="sale" />
          <BiInput label="common.reason" help={<Help term="void" size="sm" />} value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} autoFocus />
          <ErrorText error={voidM.error} />
          <BiButton text="common.confirm" variant="danger" full loading={voidM.isPending} disabled={reason.trim().length < 3} onClick={async () => { await voidM.mutateAsync({ reason }); setVoiding(false) }} />
        </div>
      </Sheet>
    </div>
  )
}

/** "Online · Meezan Bank · TID 123", "From abroad · 500 SAR × 74.20 · Ahmed Raza" */
function paidBy(p: PaymentDetail, pick: (k: string) => string): string {
  const bits: (string | null)[] =
    p.method === 'remittance'
      ? [pick('paym.remittance'), `${Number(p.foreign_amount).toLocaleString('en-US')} ${p.currency} × ${Number(p.rate)}`, p.service, p.sender_name]
      : [pick(`paym.${p.method}`), p.bank, p.cheque_date]
  if (p.reference) bits.push(p.reference)
  return bits.filter(Boolean).join(' · ')
}
