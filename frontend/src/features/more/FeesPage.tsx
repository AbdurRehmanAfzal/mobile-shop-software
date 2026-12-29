/** Software fees (owner 2026-10-29): the shop owner sees the plan, the product owner's accounts to
 *  pay into (copy with one tap), reports "I have paid" with the transaction reference and a
 *  screenshot, and sees what was approved. */

import { Camera, Check, Copy, CreditCard, Download, KeyRound, MessageCircle, Pencil, Printer, Send, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import FeeReceipt from '@/components/FeeReceipt'
import ListView, { amt as money, type Col } from '@/components/ListView'
import { Chip, ErrorText, KV, Loading, MoneyText, PageHeader, Section, Sheet, fmtDate } from '@/components/ui'
import type { PlanOut } from '@/lib/auth'
import { openPrintable, uploadFile } from '@/lib/files'
import { isoDay, withCur } from '@/lib/format'
import { usePlanReminder, type Reminder } from '@/lib/planReminder'
import { backupNow, waLink } from '@/components/PlanReminders'
import { useDocMutation, useGet } from '@/lib/queries'
import { dueTone, type Due, type Dues } from '@/features/admin/FeeCreditCard'
import { api } from '@/lib/api'
import PackagePicker, { monthsWord, type OrderIn, type Quote } from './PackagePicker'

interface Account { label: string; account_name: string; number: string; note: string | null }
interface Fee { id: string; amount: string; method: string; reference: string | null; proof_path: string | null; months: number; note: string | null; status: 'pending' | 'approved' | 'rejected' | 'void'; decision_note: string | null; created_at: string; handled_at: string | null; paid_on: string | null; receipt_no: string | null; to_dues?: string; order?: (OrderIn & { total?: string }) | null; period_from?: string | null; period_to?: string | null; void_reason?: string | null }
interface MyFees { plan: PlanOut; accounts: Account[]; payments: Fee[]; dues?: Dues }

export default function FeesPage() {
  const { pick, ur, cls } = useLang()
  const { data, isLoading, refetch } = useGet<MyFees>(['my-fees'], '/api/v1/fees')
  const { data: rem, refetch: refetchRem } = useGet<Reminder>(['plan-reminder-fees'], '/api/v1/plan/reminder?event=open')
  const refreshBar = usePlanReminder((s) => s.refresh)
  const redeem = useDocMutation<{ code: string }, { until: string | null; receipt_no: string | null }>('POST', () => '/api/v1/plan/redeem')
  const [code, setCode] = useState('')
  const [redeemed, setRedeemed] = useState<string | null>(null)
  // ADR-155: "Enter the key" on the lock screen of a one-PC install lands on the key's box
  const keyBox = useRef<HTMLDivElement>(null)
  const wantKey = new URLSearchParams(window.location.search).get('key') === '1'
  const loaded = !!data
  useEffect(() => {
    if (!wantKey || !loaded) return
    keyBox.current?.scrollIntoView({ block: 'center' })
    keyBox.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [wantKey, loaded])
  const [paidOn, setPaidOn] = useState(isoDay(0))
  const [backing, setBacking] = useState(false)
  const report = useDocMutation<Record<string, unknown>, Fee>('POST', () => '/api/v1/fees')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('')
  const [reference, setReference] = useState('')
  const [months, setMonths] = useState('1')
  // the package, modules, add-ons and duration chosen above, with the server's total (ADR-095)
  const [order, setOrder] = useState<OrderIn | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [proof, setProof] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [sent, setSent] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  // ADR-205: a payment still waiting is changed or taken back by the shop itself
  const [editing, setEditing] = useState<Fee | null>(null)

  if (isLoading || !data) return <Loading />
  const plan = data.plan
  const fee = Number(plan.monthly_fee) || 0
  const owed = Number(data.dues?.left ?? 0)
  // what is still unpaid is cleared first, so the suggested amount includes it (ADR-053)
  const amt = amount !== '' ? amount : quote ? String(owed + Number(quote.total)) : fee || owed ? String(owed + fee * Math.max(1, Number(months) || 1)) : amount
  const chosen = method || data.accounts[0]?.label || ''
  // the dues and the payments as tables: the same rows and buttons as their cards, nothing added up
  const dueCols: Col<Due>[] = [
    { key: 'bill', label: 'lv.c.bill', get: (d) => d.invoice_no, ltr: true },
    { key: 'amount', label: 'lv.c.amount', get: (d) => money(d.amount), money: true },
    { key: 'paid', label: 'lv.c.paid', get: (d) => (Number(d.paid) ? money(d.paid) : null), money: true },
    { key: 'status', label: 'lv.c.status', get: (d) => pick(`fees.due.${d.status}`), cell: (d) => <Chip text={`fees.due.${d.status}`} tone={dueTone(d.status)} /> },
    { key: 'what', label: 'lv.c.what', get: (d) => (d.kind === 'late' ? pick('fees.due.late') : `${d.months} ${pick(d.months === 1 ? 'admin.month' : 'admin.months')}`) },
    { key: 'date', label: 'lv.c.date', get: (d) => d.period_from, cell: (d) => <span className="num whitespace-nowrap" dir="ltr">{d.period_from ? fmtDate(d.period_from) : '—'} – {d.period_to ? fmtDate(d.period_to) : '—'}</span> },
    { key: 'promised', label: 'lv.c.promised', get: (d) => (d.status !== 'paid' ? d.due_on : null), date: true },
  ]
  const changeBtns = (p: Fee) => (p.status === 'pending' ? (
    <>
      <button type="button" onClick={() => setEditing(p)} className={`tap flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface font-bold ${ur ? cls('sm') : 'text-sm'}`} data-testid="fee-change"><Pencil size={16} />{pick('fees.change')}</button>
      <button type="button" onClick={async () => { if (!window.confirm(pick('fees.withdrawAsk'))) return; await api('DELETE', `/api/v1/fees/${p.id}`); refetch(); void refetchRem(); void refreshBar('open') }} className={`tap flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 font-bold text-payable ${ur ? cls('sm') : 'text-sm'}`} data-testid="fee-withdraw"><Undo2 size={16} />{pick('fees.withdraw')}</button>
    </>
  ) : null)
  const payCols: Col<Fee>[] = [
    { key: 'method', label: 'lv.c.method', get: (p) => p.method },
    { key: 'amount', label: 'lv.c.amount', get: (p) => money(p.amount), money: true },
    { key: 'status', label: 'lv.c.status', get: (p) => pick(`fees.status.${p.status}`), cell: (p) => <Chip text={`fees.status.${p.status}`} tone={p.status === 'approved' ? 'ok' : p.status === 'pending' ? 'warn' : 'bad'} /> },
    { key: 'date', label: 'lv.c.date', get: (p) => p.created_at, date: true },
    { key: 'what', label: 'lv.c.what', get: (p) => monthsWord(pick, p.months || 1) },
    { key: 'reference', label: 'lv.c.reference', get: (p) => p.reference, ltr: true },
    { key: 'number', label: 'lv.c.number', get: (p) => (p.status === 'approved' ? p.receipt_no : null), ltr: true, off: true },
    { key: 'note', label: 'lv.c.note', get: (p) => p.decision_note ?? (p.status === 'void' ? p.void_reason : null) ?? null, off: true },
  ]

  async function copy(a: Account) {
    try {
      await navigator.clipboard.writeText(a.number)
      setCopied(a.number)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      /* no clipboard: the number is on screen anyway */
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    await report.mutateAsync({ amount: Number(amt), method: chosen, reference: reference || null, proof_path: proof, months: order?.months ?? (Number(months) || 1), paid_on: paidOn || null, order: quote ? order : null })
    setSent(true)
    setAmount('')
    setReference('')
    setProof(null)
    refetch()
    void refetchRem()
    void refreshBar('open')
  }

  const tone = plan.status === 'locked' || plan.status === 'expired' ? 'bg-payable-tint text-payable' : plan.status === 'due_soon' ? 'bg-[#F59E0B]/15 text-[#92400E]' : 'bg-sell text-sell-fg'
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="fees.title" help={<Help term="more.tile.fees" />} />
      <div className={`on-tone flex flex-col gap-1 rounded-3xl p-4 ${tone}`}>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 [&_button]:text-current"><BiLabel text="fees.yourPlan" size="sm" bold tone="text-current" /><Help term="fees.plan" size="sm" /></span>
          <span className="rounded-full bg-black/10 px-2.5 py-0.5 text-xs font-bold uppercase">{plan.plan}</span>
        </div>
        {fee ? <KV k="fees.monthly" v={<MoneyText value={plan.monthly_fee} tone="ink" size="lg" />} help="fees.monthly" /> : null}
        <KV k="fees.paidUntil" v={<span className="num" dir="ltr">{plan.expires_at ? fmtDate(plan.expires_at) : pick('admin.unlimited')}</span>} help="fees.paidUntil" />
        {plan.days_left != null ? <span className={small}>{plan.days_left >= 0 ? pick('admin.daysLeft').replace('{{n}}', String(plan.days_left)) : pick('admin.expiredDays').replace('{{n}}', String(-plan.days_left))}</span> : null}
      </div>

      {data.dues?.rows.length ? (
        <Section title="fees.due.title" help="fees.due">
          <ListView id="fee-dues" rows={data.dues.rows} cols={dueCols} rowKey={(d) => d.id} dim={(d) => d.status === 'void'}>
          {(rows) => (
          <div className="card divide-y divide-line p-0" data-testid="fees-dues">
            {rows.map((d) => (
              <div key={d.invoice_no} className="flex flex-col gap-1 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="flex min-w-0 flex-1 flex-col"><span className="num text-sm font-bold" dir="ltr">{d.invoice_no}</span><span className="num whitespace-nowrap text-xs text-muted" dir="ltr">{d.period_from ? fmtDate(d.period_from) : '—'} – {d.period_to ? fmtDate(d.period_to) : '—'}</span></span>
                  <Chip text={`fees.due.${d.status}`} tone={dueTone(d.status)} />
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-muted">{d.kind === 'late' ? pick('fees.due.late') : `${d.months} ${pick(d.months === 1 ? 'admin.month' : 'admin.months')}`}</span>
                  <span className="flex-1" />
                  <MoneyText value={d.amount} tone="ink" size="sm" />
                  {Number(d.paid) ? <span className="text-muted"><span className={small}>{pick('fees.due.paidPart')} </span><MoneyText value={d.paid} tone="muted" size="sm" /></span> : null}
                </div>
                {d.due_on && d.status !== 'paid' ? <span className={`${d.overdue ? 'font-bold text-payable' : 'text-muted'} ${small}`}>{pick(d.overdue ? 'fees.due.overdue' : 'fees.due.promised')} <span className="num" dir="ltr">{fmtDate(d.due_on)}</span></span> : null}
              </div>
            ))}
          </div>
          )}
          </ListView>
          <div className={`flex items-center justify-between rounded-2xl px-4 py-3 ${owed > 0 ? 'bg-payable-tint text-payable' : 'bg-ok-tint text-ok'}`}>
            <BiLabel text={owed > 0 ? 'fees.due.left' : 'fees.due.allPaid'} size="sm" bold tone="text-current" />
            {owed > 0 ? <span className="num text-lg font-extrabold" dir="ltr" data-testid="fees-due-left">{withCur(owed.toLocaleString('en-US'))}</span> : null}
          </div>
          <BiButton text="fees.due.invoice" icon={<Printer size={20} />} variant="secondary" full onClick={() => void openPrintable('/api/v1/plan/fee-invoice')} data-testid="fees-invoice" />
        </Section>
      ) : null}

      <PackagePicker owed={owed} onChange={(o, q) => { setOrder(o); setQuote(q); setAmount('') }} />

      <Section title="fees.payInto" help="fees.payInto">
        {rem?.billing?.bank ? (
          <div className="card divide-y divide-line p-0" data-testid="fees-bank">
            {([['fees.bank', rem.billing.bank.bank_name], ['fees.accountTitle', rem.billing.bank.account_title], ['fees.reference', rem.billing.bank.account_number], ['fees.iban', rem.billing.bank.iban], ['fees.branch', rem.billing.bank.branch]] as const).filter(([, v]) => !!v).map(([k, v]) => (
              <div key={k} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col"><span className={`text-muted ${small}`}>{pick(k === 'fees.reference' ? 'plan.pop.account' : k)}</span><span className="num truncate text-[15px] font-bold" dir="ltr">{v}</span></span>
                <button type="button" aria-label={`${pick('fees.copy')} ${v}`} onClick={() => copy({ label: k, account_name: '', number: v, note: null })} className={`tap flex h-9 items-center gap-1 rounded-full px-3 text-xs font-bold ${copied === v ? 'bg-emerald text-white' : 'border border-line text-ink'}`}>{copied === v ? <Check size={14} /> : <Copy size={14} />} {copied === v ? pick('fees.copied') : pick('fees.copy')}</button>
              </div>
            ))}
          </div>
        ) : null}
        {!data.accounts.length && !rem?.billing?.bank ? <BiLabel text="fees.noAccounts" size="sm" tone="text-muted" /> : !data.accounts.length ? null : (
          <div className="card divide-y divide-line p-0">
            {data.accounts.map((a) => (
              <div key={a.label + a.number} className="flex items-center gap-3 px-4 py-3">
                <span className="well h-10 w-10 shrink-0 bg-emerald-tint text-emerald-deep"><CreditCard size={18} /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-bold">{a.label}{a.account_name ? <span className="font-medium text-muted"> · {a.account_name}</span> : null}</span>
                  <span className="num truncate text-sm" dir="ltr">{a.number}</span>
                  {a.note ? <span className={`text-muted ${small}`}>{a.note}</span> : null}
                </span>
                <button type="button" aria-label={`${pick('fees.copy')} ${a.label}`} onClick={() => copy(a)} className={`tap flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-3 text-xs font-bold ${copied === a.number ? 'bg-emerald text-white' : 'border border-line text-ink'}`}>
                  {copied === a.number ? <Check size={16} /> : <Copy size={16} />} {copied === a.number ? pick('fees.copied') : pick('fees.copy')}
                </button>
              </div>
            ))}
          </div>
        )}
        <BiLabel text="fees.howTo" size="sm" tone="text-muted" />
        {rem ? <a href={waLink(rem)} target="_blank" rel="noopener noreferrer" className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-emerald/40 bg-emerald-tint font-bold text-emerald-deep"><MessageCircle size={18} /> {pick('fees.support')}</a> : null}
      </Section>

      <Section title="fees.reportTitle" help="fees.report">
        {sent ? <BiAlert text="fees.sent" kind="success" /> : null}
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className={quote ? 'grid grid-cols-1' : 'grid grid-cols-2 gap-2'}>
            <BiInput label="fees.amount" type="number" inputMode="numeric" min={1} value={amt} onChange={(e) => setAmount(e.target.value)} required className="num" help={<Help term="fees.amount" size="sm" />} />
            {quote ? null : <BiInput label="fees.months" type="number" inputMode="numeric" min={1} max={60} value={months} onChange={(e) => setMonths(e.target.value)} className="num" help={<Help term="fees.months" size="sm" />} />}
          </div>
          <div>
            <span className="mb-1.5 flex items-center gap-1"><BiLabel text="fees.method" size="md" tone="text-muted" /><Help term="fees.method" size="sm" /></span>
            <div className="pills flex flex-wrap gap-1.5">
              {(data.accounts.length ? data.accounts.map((a) => a.label) : ['Cash']).map((m) => (
                <button key={m} type="button" aria-pressed={chosen === m} onClick={() => setMethod(m)} className={`tap h-10 rounded-full border-2 px-3.5 text-sm font-bold ${chosen === m ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`}>{m}</button>
              ))}
            </div>
          </div>
          <BiInput label="fees.reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} dir="ltr" help={<Help term="fees.reference" size="sm" />} />
          <BiInput label="fees.paidOn" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} dir="ltr" help={<Help term="fees.paidOn" size="sm" />} />
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => file.current?.click()} disabled={uploading} className={`tap flex min-h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 font-bold ${proof ? 'border-emerald bg-emerald-tint text-emerald-deep' : 'border-line bg-surface text-ink'} disabled:opacity-60`}>
              {proof ? <Check size={20} /> : <Camera size={20} />} {uploading ? '…' : pick(proof ? 'fees.proofDone' : 'fees.proof')}
            </button>
            <Help term="fees.proof" size="sm" />
          </div>
          <input ref={file} type="file" accept="image/*,application/pdf" className="hidden" data-testid="fee-proof" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setUploading(true); try { setProof(await uploadFile(f, 'fee')) } finally { setUploading(false) } }} />
          <ErrorText error={report.error} />
          <BiButton type="submit" text="fees.send" icon={<Send size={20} />} full loading={report.isPending} disabled={!Number(amt) || !chosen} />
        </form>
      </Section>

      <div ref={keyBox} className={wantKey ? 'rounded-3xl p-3 ring-2 ring-emerald' : undefined}>
      <Section title="fees.code" help="fees.code">
        <BiLabel text="fees.codeHint" size="sm" tone="text-muted" />
        {redeemed ? <BiAlert text={{ en: pick('fees.redeemed').replace('{{date}}', redeemed), ur: pick('fees.redeemed').replace('{{date}}', redeemed), roman: pick('fees.redeemed').replace('{{date}}', redeemed) }} kind="success" /> : null}
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <BiInput label="fees.codePaste" value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" className="num" data-testid="renewal-code" help={<Help term="fees.codePaste" size="sm" />} />
          <BiButton text="fees.redeem" icon={<KeyRound size={18} />} variant="secondary" disabled={code.trim().length < 10} loading={redeem.isPending} onClick={async () => { const r = await redeem.mutateAsync({ code: code.trim() }); setRedeemed(r.until ? fmtDate(r.until) : '—'); setCode(''); refetch(); void refetchRem(); void refreshBar('open') }} />
        </div>
        <ErrorText error={redeem.error} />
      </Section>
      </div>

      <Section title="fees.backup" help="fees.backup">
        <BiLabel text="fees.backupHint" size="sm" tone="text-muted" />
        <BiButton text="fees.backup" icon={<Download size={20} />} variant="secondary" full loading={backing} onClick={async () => { setBacking(true); try { await backupNow() } finally { setBacking(false) } }} data-testid="fees-backup" />
      </Section>

      {data.payments.length ? (
        <Section title="fees.history" help="fees.history">
          <ListView id="fee-payments" rows={data.payments} cols={payCols} rowKey={(p) => p.id} dim={(p) => p.status === 'void'} actions={(p) => <><FeeReceipt id={p.id} no={p.status === 'approved' ? p.receipt_no : null} />{changeBtns(p)}</>}>
          {(rows) => (
          <div className="card divide-y divide-line p-0">
            {rows.map((p) => (
              <div key={p.id} className="flex flex-col gap-1 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm font-semibold">{p.method}{p.reference ? <span className="text-muted" dir="ltr"> · {p.reference}</span> : null}</span>
                  <MoneyText value={p.amount} tone="ink" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-muted ${small}`}><span dir="ltr">{fmtDate(p.created_at)}</span> · {monthsWord(pick, p.months || 1)}</span>
                  <Chip text={`fees.status.${p.status}`} tone={p.status === 'approved' ? 'ok' : p.status === 'pending' ? 'warn' : 'bad'} />
                  <FeeReceipt id={p.id} no={p.status === 'approved' ? p.receipt_no : null} />
                </div>
                {p.period_from && p.period_to && p.status === 'approved' ? <span className={`text-emerald-deep ${small}`} data-testid="fee-period">{pick('fees.periodSpan').replace('{{a}}', fmtDate(p.period_from)).replace('{{b}}', fmtDate(p.period_to))}</span> : null}
                {p.status === 'void' && p.void_reason ? <span className={`text-muted ${small}`}>{p.void_reason}</span> : null}
                {p.status === 'pending' ? <div className="flex gap-2">{changeBtns(p)}</div> : null}
                {Number(p.to_dues ?? 0) > 0 ? <span className={`text-muted ${small}`}>{pick('fees.due.toDues')} <span className="num" dir="ltr">{withCur(Number(p.to_dues).toLocaleString('en-US'))}</span></span> : null}
                {p.decision_note ? <span className="text-sm text-payable">{p.decision_note}</span> : null}
              </div>
            ))}
          </div>
          )}
          </ListView>
        </Section>
      ) : null}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="fees.changeTitle">
        {editing ? <ChangePayment key={editing.id} fee={editing} owed={owed} methods={data.accounts.map((a) => a.label)} onDone={() => { setEditing(null); refetch(); void refetchRem(); void refreshBar('open') }} /> : null}
      </Sheet>
    </div>
  )
}

/** ADR-205: the shop changes a payment it reported, before the provider checked it — another
 *  package or number of months (the server prices it again), the amount, how and when it paid. */
function ChangePayment({ fee, owed, methods, onDone }: { fee: Fee; owed: number; methods: string[]; onDone: () => void }) {
  const { ur, cls } = useLang()
  const save = useDocMutation<Record<string, unknown>, Fee>('PUT', () => `/api/v1/fees/${fee.id}`)
  const [order, setOrder] = useState<OrderIn | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState(fee.method)
  const [reference, setReference] = useState(fee.reference ?? '')
  const [paidOn, setPaidOn] = useState(fee.paid_on ?? '')
  // the order as the server kept it: its extra modules and the add-ons of its lines
  const kept = fee.order as (OrderIn & { extras?: string[]; lines?: { kind: string; key: string }[] }) | null | undefined
  const start: OrderIn | null = kept ? { plan: kept.plan, modules: kept.extras ?? [], addons: (kept.lines ?? []).filter((l) => l.kind === 'addon').map((l) => Number(l.key)), months: kept.months } : null
  const amt = amount !== '' ? amount : quote ? String(owed + Number(quote.total)) : String(Number(fee.amount))
  const options = methods.length ? methods : [fee.method]
  return (
    <div className="flex flex-col gap-3" data-testid="fee-change-sheet">
      <BiLabel text="fees.changeHint" size="sm" tone="text-muted" />
      <PackagePicker owed={owed} initial={start} onChange={(o, q) => { setOrder(o); setQuote(q); setAmount('') }} />
      <BiInput label="fees.amount" type="number" inputMode="numeric" min={1} value={amt} onChange={(e) => setAmount(e.target.value)} className="num" help={<Help term="fees.amount" size="sm" />} data-testid="fee-change-amount" />
      <div className="pills flex flex-wrap gap-1.5">
        {options.map((m) => <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={`tap h-10 rounded-full border-2 px-3.5 font-bold ${method === m ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`}>{m}</button>)}
      </div>
      <BiInput label="fees.reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} dir="ltr" help={<Help term="fees.reference" size="sm" />} />
      <BiInput label="fees.paidOn" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} dir="ltr" help={<Help term="fees.paidOn" size="sm" />} />
      <ErrorText error={save.error} />
      <BiButton text="common.save" full disabled={!Number(amt)} loading={save.isPending} onClick={async () => { await save.mutateAsync({ amount: Number(amt), method, reference: reference || null, paid_on: paidOn || null, ...(order && quote ? { order } : {}) }); onDone() }} data-testid="fee-change-save" />
    </div>
  )
}
