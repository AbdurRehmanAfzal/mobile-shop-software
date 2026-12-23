/** Orders to suppliers (shopkeepers 2026-12-19, ADR-192): what the shop asked a supplier to send,
 *  before any bill exists — the list, the agreed rates and the day it is needed. An order is only a
 *  note: it moves no stock and no money. When the goods come, the purchase bill is written on the
 *  live purchase form and the order is marked received (with that bill, if it is picked). Every
 *  figure is the server's (`/purchase-orders`); the form's running total is only an entry aid. */

import { Ban, PackageCheck, Pencil, Plus, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import ListView, { RowBtn, amt, type Col } from '@/components/ListView'
import PartyPicker from '@/components/PartyPicker'
import WaShare from '@/components/WaShare'
import { BtnText, Chip, Empty, ErrorText, List, Loading, MoneyText, PageHeader, Row, SearchBox, Sheet, fmtDate } from '@/components/ui'
import { api } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { useGet, useInvalidate } from '@/lib/queries'
import type { Party } from '@/lib/types'

type M = string
type Status = 'open' | 'received' | 'cancelled'
interface Line { name: string; qty: number; rate: M }
interface Order {
  id: string; no: string; party_id: string; party: string; party_phone: string | null; date: string; expected_date: string | null
  lines: Line[]; pieces: number; total: M; notes: string | null; status: Status; late: boolean
  purchase_id: string | null; purchase_no: string | null; closed_by: string | null; close_reason: string | null; created_by: string | null
}
interface Orders { rows: Order[]; open: number; received: number; cancelled: number; open_total: M }
interface Bill { id: string; no: string; date: string; total: M }
interface Draft { id?: string; party: Party | null; expected: string; notes: string; lines: { name: string; qty: string; rate: string }[] }

const STATUSES: Status[] = ['open', 'received', 'cancelled']
const blank = () => ({ name: '', qty: '', rate: '' })
const what = (o: Order) => o.lines.map((l) => `${l.name} × ${l.qty}`).join(', ')

export default function OrdersPage() {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const inv = useInvalidate()
  const [status, setStatus] = useState<Status>('open')
  const [q, setQ] = useState('')
  const qs = new URLSearchParams({ status })
  if (q.trim()) qs.set('q', q.trim())
  const { data, isLoading } = useGet<Orders>(['purchase-orders', qs.toString()], `/api/v1/purchase-orders?${qs}`)
  const [form, setForm] = useState<Draft | null>(null)
  const [receiving, setReceiving] = useState<Order | null>(null)
  const [cancelling, setCancelling] = useState<Order | null>(null)
  const [why, setWhy] = useState('')
  const [billId, setBillId] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const { data: bills } = useGet<Bill[]>(['purchase-orders', 'bills', receiving?.id], receiving ? `/api/v1/purchase-orders/${receiving.id}/bills` : null)

  async function run(work: () => Promise<unknown>, done: () => void) {
    setBusy(true)
    setError(null)
    try { await work(); await inv('purchase-orders'); await inv('overview'); done() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const start = (d: Draft) => { setError(null); setForm(d) }
  const edit = (o: Order) => start({
    id: o.id, expected: o.expected_date ?? '', notes: o.notes ?? '',
    party: { id: o.party_id, name: o.party, phone: o.party_phone, balance: null } as Party,
    lines: o.lines.map((l) => ({ name: l.name, qty: String(l.qty), rate: Number(l.rate) ? String(Number(l.rate)) : '' })),
  })
  const filled = (form?.lines ?? []).filter((l) => l.name.trim())
  const ready = !!form?.party && filled.length > 0 && filled.every((l) => Number(l.qty) >= 1 && Number(l.rate || 0) >= 0)
  const running = filled.reduce((s, l) => s + Number(l.qty || 0) * Number(l.rate || 0), 0)
  const save = () => run(async () => {
    const body = { party_id: form!.party!.id, expected_date: form!.expected || null, notes: form!.notes.trim() || null, lines: filled.map((l) => ({ name: l.name.trim(), qty: Number(l.qty), rate: Number(l.rate || 0) })) }
    if (form!.id) await api('PUT', `/api/v1/purchase-orders/${form!.id}`, body)
    else await api('POST', '/api/v1/purchase-orders', body)
  }, () => setForm(null))
  const setLine = (i: number, k: 'name' | 'qty' | 'rate', v: string) => setForm((f) => (f ? { ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) } : f))

  const cols: Col<Order>[] = [
    { key: 'person', label: 'lv.c.supplier', get: (o) => o.party },
    { key: 'no', label: 'lv.c.orderNo', get: (o) => o.no, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (o) => o.date, date: true },
    { key: 'expected', label: 'lv.c.neededBy', get: (o) => o.expected_date, date: true },
    { key: 'what', label: 'lv.c.what', get: what },
    { key: 'pieces', label: 'lv.c.pieces', get: (o) => o.pieces, num: true },
    { key: 'total', label: 'lv.c.total', get: (o) => amt(o.total), money: true, main: 0 },
    { key: 'bill', label: 'lv.c.bill', get: (o) => o.purchase_no, ltr: true, auto: true },
    { key: 'why', label: 'lv.c.reason', get: (o) => o.close_reason, auto: true },
    { key: 'by', label: 'lv.c.by', get: (o) => o.created_by, off: true },
  ]
  const actions = (o: Order) => (
    <>
      <WaShare kind="order" id={o.id} look="row" />
      {o.status === 'open' ? (
        <>
          <RowBtn Icon={PackageCheck} label="po.receive" onClick={() => { setError(null); setBillId(null); setReceiving(o) }} solid testid="po-receive" />
          <RowBtn Icon={Pencil} label="common.edit" onClick={() => edit(o)} testid="po-edit" />
          <RowBtn Icon={Ban} label="po.cancel" onClick={() => { setError(null); setWhy(''); setCancelling(o) }} tone="text-del" testid="po-cancel" />
        </>
      ) : (
        <RowBtn Icon={Undo2} label="po.reopen" onClick={() => run(() => api('POST', `/api/v1/purchase-orders/${o.id}/reopen`), () => setStatus('open'))} testid="po-reopen" />
      )}
    </>
  )

  return (
    <div className="flex flex-col gap-3" data-testid="orders">
      <PageHeader
        title="po.title"
        help={<Help term="po.page" />}
        right={(
          <button type="button" onClick={() => start({ party: null, expected: '', notes: '', lines: [blank(), blank(), blank()] })} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-add-fill px-2 py-1 text-white" data-testid="po-add">
            <Plus size={18} />
            <BtnText k="po.add" />
          </button>
        )}
      />
      <BiLabel text="po.hint" size="sm" tone="text-muted" />
      <div className="pills flex flex-wrap gap-1.5" role="group" data-testid="po-status">
        {STATUSES.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={`tap inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 font-bold ${status === s ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`} data-testid={`po-status-${s}`}>
            {pick(`po.s.${s}`)}{data ? <span className="num text-xs opacity-70" dir="ltr">{data[s]}</span> : null}
          </button>
        ))}
      </div>
      <SearchBox value={q} onChange={setQ} placeholder="po.search" />
      {status === 'open' && data && data.open > 0 ? (
        <div className="flex items-center justify-between rounded-2xl bg-ground px-3 py-2" data-testid="po-open-total">
          <BiLabel text="po.openTotal" size="sm" tone="text-muted" />
          <MoneyText value={data.open_total} tone="ink" />
        </div>
      ) : null}
      {isLoading || !data ? <Loading /> : !data.rows.length ? <Empty text={status === 'open' ? 'po.none' : 'common.nothingFound'} /> : (
        <ListView id="purchase-orders" rows={data.rows} cols={cols} rowKey={(o) => o.id} actions={actions} dim={(o) => o.status === 'cancelled'} onOpen={(o) => (o.purchase_id ? nav(`/purchases/${o.purchase_id}`) : o.status === 'open' ? edit(o) : undefined)} canOpen={(o) => !!o.purchase_id || o.status === 'open'}>
          {(sorted) => (
          <List>
            {sorted.map((o) => (
              <div key={o.id} className="flex flex-col gap-2 px-1 py-2" data-testid="po-row">
                <Row
                  title={o.party}
                  sub={<span className="flex flex-col"><span dir="ltr" className="text-start">{o.no} · {fmtDate(o.date)}</span><span className="line-clamp-2 [overflow-wrap:anywhere]">{what(o)}</span></span>}
                  right={<span className="flex flex-col items-end gap-1"><MoneyText value={o.total} tone="ink" />{o.late ? <Chip text="po.late" tone="warn" /> : o.expected_date ? <span className="text-xs text-muted" dir="ltr">{fmtDate(o.expected_date)}</span> : null}</span>}
                  onClick={o.purchase_id ? () => nav(`/purchases/${o.purchase_id}`) : o.status === 'open' ? () => edit(o) : undefined}
                />
                {o.purchase_no || o.close_reason ? <span className="px-3 text-xs text-muted">{o.purchase_no ? `${pick('lv.c.bill')}: ${o.purchase_no}` : o.close_reason}</span> : null}
                <div className="flex flex-wrap items-center gap-1.5 px-3">{actions(o)}</div>
              </div>
            ))}
          </List>
          )}
        </ListView>
      )}

      <Sheet open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'po.editTitle' : 'po.add'} wide>
        {form ? (
          <div className="flex flex-col gap-3">
            <PartyPicker label="po.supplier" kind="supplier" value={form.party} onChange={(party) => setForm({ ...form, party })} />
            <span className="flex items-center gap-1"><BiLabel text="po.lines" size="md" bold /><Help term="po.lines" size="sm" /></span>
            {form.lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_4.5rem_6rem_2.75rem] items-end gap-1.5" data-testid="po-line">
                <BiInput label={i === 0 ? 'po.item' : ''} aria-label={pick('po.item')} value={l.name} onChange={(e) => setLine(i, 'name', e.target.value)} maxLength={120} data-testid="po-line-name" />
                <BiInput label={i === 0 ? 'po.qty' : ''} aria-label={pick('po.qty')} type="number" inputMode="numeric" min={1} value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} className="num" data-testid="po-line-qty" />
                <BiInput label={i === 0 ? 'po.rate' : ''} aria-label={pick('po.rate')} type="number" inputMode="decimal" min={0} value={l.rate} onChange={(e) => setLine(i, 'rate', e.target.value)} className="num" data-testid="po-line-rate" />
                <button type="button" aria-label={pick('common.delete')} disabled={form.lines.length < 2} onClick={() => setForm({ ...form, lines: form.lines.filter((_, j) => j !== i) })} className="tap flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface disabled:opacity-40"><Trash2 size={16} /></button>
              </div>
            ))}
            <button type="button" onClick={() => setForm({ ...form, lines: [...form.lines, blank()] })} className="tap inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-bold" data-testid="po-line-add"><Plus size={16} />{pick('po.lineAdd')}</button>
            <div className="flex items-center justify-between rounded-2xl bg-ground px-3 py-2">
              <BiLabel text="common.total" size="sm" tone="text-muted" />
              <span className="num font-extrabold" dir="ltr" data-testid="po-running">{formatMoney(running)}</span>
            </div>
            <BiInput label="po.neededBy" help={<Help term="po.neededBy" size="sm" />} type="date" value={form.expected} onChange={(e) => setForm({ ...form, expected: e.target.value })} data-testid="po-expected" />
            <BiInput label="common.notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} />
            <ErrorText error={error} />
            <BiButton text="common.save" full loading={busy} disabled={!ready} onClick={save} data-testid="po-save" />
          </div>
        ) : null}
      </Sheet>

      <Sheet open={receiving !== null} onClose={() => setReceiving(null)} title="po.receive">
        {receiving ? (
          <div className="flex flex-col gap-3">
            <span className="text-lg font-extrabold">{receiving.party} · <span dir="ltr">{receiving.no}</span></span>
            <BiLabel text="po.receiveHint" size="sm" tone="text-muted" />
            <BiButton text="po.writeBill" variant="secondary" full onClick={() => nav(`/purchase/new?party=${receiving.party_id}`)} data-testid="po-write-bill" />
            {bills?.length ? (
              <>
                <BiLabel text="po.pickBill" size="md" bold />
                <div className="flex flex-col gap-1.5" data-testid="po-bills">
                  {bills.map((b) => (
                    <button key={b.id} type="button" aria-pressed={billId === b.id} onClick={() => setBillId(billId === b.id ? null : b.id)} className={`tap flex min-h-12 items-center justify-between gap-2 rounded-2xl border-2 px-3 text-start ${billId === b.id ? 'border-ink bg-ground' : 'border-line bg-surface'}`}>
                      <span className="flex flex-col"><span className="font-bold" dir="ltr">{b.no}</span><span className="text-xs text-muted" dir="ltr">{fmtDate(b.date)}</span></span>
                      <span className="num font-bold" dir="ltr">{formatMoney(b.total)}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : <BiLabel text="po.noBills" size="sm" tone="text-muted" />}
            <ErrorText error={error} />
            <BiButton text={billId ? 'po.receiveWith' : 'po.receiveNoBill'} full loading={busy} onClick={() => run(() => api('POST', `/api/v1/purchase-orders/${receiving.id}/receive`, { purchase_id: billId }), () => setReceiving(null))} data-testid="po-receive-yes" />
          </div>
        ) : null}
      </Sheet>

      <Sheet open={cancelling !== null} onClose={() => setCancelling(null)} title="po.cancel">
        {cancelling ? (
          <div className="flex flex-col gap-3">
            <span className="text-lg font-extrabold">{cancelling.party} · <span dir="ltr">{cancelling.no}</span></span>
            <BiLabel text="po.cancelHint" size="sm" tone="text-muted" />
            <BiInput label="common.reason" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} autoFocus data-testid="po-why" />
            <ErrorText error={error} />
            <BiButton text="po.cancel" variant="danger" full loading={busy} disabled={why.trim().length < 3} onClick={() => run(() => api('POST', `/api/v1/purchase-orders/${cancelling.id}/cancel`, { reason: why.trim() }), () => setCancelling(null))} data-testid="po-cancel-yes" />
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
