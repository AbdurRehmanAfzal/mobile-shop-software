/** Staff on expenses (owner 2026-12-15, ADR-179).
 *  - `StaffPicker`: the people who work here (logins and helpers without one), with a new name
 *    added on the spot — for "whose salary?" and "who paid it?".
 *  - `StaffMoney`: on the expenses page, what staff wrote and wait for an answer, and what the shop
 *    has to give back to whom.
 *  Every amount is the server's (`/expenses/staff`, `/expenses/claims`). Money spent from a staff
 *  member's own pocket is owed on his khata; giving it back is an ordinary payment there. */

import { Check, HandCoins, Plus, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import { PhoneInput, isMobileOk } from '@/components/FieldInputs'
import Help from '@/components/Help'
import ListView, { amt, type Col } from '@/components/ListView'
import { ErrorText, MoneyText, Sheet, fmtDate } from '@/components/ui'
import { withCur } from '@/lib/format'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'

export interface StaffPerson { ref: string; name: string; phone: string | null; role: string | null; party_id: string | null; owed: string; given_this_month: string }
export interface Claim { id: string; staff_name: string; category_id: string; category_name: string; category_name_ur: string | null; amount: string; date: string; description: string | null; status: 'pending' | 'accepted' | 'rejected' | 'deleted'; reason: string | null; expense_no: string | null }

export const useStaffPeople = (on = true) => useGet<StaffPerson[]>(['expense-staff'], on ? '/api/v1/expenses/staff' : null)
const rs = (v: string | number) => withCur(Math.round(Number(v)).toLocaleString('en-US'))

export function StaffPicker({ value, onChange, label, help, given = false, testid }: { value: string; onChange: (ref: string) => void; label: string; help?: string; given?: boolean; testid: string }) {
  const { pick, ur, cls } = useLang()
  const inv = useInvalidate()
  const { data } = useStaffPeople()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const add = useDocMutation<{ name: string; phone: string | null }, StaffPerson>('POST', () => '/api/v1/expenses/staff')
  const small = ur ? cls('sm') : 'text-sm'
  return (
    <div className="flex flex-col gap-1.5" data-testid={testid}>
      <span className="flex items-center gap-1"><BiLabel text={label} size="md" tone="text-muted" />{help ? <Help term={help} size="sm" /> : null}</span>
      <div className="pills flex flex-wrap gap-1.5">
        {(data ?? []).map((p) => (
          <button key={p.ref} type="button" aria-pressed={value === p.ref} onClick={() => onChange(value === p.ref ? '' : p.ref)} className={`tap flex min-h-11 flex-col items-start justify-center rounded-2xl border px-3.5 py-1 font-bold ${value === p.ref ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${small}`}>
            <span dir="auto">{p.name}</span>
            {given && Number(p.given_this_month) > 0 ? <span className="text-[11px] font-semibold opacity-75">{pick('stx.given')} <span className="num" dir="ltr">{rs(p.given_this_month)}</span></span> : null}
          </button>
        ))}
        {!adding ? <button type="button" onClick={() => { add.reset(); setAdding(true) }} className={`tap inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-dashed border-emerald px-3.5 font-bold text-emerald-deep ${small}`} data-testid={`${testid}-new`}><Plus size={16} />{pick('stx.newPerson')}</button> : null}
      </div>
      {adding ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-ground p-3">
          <BiInput label="party.name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus data-testid={`${testid}-name`} />
          <PhoneInput label="stx.phoneOpt" value={phone} onChange={setPhone} />
          <BiLabel text="stx.noLogin" size="sm" tone="text-muted" />
          <ErrorText error={add.error} />
          <div className="grid grid-cols-2 gap-2">
            <BiButton text="common.cancel" variant="secondary" size="md" full onClick={() => setAdding(false)} />
            <BiButton text="common.add" size="md" full loading={add.isPending} disabled={name.trim().length < 2 || (!!phone && !isMobileOk(phone))} onClick={async () => { const p = await add.mutateAsync({ name: name.trim(), phone: phone || null }); await inv('expense-staff'); onChange(p.ref); setAdding(false); setName(''); setPhone('') }} data-testid={`${testid}-add`} />
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function StaffMoney() {
  const { pick, ur, cls } = useLang()
  const inv = useInvalidate()
  const { data: claims } = useGet<Claim[]>(['expense-claims'], '/api/v1/expenses/claims')
  const { data: people } = useStaffPeople()
  const decide = useDocMutation<{ id: string; accept: boolean; reason: string | null }, Claim>('POST', (i) => `/api/v1/expenses/claims/${i.id}/decide`, ({ id: _id, ...body }) => body)
  const [no, setNo] = useState<Claim | null>(null)
  const [why, setWhy] = useState('')
  const small = ur ? cls('sm') : 'text-sm'
  const owed = (people ?? []).filter((p) => Number(p.owed) > 0 && p.party_id)
  if (!claims?.length && !owed.length) return null
  const answer = async (c: Claim, accept: boolean) => {
    await decide.mutateAsync({ id: c.id, accept, reason: accept ? null : why.trim() || null })
    setNo(null); setWhy('')
    await inv()
  }
  const catOf = (c: Claim) => (ur && c.category_name_ur ? c.category_name_ur : c.category_name)
  const cols: Col<Claim>[] = [
    { key: 'name', label: 'lv.c.name', get: (c) => c.staff_name },
    { key: 'amount', label: 'lv.c.amount', get: (c) => amt(c.amount), money: true },
    { key: 'category', label: 'expense.category', get: catOf },
    { key: 'date', label: 'lv.c.date', get: (c) => c.date, date: true },
    { key: 'what', label: 'expense.description', get: (c) => c.description },
  ]
  // a claim's buttons, the same on a card and in the table
  const actions = (c: Claim) => (
    <>
      <BiButton text="stx.no" size="sm" variant="secondary" icon={<X size={16} />} onClick={() => { decide.reset(); setWhy(''); setNo(c) }} data-testid="claim-no" />
      <BiButton text="stx.yes" size="sm" icon={<Check size={16} />} loading={decide.isPending} onClick={() => void answer(c, true)} data-testid="claim-yes" />
    </>
  )
  return (
    <section className="card flex flex-col gap-3" data-testid="staff-money">
      {claims?.length ? (
        <div className="flex flex-col gap-2">
          <span className="flex items-center gap-1"><BiLabel text="stx.waiting" size="md" bold /><Help term="expense.staffClaim" size="sm" /></span>
          <ListView id="staff-claims" rows={claims} cols={cols} rowKey={(c) => c.id} actions={actions}>
          {(rows) => rows.map((c) => (
            <div key={c.id} className="flex flex-col gap-2 rounded-2xl bg-gold/10 px-3 py-2.5" data-testid="staff-claim">
              <div className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 flex-col"><b dir="auto">{c.staff_name}</b><span className={`text-muted ${small}`} dir="auto">{catOf(c)}{c.description ? ` · ${c.description}` : ''} · <span className="num" dir="ltr">{fmtDate(c.date)}</span></span></span>
                <MoneyText value={c.amount} tone="ink" />
              </div>
              <div className="grid grid-cols-2 gap-2">{actions(c)}</div>
            </div>
          ))}
          </ListView>
          {!no ? <ErrorText error={decide.error} /> : null}
        </div>
      ) : null}
      {owed.length ? (
        <div className="flex flex-col gap-2" data-testid="staff-owed">
          <span className="flex items-center gap-1"><BiLabel text="stx.giveBack" size="md" bold /><Help term="expense.paidBy" size="sm" /></span>
          {owed.map((p) => (
            <Link key={p.ref} to={`/parties/${p.party_id}`} className="tap flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-surface px-3" data-testid="staff-owed-row">
              <UserRound size={18} className="shrink-0 text-muted" /><b className="min-w-0 flex-1 truncate" dir="auto">{p.name}</b><span className="num text-out" dir="ltr">{rs(p.owed)}</span><span className={`inline-flex items-center gap-1 font-bold text-in ${small}`}><HandCoins size={16} />{pick('stx.pay')}</span>
            </Link>
          ))}
        </div>
      ) : null}
      <Sheet open={no !== null} onClose={() => setNo(null)} title="stx.noTitle">
        {no ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-2xl bg-surface px-3 py-2"><b dir="auto">{no.staff_name}</b><MoneyText value={no.amount} tone="ink" /></div>
            <BiInput label="stx.noWhy" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} data-testid="claim-no-why" />
            <ErrorText error={decide.error} />
            <BiButton text="stx.no" variant="danger" full loading={decide.isPending} onClick={() => void answer(no, false)} data-testid="claim-no-send" />
          </div>
        ) : null}
      </Sheet>
    </section>
  )
}
