/** "I spent for the shop" (owner 2026-12-15, ADR-179): a staff member who may not write the shop's
 *  expenses says what he paid from his own pocket. It is a request — the owner / manager says yes on
 *  the expenses page, and only then is it an expense and owed on his khata. He sees the answer and
 *  what is still to come back to him (`GET /expenses/claims/mine`). */

import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { BtnText, Chip, Empty, ErrorText, List, Loading, MoneyText, PageHeader, Sheet, fmtDate } from '@/components/ui'
import { api } from '@/lib/api'
import { isoDay } from '@/lib/format'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import type { Claim } from './Staff'

interface Category { id: string; key: string; name: string; name_ur: string | null }
const NOT_HIS = ['salary', 'advance', 'owner_drawing']
const TONE = { pending: 'warn', accepted: 'ok', rejected: 'bad', deleted: 'muted' } as const

export default function MyExpensesPage() {
  const { pick, ur, cls } = useLang()
  const inv = useInvalidate()
  const { data, isLoading } = useGet<{ rows: Claim[]; waiting: string; owed: string }>(['my-claims'], '/api/v1/expenses/claims/mine')
  const { data: cats } = useGet<Category[]>(['exp-cats'], '/api/v1/expenses/categories')
  const [open, setOpen] = useState(false)
  const [cat, setCat] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [date, setDate] = useState(isoDay(0))
  const [err, setErr] = useState<unknown>(null)
  const add = useDocMutation<Record<string, unknown>, Claim>('POST', () => '/api/v1/expenses/claims')
  const small = ur ? cls('sm') : 'text-sm'
  const start = () => { add.reset(); setCat(''); setAmount(''); setDesc(''); setDate(isoDay(0)); setOpen(true) }
  async function remove(id: string) {
    setErr(null)
    try { await api('DELETE', `/api/v1/expenses/claims/${id}`) } catch (e) { setErr(e) }
    await inv('my-claims')
  }
  return (
    <div className="flex flex-col gap-3" data-testid="my-expenses">
      <PageHeader title="stx.mine" help={<Help term="expense.staffClaim" />} />
      <BiAlert text="stx.mineHint" kind="info" />
      <div className="grid grid-cols-2 gap-2">
        <div className="card flex flex-col gap-1"><BiLabel text="stx.owedToMe" size="sm" tone="text-muted" /><span data-testid="my-owed"><MoneyText value={data?.owed ?? 0} tone="ink" size="lg" /></span></div>
        <div className="card flex flex-col gap-1"><BiLabel text="stx.waitingSum" size="sm" tone="text-muted" /><span data-testid="my-waiting"><MoneyText value={data?.waiting ?? 0} tone="ink" size="lg" /></span></div>
      </div>
      <BiButton text="stx.write" icon={<Plus size={20} />} full onClick={start} data-testid="my-add" />
      <ErrorText error={err} />
      {isLoading ? <Loading /> : !data?.rows.length ? <Empty text="stx.none" /> : (
        <List>
          {data.rows.map((c) => (
            <div key={c.id} className="flex items-center gap-3 px-3 py-3" data-testid="my-row">
              <span className="flex min-w-0 flex-1 flex-col">
                <b className={small} dir="auto">{ur && c.category_name_ur ? c.category_name_ur : c.category_name}{c.description ? ` · ${c.description}` : ''}</b>
                <span className={`text-muted ${small}`}><span className="num" dir="ltr">{fmtDate(c.date)}</span>{c.reason ? <span dir="auto"> · {c.reason}</span> : null}</span>
              </span>
              <span className="flex flex-col items-end gap-1"><MoneyText value={c.amount} tone="ink" /><Chip text={`stx.st.${c.status}`} tone={TONE[c.status]} /></span>
              {c.status === 'pending' ? <button type="button" aria-label={pick('crud.delete')} onClick={() => void remove(c.id)} className="tap inline-flex min-h-11 flex-col items-center justify-center rounded-xl border border-line bg-surface px-2 text-payable" data-testid="my-remove"><Trash2 size={16} /><BtnText k="crud.delete" /></button> : null}
            </div>
          ))}
        </List>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="stx.write">
        <div className="flex flex-col gap-3">
          <BiLabel text="expense.category" size="md" tone="text-muted" />
          <div className="pills flex flex-wrap gap-1.5">
            {(cats ?? []).filter((c) => !NOT_HIS.includes(c.key)).map((c) => <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} className={`tap rounded-full border px-3 py-1.5 font-bold ${cat === c.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'} ${small}`}>{ur && c.name_ur ? c.name_ur : c.name}</button>)}
          </div>
          <BiInput label="expense.amount" type="number" inputMode="decimal" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="my-amount" />
          <BiInput label="expense.description" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} data-testid="my-desc" />
          <BiInput label="common.date" type="date" value={date} max={isoDay(0)} onChange={(e) => setDate(e.target.value)} dir="ltr" />
          <ErrorText error={add.error} />
          <BiButton text="stx.send" full loading={add.isPending} disabled={!cat || !(Number(amount) > 0) || !date} onClick={async () => { await add.mutateAsync({ category_id: cat, amount: Number(amount), description: desc.trim() || null, date }); await inv('my-claims'); setOpen(false) }} data-testid="my-send" />
        </div>
      </Sheet>
    </div>
  )
}
