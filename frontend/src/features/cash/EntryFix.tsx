/** Correct or delete the entry behind a line of Cash & bank, where the line is seen (shopkeepers
 *  2026-12-18, ADR-191): the account's book, a day's entries, the list of moves.
 *
 *  Nothing is changed in place. A payment, len-den or expense goes to its own live correction and
 *  its own delete; a bill opens its page (and the owner's delete with what hangs on it); a move
 *  between accounts and the owner's own money are corrected here — the server takes the old entry
 *  back and posts the right one in one go, and both stay in the book. */

import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import ForceDelete from '@/components/ForceDelete'
import Help from '@/components/Help'
import RowActions from '@/components/RowActions'
import { ErrorText, Sheet } from '@/components/ui'
import BillActions from '@/features/more/BillActions'
import PaymentEditSheet, { type EditablePayment } from '@/features/more/PaymentEditSheet'
import { api, get, post } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { isoDay } from '@/lib/format'
import { useCashAccounts, useInvalidate } from '@/lib/queries'
import type { CashAccount } from '@/lib/types'

const KEYS = ['cash', 'book', 'cash-flow-month', 'transfers', 'dashboard', 'day', 'accounts', 'cash-days', 'cash-day', 'expenses', 'payments', 'party', 'parties', 'lending'] as const
const pencil = 'tap inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-emerald-deep'

interface Move { id: string; at: string; from_account_id: string | null; to_account_id: string | null; amount: string; memo: string | null; from_name: string | null; to_name: string | null }
interface OwnMoney { id: string; account_id: string; amount: string; date: string; note: string | null }

function AccountPills({ list, value, onChange, testid }: { list: CashAccount[]; value: string; onChange: (id: string) => void; testid: string }) {
  const { ur } = useLang()
  return (
    <div className="pills flex flex-wrap gap-2" data-testid={testid}>
      {list.map((a) => <button key={a.id} type="button" aria-pressed={value === a.id} onClick={() => onChange(a.id)} className={`tap h-11 rounded-full border-2 px-3.5 text-sm font-bold ${value === a.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`}>{ur && a.name_ur ? a.name_ur : a.name}</button>)}
    </div>
  )
}

/** a move between two of the shop's accounts, typed wrong */
export function MoveEditSheet({ id, onClose, onDone }: { id: string | null; onClose: () => void; onDone?: () => void }) {
  const inv = useInvalidate()
  const { data: accounts } = useCashAccounts()
  const [f, setF] = useState<{ from: string; to: string; amount: string; date: string; note: string; reason: string } | null>(null)
  const [forId, setForId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  if (id !== forId) {
    setForId(id); setF(null); setErr(null)
    if (id) void get<Move>(`/api/v1/ledger/transfers/${id}`).then((m) => {
      const auto = `${m.from_name} → ${m.to_name}`
      setF({ from: m.from_account_id ?? '', to: m.to_account_id ?? '', amount: String(Number(m.amount)), date: isoDay(0, new Date(m.at)), note: m.memo && m.memo !== auto ? m.memo : '', reason: '' })
    }).catch(setErr)
  }
  const list = accounts ?? []
  async function save() {
    if (!f || !id) return
    setBusy(true); setErr(null)
    try {
      await api('PUT', `/api/v1/ledger/transfers/${id}`, { from_account_id: f.from, to_account_id: f.to, amount: Number(f.amount), date: f.date || null, note: f.note.trim() || null, reason: f.reason.trim() })
      await inv(...KEYS)
      onDone?.(); onClose()
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  return (
    <Sheet open={id !== null} onClose={onClose} title="cd.fix.move">
      <div className="flex flex-col gap-3" data-testid="cd-fix-move">
        <span className="flex items-start gap-1"><BiLabel text="cd.fix.hint" size="sm" tone="text-muted" /><Help term="cashDays.fix" size="sm" /></span>
        {f ? (
          <>
            <BiLabel text="cash.from" size="md" tone="text-muted" />
            <AccountPills list={list} value={f.from} onChange={(from) => setF({ ...f, from, to: f.to === from ? '' : f.to })} testid="cd-fix-from" />
            <BiLabel text="cash.to" size="md" tone="text-muted" />
            <AccountPills list={list.filter((a) => a.id !== f.from)} value={f.to} onChange={(to) => setF({ ...f, to })} testid="cd-fix-to" />
            <BiInput label="cash.amount" type="number" inputMode="decimal" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="num text-2xl" dir="ltr" data-testid="cd-fix-amount" />
            <BiInput label="cd.date" type="date" value={f.date} max={isoDay(0)} onChange={(e) => setF({ ...f, date: e.target.value })} dir="ltr" />
            <BiInput label="cash.note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            <BiInput label="crud.reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} data-testid="cd-fix-reason" />
          </>
        ) : null}
        <ErrorText error={err} />
        <BiButton text="cd.fix.save" full loading={busy} disabled={!f || !f.from || !f.to || !(Number(f.amount) > 0) || f.reason.trim().length < 3} onClick={() => void save()} data-testid="cd-fix-save" />
      </div>
    </Sheet>
  )
}

/** the owner's own money put into an account, typed wrong */
export function OwnerMoneyEditSheet({ id, onClose, onDone }: { id: string | null; onClose: () => void; onDone?: () => void }) {
  const inv = useInvalidate()
  const { data: accounts } = useCashAccounts()
  const [f, setF] = useState<{ account: string; amount: string; date: string; note: string; reason: string } | null>(null)
  const [forId, setForId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  if (id !== forId) {
    setForId(id); setF(null); setErr(null)
    if (id) void get<OwnMoney>(`/api/v1/cash-days/owner-money/${id}`).then((m) => setF({ account: m.account_id, amount: String(Number(m.amount)), date: m.date, note: m.note ?? '', reason: '' })).catch(setErr)
  }
  async function save() {
    if (!f || !id) return
    setBusy(true); setErr(null)
    try {
      await api('PUT', `/api/v1/cash-days/owner-money/${id}`, { account_id: f.account, amount: Number(f.amount), date: f.date || null, note: f.note.trim() || null, reason: f.reason.trim() })
      await inv(...KEYS)
      onDone?.(); onClose()
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  return (
    <Sheet open={id !== null} onClose={onClose} title="cd.fix.owner">
      <div className="flex flex-col gap-3" data-testid="cd-fix-owner">
        <span className="flex items-start gap-1"><BiLabel text="cd.fix.hint" size="sm" tone="text-muted" /><Help term="cashDays.fix" size="sm" /></span>
        {f ? (
          <>
            <BiLabel text="cd.fix.into" size="md" tone="text-muted" />
            <AccountPills list={accounts ?? []} value={f.account} onChange={(account) => setF({ ...f, account })} testid="cd-fix-account" />
            <BiInput label="cash.amount" type="number" inputMode="decimal" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="num text-2xl" dir="ltr" data-testid="cd-fix-amount" />
            <BiInput label="cd.date" type="date" value={f.date} max={isoDay(0)} onChange={(e) => setF({ ...f, date: e.target.value })} dir="ltr" />
            <BiInput label="cash.note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            <BiInput label="crud.reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} data-testid="cd-fix-reason" />
          </>
        ) : null}
        <ErrorText error={err} />
        <BiButton text="cd.fix.save" full loading={busy} disabled={!f || !f.account || !(Number(f.amount) > 0) || f.reason.trim().length < 3} onClick={() => void save()} data-testid="cd-fix-save" />
      </div>
    </Sheet>
  )
}

/** Edit and Delete for one line. `type` / `id` / `groupId` are the ledger's (`document_type`,
 *  `document_id`, `group_id`); `undone` = the entry was deleted, or the line took one back. */
export default function EntryActions({ type, id, groupId, name, undone, onDone }: { type: string; id: string | null; groupId: string; name?: string | null; undone: boolean; onDone?: () => void }) {
  const { pick } = useLang()
  const nav = useNavigate()
  const inv = useInvalidate()
  const role = useAuth((s) => s.me?.user.role)
  const owner = role === 'owner'
  const can = owner || role === 'manager'
  const [pay, setPay] = useState<EditablePayment | null>(null)
  const [move, setMove] = useState<string | null>(null)
  const [own, setOwn] = useState<string | null>(null)
  if (undone || !can) return null
  const done = () => { void inv(...KEYS); onDone?.() }
  const edit = (run: () => void, testid = 'cd-entry-edit') => <button type="button" aria-label={pick('del.rowEdit')} title={pick('del.rowEdit')} onClick={run} className={pencil} data-testid={testid}><Pencil size={16} /></button>
  const wrap = 'flex shrink-0 items-center gap-1'
  if ((type === 'payment' || type === 'lending') && id) {
    return (
      <span className={wrap} data-testid="cd-entry-actions">
        <BillActions kind="payment" id={id} no={name ?? ''} canDelete editTo={null} onEdit={() => void get<EditablePayment>(`/api/v1/payments/${id}`).then(setPay)} onDone={done} />
        <PaymentEditSheet p={pay} onClose={() => setPay(null)} onDone={done} />
      </span>
    )
  }
  if (type === 'expense' && id) return <span className={wrap} data-testid="cd-entry-actions"><BillActions kind="expense" id={id} no={name ?? ''} canDelete editTo={`/expenses?edit=${id}`} onDone={done} /></span>
  if ((type === 'invoice' || type === 'purchase') && id) {
    const to = type === 'invoice' ? `/sales/${id}` : `/purchases/${id}`
    return <span className={wrap} data-testid="cd-entry-actions">{edit(() => nav(to))}{owner ? <ForceDelete kind={type === 'invoice' ? 'sale' : 'purchase'} id={id} name={name ?? undefined} variant="icon" onDone={done} /> : null}</span>
  }
  if (type === 'transfer') {
    return (
      <span className={wrap} data-testid="cd-entry-actions">
        {edit(() => setMove(groupId))}
        <RowActions warn="cashTransfer" reason title="del.undoTransfer" name={name ?? pick('cashx.doc.transfer')} canDelete onDelete={async (why) => { await post(`/api/v1/ledger/groups/${groupId}/reverse`, { reason: why }); done() }} />
        <MoveEditSheet id={move} onClose={() => setMove(null)} onDone={onDone} />
      </span>
    )
  }
  if (type === 'owner_money' && owner) {
    return (
      <span className={wrap} data-testid="cd-entry-actions">
        {edit(() => setOwn(groupId))}
        <RowActions warn="ownerMoney" reason title="crud.delete" name={name ?? pick('cashx.doc.owner_money')} canDelete onDelete={async (why) => { await post(`/api/v1/ledger/groups/${groupId}/reverse`, { reason: why }); done() }} />
        <OwnerMoneyEditSheet id={own} onClose={() => setOwn(null)} onDone={onDone} />
      </span>
    )
  }
  return null
}
