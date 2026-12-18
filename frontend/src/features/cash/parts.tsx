/** The pieces every cash screen is built from (ADR-188): the sum a shopkeeper does in his notebook —
 *  there was + came in − went out = should be — the reasons, the accounts of a day, the account form. */

import { Plus, Wallet } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { Chip, ErrorText, Sheet } from '@/components/ui'
import { useDocMutation } from '@/lib/queries'
import type { CashAccount } from '@/lib/types'
import { KIND_ICON, STATUS_TONE, num, rs, signed, type AccountDay, type DayRow, type Figures } from './lib'

export const useSmall = () => { const { ur, cls } = useLang(); return ur ? cls('sm') : 'text-xs font-semibold' }
export const pillCls = (on: boolean, small: string) => `tap min-h-11 rounded-full border px-4 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${small}`

/** there was + came in − went out = there should be: each in its own colour, so what the shop has is
 *  never hidden behind what it paid */
export function MoneySum({ f, last = 'cd.shouldBe', first = 'cd.was', testid = 'cd-sum', plain }: { f: Pick<Figures, 'opening' | 'cash_in' | 'cash_out' | 'expected'>; last?: string; first?: string; testid?: string; plain?: boolean }) {
  const { pick } = useLang()
  const small = useSmall()
  const box = (sign: string, label: string, value: string, tone: string, id: string) => (
    <div className={`flex min-w-0 items-center justify-between gap-2 rounded-2xl px-3 py-2.5 sm:flex-col sm:items-start sm:justify-start sm:gap-0.5 ${tone}`}>
      <span className={`flex items-center gap-1.5 ${small}`}>{sign ? <span className="num text-base leading-none" aria-hidden>{sign}</span> : null}{pick(label)}</span>
      <span className="num text-lg sm:text-xl" dir="ltr" data-testid={`${testid}-${id}`}>{value}</span>
    </div>
  )
  return (
    <div className={`grid gap-1.5 sm:grid-cols-4 ${plain ? '' : 'card p-2'}`} data-testid={testid}>
      {box('', first, signed(f.opening), num(f.opening) < 0 ? 'bg-payable-tint text-payable' : 'bg-see-tint text-see', 'opening')}
      {box('+', 'cd.cameIn', signed(f.cash_in), 'bg-in-tint text-in', 'in')}
      {box('−', 'cd.wentOut', signed(f.cash_out), 'bg-out-tint text-out', 'out')}
      {box('=', last, signed(f.expected), num(f.expected) < 0 ? 'bg-payable-tint text-payable' : 'bg-ink text-ground', 'now')}
    </div>
  )
}

/** counted at night against what the books say: equal, less or more */
export function CountLine({ f }: { f: Pick<Figures, 'counted' | 'difference'> }) {
  const { pick } = useLang()
  const small = useSmall()
  if (f.counted === null) return null
  const d = Math.round(num(f.difference))
  const words = `${pick(d < 0 ? 'cd.short' : 'cd.over')} ${rs(d)}`
  return (
    <span className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${small}`} data-testid="cd-counted">
      <span className="text-muted">{pick('cd.counted')}: <span className="num text-sm text-ink" dir="ltr">{rs(f.counted)}</span></span>
      <Chip tone={d === 0 ? 'ok' : 'bad'} text={d === 0 ? 'cd.same' : { en: words, ur: words }} />
    </span>
  )
}

export function StatusChip({ d }: { d: DayRow }) {
  return <span className="inline-flex flex-wrap gap-1"><Chip tone={STATUS_TONE[d.status]} text={`cd.st.${d.status}`} />{d.changed ? <Chip tone="warn" text="cd.changed" /> : null}</span>
}

/** what it came in for / went out for */
export function Reasons({ came, went }: { came: Record<string, string>; went: Record<string, string> }) {
  const { pick } = useLang()
  const small = useSmall()
  const list = (rows: Record<string, string>, label: string, key: string, tone: string) => {
    const all = Object.entries(rows).sort((a, b) => num(b[1]) - num(a[1]))
    return (
      <div className="card flex min-w-0 flex-1 flex-col gap-1.5 p-3">
        <BiLabel text={label} size="sm" bold tone={tone} />
        {all.length ? all.map(([k, v]) => (
          <div key={k} className={`flex items-center justify-between gap-2 ${small}`}><span className="min-w-0 text-muted">{pick(`${key}.${k}`)}</span><span className={`num text-sm ${tone}`} dir="ltr">{signed(v)}</span></div>
        )) : <span className={`text-muted ${small}`}>{pick('cd.nothing')}</span>}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2 sm:flex-row" data-testid="cd-reasons">
      {list(came, 'cd.cameFrom', 'counter.inWhy', 'text-in')}
      {list(went, 'cd.wentFor', 'counter.outWhy', 'text-out')}
    </div>
  )
}

/** one account on one day: its own small sum and its count */
export function AccountDays({ rows }: { rows: AccountDay[] }) {
  const { ur, pick } = useLang()
  const small = useSmall()
  return (
    <div className="grid gap-2 sm:grid-cols-2" data-testid="cd-accounts">
      {rows.map((a) => {
        const Icon = KIND_ICON[a.kind] ?? Wallet
        return (
          <div key={a.account_id} className="card flex flex-col gap-2 p-3" data-testid="cd-account">
            <span className="flex items-center gap-2">
              <span className="well h-9 w-9 shrink-0 bg-see-tint text-see"><Icon size={18} /></span>
              <span className="min-w-0 flex-1 truncate font-bold text-ink" dir="auto">{ur && a.name_ur ? a.name_ur : a.name}</span>
              <span className={`num text-lg ${num(a.expected) < 0 ? 'text-payable' : 'text-ink'}`} dir="ltr">{signed(a.expected)}</span>
            </span>
            <span className={`flex flex-wrap gap-x-3 gap-y-0.5 text-muted ${small}`}>
              <span>{pick('cd.was')} <span className="num text-ink" dir="ltr">{signed(a.opening)}</span></span>
              <span>{pick('cd.cameIn')} <span className="num text-in" dir="ltr">+{rs(a.cash_in)}</span></span>
              <span>{pick('cd.wentOut')} <span className="num text-out" dir="ltr">−{rs(a.cash_out)}</span></span>
            </span>
            <CountLine f={a} />
          </div>
        )
      })}
    </div>
  )
}

/** a typed amount for one account */
export function AmountRow({ name, kind, value, onChange, sub, testid, action }: { name: string; kind: string; value: string; onChange: (v: string) => void; sub?: ReactNode; testid: string; action?: ReactNode }) {
  const Icon = KIND_ICON[kind] ?? Wallet
  const small = useSmall()
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-line bg-surface px-3 py-2" data-testid={testid}>
      <label className="flex items-center gap-2">
        <span className="well h-9 w-9 shrink-0 bg-see-tint text-see"><Icon size={18} /></span>
        <span className="min-w-0 flex-1 truncate font-bold text-ink" dir="auto">{name}</span>
        <input type="number" inputMode="decimal" min={0} value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" aria-label={name} className="num h-11 w-32 shrink-0 rounded-xl border border-line bg-ground px-3 text-end text-lg text-ink focus:border-emerald focus:outline-none" dir="ltr" />
      </label>
      {sub || action ? <span className={`flex flex-wrap items-center justify-between gap-x-2 text-muted ${small}`}>{sub}{action}</span> : null}
    </div>
  )
}

/** what was typed so far, added up while typing (what is kept is the server's sum) */
export const sumOf = (v: Record<string, string>) => Object.values(v).reduce((s, x) => s + num(x || 0), 0)

export function TotalLine({ label, value, testid }: { label: string; value: number; testid: string }) {
  return <div className="flex items-center justify-between gap-2 rounded-2xl bg-ink px-4 py-3 text-ground"><BiLabel text={label} size="md" bold tone="text-current" /><span className="num text-2xl" dir="ltr" data-testid={testid}>{signed(value)}</span></div>
}

type Kind = CashAccount['kind']
const BANKS = ['HBL', 'UBL', 'MCB', 'Meezan', 'Allied', 'Alfalah', 'Faysal', 'Askari', 'NBP']
const WALLETS: [string, Kind][] = [['Easypaisa', 'easypaisa'], ['JazzCash', 'jazzcash'], ['SadaPay', 'bank'], ['NayaPay', 'bank']]

/** a new money account: cash, a bank or a wallet by name — one tap fills the name */
export function AddAccountSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (a: CashAccount) => void }) {
  const { pick } = useLang()
  const small = useSmall()
  const blank = { group: 'bank' as 'cash' | 'bank' | 'wallet', kind: 'bank' as Kind, name: '', account_no: '', opening: '' }
  const [f, setF] = useState(blank)
  const create = useDocMutation<Record<string, unknown>, CashAccount>('POST', () => '/api/v1/ledger/accounts')
  const presets: [string, Kind][] = f.group === 'bank' ? BANKS.map((b) => [b, 'bank']) : f.group === 'wallet' ? WALLETS : []
  return (
    <Sheet open={open} onClose={onClose} title="cash.new">
      <div className="flex flex-col gap-3" data-testid="cd-add-account">
        <span className="flex items-center gap-1"><BiLabel text="cash.kind" size="md" tone="text-muted" /><Help term="accounts.kind" size="sm" /></span>
        <div className="pills flex flex-wrap gap-1.5" role="group">
          {(['cash', 'bank', 'wallet'] as const).map((g) => <button key={g} type="button" aria-pressed={f.group === g} onClick={() => setF({ ...f, group: g, kind: g === 'cash' ? 'cash' : 'bank', name: '' })} className={pillCls(f.group === g, small)} data-testid={`cd-group-${g}`}>{pick(`cd.group.${g}`)}</button>)}
        </div>
        {presets.length ? (
          <div className="pills flex flex-wrap gap-1.5" role="group">
            {presets.map(([n, kind]) => <button key={n} type="button" aria-pressed={f.name === n} onClick={() => setF({ ...f, kind, name: n })} className={pillCls(f.name === n, small)}>{n}</button>)}
          </div>
        ) : null}
        <BiInput label="cash.name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} help={<Help term="accounts.name" size="sm" />} />
        {f.group !== 'cash' ? <BiInput label="cash.accountNo" value={f.account_no} onChange={(e) => setF({ ...f, account_no: e.target.value })} help={<Help term="accounts.accountNo" size="sm" />} /> : null}
        <BiInput label="cash.opening" type="number" inputMode="decimal" min={0} value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} help={<Help term="accounts.opening" size="sm" />} />
        <ErrorText error={create.error} />
        <BiButton text="common.save" full loading={create.isPending} disabled={!f.name.trim()} onClick={async () => { const a = await create.mutateAsync({ kind: f.kind, name: f.name.trim(), name_ur: null, account_no: f.account_no || null, opening_balance: Number(f.opening || 0) }); setF(blank); onDone(a) }} />
      </div>
    </Sheet>
  )
}

export function AddAccountLine({ onClick }: { onClick: () => void }) {
  return <BiButton text="cd.addAccount" icon={<Plus size={18} />} variant="secondary" size="md" onClick={onClick} data-testid="cd-add" />
}
