/** Udhaar khata: the two totals ("I will get" / "I have to give") are also the filters, then the
 *  people with a balance, and two big buttons for money received / paid. `?f=get|give` preselects. */

import DownloadButton from '@/components/DownloadButton'
import Say from '@/components/Say'
import { ArrowDown, ArrowUp, BellRing, Plus, Scale } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import PartyPicker from '@/components/PartyPicker'
import { BtnText, Empty, Loading, PageHeader, SearchBox, Sheet } from '@/components/ui'
import ListView from '@/components/ListView'
import { PartyActs, usePartyCols } from '@/features/parties/partyTable'
import PartyForm from '@/features/parties/PartyForm'
import PaymentForm from '@/features/payments/PaymentForm'
import { useModules } from '@/lib/modules'
import { useGet, useParties } from '@/lib/queries'
import type { Party } from '@/lib/types'
import WaShare from '@/components/WaShare'

type Filter = 'all' | 'get' | 'give'
const n = (v: string | number | null | undefined) => Math.abs(Number(v ?? 0)).toLocaleString('en-US', { maximumFractionDigits: 0 })

export default function KhataPage() {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const has = useModules()
  // owner brief 2026-11-10 (ADR-058): lena / dena by phone, customer, dealer, technician
  const canBalances = useAuth((s) => s.me?.user.role === 'owner' || s.me?.user.role === 'manager')
  const [params, setParams] = useSearchParams()
  const f = (params.get('f') as Filter) || 'all'
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [paying, setPaying] = useState<'in' | 'out' | null>(null)
  const [who, setWho] = useState<Party | null>(null)
  const { data: dash } = useGet<{ receivable: string; payable: string }>(['dashboard'], '/api/v1/reports/dashboard')
  const { data, isLoading } = useParties({ q: q || undefined, with_balance: q ? undefined : true })
  const rows = (data ?? []).filter((p) => {
    const b = Number(p.balance)
    return f === 'all' || (f === 'get' ? b > 0 : b < 0)
  })
  const getCount = (data ?? []).filter((p) => Number(p.balance) > 0).length
  const giveCount = (data ?? []).filter((p) => Number(p.balance) < 0).length
  const setF = (x: Filter) => setParams(x === 'all' ? {} : { f: x }, { replace: true })
  const cols = usePartyCols()
  const small = ur ? cls('sm') : 'text-xs font-semibold'

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="counter.khataTitle"
        help={<Help term="khata" />}
        right={
          // five buttons do not fit one row on a 320 px phone: they wrap (found 2026-11-19)
          <div className="flex flex-wrap justify-end gap-2">
            {canBalances ? <button type="button" aria-label={pick('bal.title')} onClick={() => nav('/balances')} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-line bg-surface px-1.5 py-1 text-ink" data-testid="khata-balances">
              <Scale size={20} strokeWidth={1.75} />
              <BtnText k="bal.short" />
            </button> : null}
            <DownloadButton path="/api/v1/exports/khata" name="udhaar-khata" />
            {has('notifications') ? <button type="button" aria-label={pick('remind.title')} onClick={() => nav('/khata/reminders')} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-line bg-surface px-1.5 py-1 text-ink">
              <BellRing size={20} strokeWidth={1.75} />
              <BtnText k="remind.short" />
            </button> : null}
            <button type="button" onClick={() => setAdding(true)} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-ink px-2 py-1 text-ground">
              <Plus size={20} strokeWidth={2.2} />
              <BtnText k="counter.newPerson" />
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2.5">
        <div className="relative">
          <button type="button" aria-pressed={f === 'get'} onClick={() => setF(f === 'get' ? 'all' : 'get')} className={`tap flex w-full flex-col rounded-3xl border-[3px] bg-khata px-4 py-3 text-start text-khata-fg ${f === 'get' ? 'border-khata-fg' : 'border-transparent'}`}>
            <BiLabel text="counter.toGet" size="sm" bold tone="text-current" />
            <span className="num text-2xl" dir="ltr">{n(dash?.receivable)}</span>
            {!q ? <span className={small}><span className="num">{getCount}</span> {pick('counter.people')}</span> : null}
          </button>
          <span className="absolute end-2 top-2 text-khata-fg [&_button]:text-current"><Help term="counter.glance.toGet" size="sm" /></span>
        </div>
        <div className="relative">
          <button type="button" aria-pressed={f === 'give'} onClick={() => setF(f === 'give' ? 'all' : 'give')} className={`tap flex w-full flex-col rounded-3xl border-[3px] bg-expense px-4 py-3 text-start text-expense-fg ${f === 'give' ? 'border-expense-fg' : 'border-transparent'}`}>
            <BiLabel text="counter.toGive" size="sm" bold tone="text-current" />
            <span className="num text-2xl" dir="ltr">{n(dash?.payable)}</span>
            {!q ? <span className={small}><span className="num">{giveCount}</span> {pick('counter.people')}</span> : null}
          </button>
          <span className="absolute end-2 top-2 text-expense-fg [&_button]:text-current"><Help term="counter.glance.toGive" size="sm" /></span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1"><SearchBox value={q} onChange={setQ} placeholder="party.searchPlaceholder" /></div>
        <Help term="common.search" size="sm" />
      </div>

      {isLoading ? <Loading /> : !rows.length ? <Empty text="counter.nobody" /> : (
        <ListView id="khata" rows={rows} cols={cols} rowKey={(p) => p.id} onOpen={(p) => nav(`/parties/${p.id}`)} actions={(p) => <PartyActs p={p} onPay={(x, way) => { setWho(x); setPaying(way) }} />}>
        <div className="card divide-y divide-line p-0">
          {rows.map((p) => {
            const b = Number(p.balance)
            const tone = b > 0 ? 'text-receivable' : b < 0 ? 'text-payable' : 'text-muted'
            return (
              <div key={p.id} className="flex items-center">
              <button type="button" onClick={() => nav(`/parties/${p.id}`)} className="tap flex min-w-0 flex-1 items-center gap-2.5 px-3 py-3 lg:gap-3 lg:px-4 text-start">
                <span className={`well h-10 w-10 shrink-0 lg:h-11 lg:w-11 rounded-full text-base font-extrabold ${b > 0 ? 'bg-khata text-khata-fg' : b < 0 ? 'bg-expense text-expense-fg' : 'bg-ground text-muted'}`}>{p.name.slice(0, 1).toUpperCase()}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2 text-[15px] font-bold lg:truncate">{p.name}</span>
                  <span className="text-xs text-muted" dir="ltr">{p.phone}</span>
                </span>
                {b !== 0 ? (
                  <span className="flex max-w-[104px] shrink-0 flex-col items-end text-end leading-tight lg:max-w-none">
                    <span className={`num text-lg ${tone}`} dir="ltr">{n(b)}</span>
                    <span className={`${tone} ${small}`}>{pick(b > 0 ? 'counter.owesMe' : 'counter.iOwe')}</span>
                  </span>
                ) : null}
              </button>
              {/* ADR-180: the reminder of what is left, or what the shop owes, ready to send */}
              {b !== 0 ? <WaShare kind="party" id={p.id} look="row" className="me-3" /> : null}
              </div>
            )
          })}
        </div>
        </ListView>
      )}

      <div className="sticky bottom-24 grid grid-cols-2 gap-2.5 lg:bottom-4">
        <button type="button" onClick={() => { setWho(null); setPaying('in') }} className="tap flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl bg-emerald px-2 py-1.5 text-center text-white shadow-cta">
          <span className="flex items-center gap-2"><ArrowDown size={20} strokeWidth={2.2} /><span className={ur ? cls('md') : 'text-sm font-bold leading-tight lg:text-base'}>{pick('counter.gotMoney')}</span></span>
          <Say k="say.gotShort" className="opacity-90" />
        </button>
        <button type="button" onClick={() => { setWho(null); setPaying('out') }} className="tap flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-line bg-surface px-2 py-1.5 text-center text-ink">
          <span className="flex items-center gap-2"><ArrowUp size={20} strokeWidth={2.2} className="text-payable" /><span className={ur ? cls('md') : 'text-sm font-bold leading-tight lg:text-base'}>{pick('counter.gaveMoney')}</span></span>
          <Say k="say.gaveShort" className="text-muted" />
        </button>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="counter.newPerson">
        <PartyForm onDone={(p) => { setAdding(false); nav(`/parties/${p.id}`) }} />
      </Sheet>
      <Sheet open={paying !== null} onClose={() => setPaying(null)} title={paying === 'out' ? 'counter.gaveMoney' : 'counter.gotMoney'}>
        {paying ? (
          <div className="flex flex-col gap-3">
            <PartyPicker value={who} onChange={setWho} label="party.name" />
            {who ? <PaymentForm key={who.id} party={who} direction={paying} onDone={() => setPaying(null)} /> : null}
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
