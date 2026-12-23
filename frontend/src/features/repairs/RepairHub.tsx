/** Repairs, in one place (shopkeepers 2026-12-16, ADR-181). Two ways to start — a customer's unit, or
 *  one from the shop's own stock — and five tabs: the repairs (where each unit is), customers, who
 *  repairs (labs and the shop's own people), len-den with how it was paid, and statistics.
 *  Every figure is the server's (`/repairs/board`, `/customers`, `/staff`, `/labs`, `/money`,
 *  `/stats`) and a filter asks the server; money is taken and paid with the live `PaymentForm`. */

import { ArrowDown, ArrowUp, BarChart3, Boxes, FlaskConical, HandCoins, Phone, Plus, Receipt, User, Users, Wrench, X, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BiButton, BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Bars from '@/components/charts/Bars'
import DownloadButton from '@/components/DownloadButton'
import Help from '@/components/Help'
import ListView, { amt, RowBtn, type Col } from '@/components/ListView'
import { Masked } from '@/components/PrivacyLock'
import { Empty, fmtDate, Loading, PageHeader, Pending, SearchBox, Sheet } from '@/components/ui'
import WaShare, { WaTap } from '@/components/WaShare'
import { RepairFigures, type Repairs } from '@/features/audit/RepairsAuditPage'
import PeriodPicker, { periodOf, periodQuery, type Period } from '@/features/counter/PeriodPicker'
import BillActions from '@/features/more/BillActions'
import PartyForm from '@/features/parties/PartyForm'
import { useCan } from '@/lib/auth'
import { withCur } from '@/lib/format'
import { useTrade } from '@/lib/modules'
import { useGet, useInvalidate } from '@/lib/queries'
import type { Party } from '@/lib/types'
import { openWa } from '@/lib/wa'
import { LabCards, type Lab } from './RepairLabs'
import { PaySheet, useRepairRights, type Pay } from './RepairPay'
import { StageChip, TYPE_ICON } from './StageChip'

type M = string
type View = 'open' | 'shop' | 'lab' | 'ready' | 'late' | 'done' | 'unfixed' | 'all'
type Side = '' | 'customer' | 'own'
export interface BoardRow {
  id: string; no: string; side: 'customer' | 'own'; party_id: string | null; party_name: string | null; party_phone: string | null
  device_type: string | null; device_desc: string; imei: string | null; fault_codes: string[]; fault_text: string | null; status: string
  taken_on: string; days: number; promised_at: string | null; overdue: boolean; technician_name: string | null
  lab_name: string | null; at_lab: boolean; lab_days: number | null; lab_late: boolean; bill: M; estimated: boolean; paid: M; due: M
}
export interface Board { counts: Record<View, number>; sides: { customer: number; own: number }; total: number; rows: BoardRow[] }
interface Fault { code: string; en: string; ur: string }
interface Cust { party_id: string; name: string; phone: string | null; jobs: number; open: number; ready: number; billed: M; due: M; balance: M; last_on: string; last_device: string }
interface Staff { people: { id: string; name: string; role: string | null; jobs: number; open: number; ready: number; late: number; done: number; not_fixed: number }[]; nobody: number }
interface Owed { side: 'customer' | 'lab'; party_id: string; party_name: string; party_phone: string | null; job_id: string; no: string | null; device_desc: string | null; date: string | null; total: M; paid: M; left: M }
interface Entry { at: string; kind: string; side: 'in' | 'out'; amount: M; undone: boolean; party_id: string | null; party_name: string | null; job_id: string | null; no: string | null; device_desc: string | null; method: string; bank: string | null; reference: string | null; account: string | null }
interface Money { to_get: M; to_give: M | null; came_in: M; went_out: M | null; methods: { method: string; in: M; out: M }[]; owed: Owed[]; entries: Entry[] }
interface Stats extends Repairs { sides: { customer: number; own: number }; kinds: { kind: string; count: number }[]; customers: { party_id: string; name: string; count: number }[]; technicians: { user_id: string; name: string; jobs: number }[] }

const n = (v: M | number | null | undefined) => Math.abs(Number(v ?? 0)).toLocaleString('en-US', { maximumFractionDigits: 0 })
export const useFaultName = () => {
  const { ur } = useLang()
  const { data } = useGet<Fault[]>(['faults'], '/api/v1/repairs/fault-codes')
  return (c: string) => { const x = data?.find((y) => y.code === c); return x ? (ur ? x.ur : x.en) : c }
}
const useSmall = () => { const { ur, cls } = useLang(); return ur ? cls('sm') : 'text-xs font-semibold' }
const TABS = [
  { key: 'jobs', Icon: Wrench }, { key: 'customers', Icon: User }, { key: 'labs', Icon: Users }, { key: 'money', Icon: HandCoins }, { key: 'stats', Icon: BarChart3 },
] as const
type Tab = (typeof TABS)[number]['key']

export function RepairsPage() {
  const nav = useNavigate()
  const { pick, ur, cls } = useLang()
  const [params, setParams] = useSearchParams()
  const trade = useTrade()
  const may = useRepairRights()
  const tab = (TABS.find((t) => t.key === params.get('tab'))?.key ?? 'jobs') as Tab
  const shown = TABS.filter((t) => t.key === 'customers' || t.key === 'money' ? may.money || may.moneyLocked : t.key === 'stats' ? may.stats || may.statsLocked : true)
  const go = (t: Tab, more: Record<string, string> = {}) => setParams({ ...(t === 'jobs' ? {} : { tab: t }), ...more }, { replace: true })
  const masked = (tab === 'stats' && may.statsLocked) || ((tab === 'money' || tab === 'customers') && may.moneyLocked)
  const start = (side: 'customer' | 'own', Icon: LucideIcon) => (
    <button type="button" onClick={() => nav(`/repairs/new?for=${side}`)} className={`tap flex min-h-[88px] flex-1 flex-col items-start gap-2 rounded-3xl px-3 py-3 text-start sm:flex-row sm:items-center sm:gap-3 sm:px-4 ${side === 'customer' ? 'bg-repair text-repair-fg' : 'border border-line bg-surface text-ink'}`} data-testid={`repair-start-${side}`}>
      <span className={`well h-11 w-11 shrink-0 ${side === 'customer' ? 'bg-surface text-ink' : 'bg-repair-soft text-repair-icon'}`}><Icon size={20} /></span>
      <span className="flex min-w-0 flex-col">
        <span className={ur ? `${cls('md')} font-bold` : 'text-base font-extrabold leading-tight'}>{pick(`rhub.start.${side}`)}</span>
        <span className={`opacity-80 ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick(`rhub.start.${side}Hint`)}</span>
      </span>
    </button>
  )
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="repair.title" help={<Help term="repair.page" />} />
      {may.role === 'technician' || tab !== 'jobs' ? null : (
        <div className="flex gap-2">
          {start('customer', User)}
          {trade.devices ? start('own', Boxes) : null}
        </div>
      )}
      <nav className="pills pill-tabs flex flex-wrap gap-1.5" aria-label={pick('repair.title')} data-testid="repair-tabs">
        {shown.map(({ key, Icon }) => (
          <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)} className={`tap inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl px-3 font-bold sm:px-3.5 ${tab === key ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`} data-testid={`repair-tab-${key}`}>
            <Icon size={16} />{pick(`rhub.tab.${key}`)}
          </button>
        ))}
        <span className="self-center"><Help term="repair.tabs" size="sm" /></span>
      </nav>
      {masked ? <Masked label={`rhub.tab.${tab}`} />
        : tab === 'customers' ? <CustomersTab onJobs={(id, name) => go('jobs', { party: id, who: name, view: 'all' })} />
        : tab === 'labs' ? <PeopleTab onJobs={(id, name) => go('jobs', { tech: id, who: name })} manager={may.manager} canPay={may.money} />
        : tab === 'money' ? <MoneyTab />
        : tab === 'stats' ? <StatsTab />
        : <JobsTab manager={may.manager} key={params.toString()} />}
    </div>
  )
}

/* ------------------------------------------------------------------------------------ the repairs */

const TILES: { view: View; tone: string }[] = [
  { view: 'open', tone: '' }, { view: 'shop', tone: '' }, { view: 'lab', tone: '' }, { view: 'ready', tone: 'text-in' }, { view: 'late', tone: 'text-payable' }, { view: 'done', tone: '' },
]
const MORE: View[] = ['unfixed', 'all']

function JobsTab({ manager }: { manager: boolean }) {
  const { pick, ur, cls } = useLang()
  const small = useSmall()
  const trade = useTrade()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<View>(() => (params.get('view') as View) || 'open')
  const [side, setSide] = useState<Side>('')
  const [q, setQ] = useState('')
  const party = params.get('party'), tech = params.get('tech'), who = params.get('who')
  const query = new URLSearchParams({ view })
  if (side) query.set('side', side)
  if (q.trim()) query.set('q', q.trim())
  if (party) query.set('party_id', party)
  if (tech) query.set('technician_id', tech)
  const { data, error, refetch } = useGet<Board>(['repairs', 'board', query.toString()], `/api/v1/repairs/board?${query}`)
  const nav = useNavigate()
  const fault = useFaultName()
  const cols: Col<BoardRow>[] = [
    { key: 'device', label: 'lv.c.device', get: (j) => j.device_desc },
    { key: 'person', label: 'lv.c.whose', get: (j) => j.party_name ?? pick('rhub.side.own') },
    { key: 'no', label: 'lv.c.number', get: (j) => j.no, ltr: true },
    { key: 'date', label: 'lv.c.cameOn', get: (j) => j.taken_on, date: true },
    { key: 'fault', label: 'lv.c.fault', get: (j) => [...j.fault_codes.map(fault), j.fault_text].filter(Boolean).join(', ') },
    { key: 'status', label: 'lv.c.status', get: (j) => j.status, cell: (j) => <StageChip status={j.status} overdue={j.overdue} /> },
    { key: 'where', label: 'lv.c.where', get: (j) => (isOpen(j) ? whereOf(j, pick) : null) },
    { key: 'bill', label: 'lv.c.total', get: (j) => amt(j.bill), money: true, cell: (j) => (Number(j.bill) ? `${j.estimated ? '≈ ' : ''}${n(j.bill)}` : null) },
    { key: 'paid', label: 'lv.c.paid', get: (j) => amt(j.paid), money: true },
    { key: 'due', label: 'lv.c.left', get: (j) => amt(j.due), money: 'get' },
    { key: 'promised', label: 'lv.c.promised', get: (j) => j.promised_at, date: true },
    { key: 'days', label: 'lv.c.days', get: (j) => j.days, num: true, off: true },
    { key: 'phone', label: 'lv.c.phone', get: (j) => j.party_phone, ltr: true, off: true },
    { key: 'imei', label: 'lv.c.imei', get: (j) => j.imei, ltr: true, off: true },
  ]
  const chip = (on: boolean) => `tap inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[13px]'}`
  return (
    <>
      {who ? (
        <div className="flex items-center gap-2 rounded-2xl bg-repair px-4 py-2 text-repair-fg" data-testid="repair-who">
          <User size={18} /><span className="min-w-0 flex-1 truncate font-bold">{who}</span>
          <button type="button" aria-label={pick('common.all')} onClick={() => setParams({}, { replace: true })} className="tap inline-flex h-9 items-center gap-1 rounded-xl bg-surface px-2.5 text-ink"><X size={16} /><span className={small}>{pick('common.all')}</span></button>
        </div>
      ) : null}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" data-testid="repair-tiles">
        {TILES.map(({ view: v, tone }) => {
          const c = data?.counts[v] ?? 0
          return (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`tap flex flex-col rounded-3xl border-2 px-3 py-2.5 text-start ${view === v ? 'border-ink bg-ink text-ground' : 'border-transparent bg-surface text-ink shadow-sm'}`} data-testid={`repair-view-${v}`}>
              <span className={`num text-2xl ${view !== v && c ? tone : ''}`}>{c}</span>
              <span className={`leading-tight ${view === v ? 'opacity-90' : 'text-muted'} ${small}`}>{pick(`rhub.view.${v}`)}</span>
            </button>
          )
        })}
      </div>
      <div className="pills flex flex-wrap items-center gap-1.5">
        {MORE.map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={chip(view === v)} data-testid={`repair-view-${v}`}>{pick(`rhub.view.${v}`)}<span className="num opacity-75">{data?.counts[v] ?? 0}</span></button>)}
        <Help term="repair.view" size="sm" />
      </div>
      {trade.devices && !party ? (
        <BiSegmented<'all' | 'customer' | 'own'> value={side || 'all'} onChange={(v) => setSide(v === 'all' ? '' : v)} options={[{ value: 'all', text: 'rhub.side.all' }, { value: 'customer', text: 'rhub.side.customer' }, { value: 'own', text: 'rhub.side.own' }]} />
      ) : null}
      <div className="flex items-center gap-1"><div className="min-w-0 flex-1"><SearchBox value={q} onChange={setQ} placeholder="rhub.search" /></div><Help term="common.search" size="sm" /></div>
      {!data ? <Pending error={error} retry={refetch} /> : !data.rows.length ? <Empty text={q ? 'rhub.noMatch' : `rhub.none.${view}`} /> : (
        <div className="flex flex-col gap-2" data-testid="repair-list">
          {view === 'ready' ? <BiLabel text="counter.readyCall" size="sm" bold tone="text-emerald-deep" /> : null}
          <ListView
            id="repairs"
            rows={data.rows}
            cols={cols}
            rowKey={(j) => j.id}
            onOpen={(j) => nav(`/repairs/${j.id}`)}
            actions={(j) => (
              <>
                {j.side === 'customer' ? <WaShare kind="repair" id={j.id} look="row" /> : null}
                {manager && isOpen(j) ? <BillActions kind="repair" id={j.id} no={j.no} canDelete /> : null}
              </>
            )}
          >
            {(sorted) => sorted.map((j) => <JobRow key={j.id} j={j} manager={manager} />)}
          </ListView>
          {data.total > data.rows.length ? <span className={`text-center text-muted ${small}`}>{pick('rhub.more').replace('{{n}}', String(data.total - data.rows.length))}</span> : null}
        </div>
      )}
    </>
  )
}

const isOpen = (j: BoardRow) => !['delivered', 'returned_unrepaired', 'unclaimed', 'cancelled'].includes(j.status)
/** where the unit is: at a lab (and how long), with one of the shop's people, or with nobody yet */
const whereOf = (j: BoardRow, pick: (k: string) => string) => (j.at_lab
  ? `${j.lab_name} · ${j.lab_days ? pick('rhub.daysThere').replace('{{n}}', String(j.lab_days)) : pick('rhub.today')}`
  : j.technician_name ?? (j.lab_name ? `${j.lab_name} · ${pick('rhub.wasThere')}` : pick('rhub.nobody')))

/** one repair: what it is, whose, what is wrong, where it is now and the money */
export function JobRow({ j, manager }: { j: BoardRow; manager?: boolean }) {
  const { pick, ur, cls } = useLang()
  const small = useSmall()
  const fault = useFaultName()
  const Icon = TYPE_ICON[j.device_type ?? ''] ?? Wrench
  const open = isOpen(j)
  const faults = [...j.fault_codes.map(fault), j.fault_text].filter(Boolean).join(', ')
  const where = whereOf(j, pick)
  return (
    <div className="card flex items-stretch gap-1 p-0" data-testid={`repair-row-${j.no}`}>
      <Link to={`/repairs/${j.id}`} className="tap flex min-w-0 flex-1 items-start gap-3 px-4 py-3">
        <span className={`well h-11 w-11 shrink-0 ${j.side === 'own' ? 'bg-ground text-ink' : 'bg-repair-soft text-repair-icon'}`}><Icon size={20} /></span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="break-words text-[15px] font-extrabold leading-tight" dir="auto">{j.device_desc}</span>
          <span className={small}><span className={j.side === 'own' ? 'text-muted' : 'text-ink'}>{j.party_name ?? pick('rhub.side.own')}</span><span className="text-muted"> · <span dir="ltr">{j.no}</span> · <span dir="ltr">{fmtDate(j.taken_on)}</span></span></span>
          {faults ? <span className={`text-muted ${ur ? cls('sm') : 'text-xs'}`}>{faults}</span> : null}
          {open && (j.status !== 'repaired' || j.technician_name || j.lab_name) ? <span className={`flex items-center gap-1 ${j.lab_late ? 'text-payable' : 'text-repair-fg'} ${small}`}>{j.at_lab ? <FlaskConical size={14} /> : <Wrench size={14} />}<span className="truncate">{where}</span></span> : null}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <StageChip status={j.status} overdue={j.overdue} />
          <span className="num text-sm" dir="ltr">{j.estimated && Number(j.bill) ? '≈ ' : ''}{Number(j.bill) ? n(j.bill) : '—'}</span>
          {Number(j.due) > 0 ? <span className={`text-get ${small}`}>{pick('rhub.left')} <span className="num" dir="ltr">{n(j.due)}</span></span> : null}
        </span>
      </Link>
      {manager && open ? <span className="flex items-center pe-2"><BillActions kind="repair" id={j.id} no={j.no} canDelete /></span> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------------------- customers */

function CustomersTab({ onJobs }: { onJobs: (id: string, name: string) => void }) {
  const { pick } = useLang()
  const small = useSmall()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Cust | null>(null)
  const cols: Col<Cust>[] = [
    { key: 'name', label: 'lv.c.name', get: (c) => c.name },
    { key: 'phone', label: 'lv.c.phone', get: (c) => c.phone, ltr: true },
    { key: 'jobs', label: 'rhub.repairsN', get: (c) => c.jobs, num: true },
    { key: 'open', label: 'lv.c.hereNow', get: (c) => c.open, num: true },
    { key: 'billed', label: 'rhub.billed', get: (c) => amt(c.billed), money: true },
    { key: 'due', label: 'rhub.leftRepairs', get: (c) => amt(c.due), money: 'get' },
    { key: 'last', label: 'lv.c.lastDevice', get: (c) => c.last_device },
    { key: 'on', label: 'lv.c.lastOn', get: (c) => c.last_on, date: true },
  ]
  const { data, error, refetch } = useGet<Cust[]>(['repairs', 'customers', q], `/api/v1/repairs/customers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  return (
    <>
      <div className="flex items-center gap-1"><div className="min-w-0 flex-1"><SearchBox value={q} onChange={setQ} placeholder="party.searchPlaceholder" /></div><Help term="repair.customers" size="sm" /></div>
      {!data ? <Pending error={error} retry={refetch} /> : !data.length ? <Empty text="rhub.noCustomers" /> : (
        <ListView
          id="repair-customers"
          rows={data}
          cols={cols}
          rowKey={(c) => c.party_id}
          onOpen={setOpen}
          actions={(c) => (
            <>
              <RowBtn Icon={Plus} label="rhub.another" solid onClick={() => nav(`/repairs/new?for=customer&party=${c.party_id}`)} />
              <RowBtn Icon={Receipt} label="rhub.khata" onClick={() => nav(`/parties/${c.party_id}`)} />
              <WaShare kind="party" id={c.party_id} look="row" />
            </>
          )}
        >
        {(sorted) => (
        <div className="card divide-y divide-line p-0" data-testid="repair-customers">
          {sorted.map((c) => (
            <button key={c.party_id} type="button" onClick={() => setOpen(c)} className="tap flex w-full items-center gap-3 px-4 py-3 text-start">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-extrabold">{c.name}</span>
                <span className={`truncate text-muted ${small}`}>{pick('rhub.nRepairs').replace('{{n}}', String(c.jobs))} · {c.last_device} · <span dir="ltr">{fmtDate(c.last_on)}</span></span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5">
                {c.open ? <span className={`rounded-full bg-repair px-2.5 py-0.5 text-repair-fg ${small}`}>{pick('rhub.nHere').replace('{{n}}', String(c.open))}</span> : null}
                {Number(c.due) > 0 ? <span className={`text-get ${small}`}>{pick('rhub.left')} <span className="num text-sm" dir="ltr">{n(c.due)}</span></span> : null}
              </span>
            </button>
          ))}
        </div>
        )}
        </ListView>
      )}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? { en: open.name, ur: open.name, roman: open.name } : 'rhub.tab.customers'}>
        {open ? <CustomerSheet c={open} onJobs={() => onJobs(open.party_id, open.name)} onKhata={() => nav(`/parties/${open.party_id}`)} onNew={() => nav(`/repairs/new?for=customer&party=${open.party_id}`)} /> : null}
      </Sheet>
    </>
  )
}

function CustomerSheet({ c, onJobs, onKhata, onNew }: { c: Cust; onJobs: () => void; onKhata: () => void; onNew: () => void }) {
  const { data } = useGet<Board>(['repairs', 'board', 'party', c.party_id], `/api/v1/repairs/board?view=all&party_id=${c.party_id}&limit=20`)
  return (
    <div className="flex flex-col gap-3" data-testid="repair-customer">
      <div className="grid grid-cols-3 gap-2">
        <Fig k="rhub.repairsN" v={String(c.jobs)} />
        <Fig k="rhub.billed" v={n(c.billed)} />
        <Fig k="rhub.leftRepairs" v={n(c.due)} tone={Number(c.due) > 0 ? 'text-get' : ''} />
      </div>
      {!data ? <Loading /> : data.rows.map((j) => <JobRow key={j.id} j={j} />)}
      <div className="grid grid-cols-2 gap-2">
        <BiButton text="rhub.another" icon={<Plus size={18} />} size="md" onClick={onNew} />
        <BiButton text="rhub.khata" icon={<Receipt size={18} />} size="md" variant="secondary" onClick={onKhata} />
      </div>
      {data && data.total > data.rows.length ? <BiButton text="rhub.allHis" size="md" variant="ghost" full onClick={onJobs} /> : null}
      <WaShare kind="party" id={c.party_id} />
    </div>
  )
}

function Fig({ k, v, tone = '', help }: { k: string; v: ReactNode; tone?: string; help?: string }) {
  const { pick } = useLang()
  const small = useSmall()
  return (
    <span className="flex flex-col rounded-2xl bg-ground px-3 py-2">
      <span className={`flex items-center gap-1 text-muted ${small}`}>{pick(k)}{help ? <Help term={help} size="sm" /> : null}</span>
      <span className={`num self-start text-lg ${tone}`}><span dir="ltr">{v}</span></span>
    </span>
  )
}

/* ---------------------------------------------------------------------------------- who repairs it */

function PeopleTab({ onJobs, manager, canPay }: { onJobs: (id: string, name: string) => void; manager: boolean; canPay: boolean }) {
  const { pick } = useLang()
  const small = useSmall()
  const nav = useNavigate()
  const inv = useInvalidate()
  const [adding, setAdding] = useState(false)
  const [paying, setPaying] = useState<Lab | null>(null)
  const { data: labs, error, refetch } = useGet<Lab[]>(['repair-labs'], '/api/v1/repairs/labs')
  const { data: own } = useGet<Staff>(['repairs', 'staff'], '/api/v1/repairs/staff')
  const cols: Col<Staff['people'][number]>[] = [
    { key: 'name', label: 'lv.c.name', get: (p) => p.name },
    { key: 'role', label: 'staff.role', get: (p) => (p.role ? pick(`staff.roles.${p.role}`) : null) },
    { key: 'open', label: 'rhub.p.open', get: (p) => p.open, num: true },
    { key: 'ready', label: 'rhub.p.ready', get: (p) => p.ready, num: true },
    { key: 'late', label: 'rhub.view.late', get: (p) => p.late, num: true },
    { key: 'done', label: 'rhub.p.done', get: (p) => p.done, num: true },
    { key: 'bad', label: 'rhub.view.unfixed', get: (p) => p.not_fixed, num: true },
    { key: 'all', label: 'rhub.repairsN', get: (p) => p.jobs, num: true, off: true },
  ]
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1"><FlaskConical size={18} className="text-repair-fg" /><BiLabel text="rhub.labs" size="md" bold /><Help term="rlab.labs" size="sm" /></span>
        <BiButton text="rhub.addLab" icon={<Plus size={18} />} size="md" onClick={() => setAdding(true)} data-testid="repair-add-lab" />
      </div>
      <BiLabel text="rhub.labsHint" size="sm" tone="text-muted" />
      {!labs ? <Pending error={error} retry={refetch} /> : !labs.length ? <Empty text="rlab.noLabs" /> : <LabCards labs={labs} onPay={canPay ? setPaying : undefined} />}

      <span className="mt-2 flex items-center gap-1"><Wrench size={18} className="text-repair-fg" /><BiLabel text="rhub.ownPeople" size="md" bold /><Help term="repair.ownPeople" size="sm" /></span>
      {own?.nobody ? <span className={`rounded-2xl bg-expense px-4 py-2 text-expense-fg ${small}`} data-testid="repair-nobody">{pick('rhub.nobodyYet').replace('{{n}}', String(own.nobody))}</span> : null}
      {!own ? <Loading /> : (
        <ListView id="repair-staff" bare={!!labs?.length} rows={own.people} cols={cols} rowKey={(p) => p.id} onOpen={(p) => onJobs(p.id, p.name)}>
        {(sorted) => (
        <div className="card divide-y divide-line p-0" data-testid="repair-staff">
          {sorted.map((p) => (
            <button key={p.id} type="button" onClick={() => onJobs(p.id, p.name)} className="tap flex w-full items-center gap-3 px-4 py-3 text-start">
              <span className="well h-10 w-10 shrink-0 bg-repair-soft text-repair-icon"><User size={18} /></span>
              <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-extrabold">{p.name}</span>{p.role ? <span className={`text-muted ${small}`}>{pick(`staff.roles.${p.role}`)}</span> : null}</span>
              <span className={`grid shrink-0 grid-cols-3 gap-3 text-center ${small}`}>
                {(['open', 'ready', 'done'] as const).map((k) => <span key={k} className="flex flex-col"><span className="num text-base">{p[k]}</span><span className="text-muted">{pick(`rhub.p.${k}`)}</span></span>)}
              </span>
            </button>
          ))}
        </div>
        )}
        </ListView>
      )}
      {manager ? <BiButton text="rhub.addStaff" icon={<Plus size={18} />} size="md" variant="ghost" onClick={() => nav('/more/staff')} /> : null}

      <Sheet open={adding} onClose={() => setAdding(false)} title="rhub.addLab">
        <div className="flex flex-col gap-3">
          <BiLabel text="rhub.addLabHint" size="sm" tone="text-muted" />
          <PartyForm defaultKinds={['technician']} onDone={async () => { setAdding(false); await inv('repair-labs', 'parties') }} />
        </div>
      </Sheet>
      <PaySheet what={paying ? { partyId: paying.party_id, direction: 'out', amount: Math.abs(Number(paying.balance)) } : null} onClose={() => setPaying(null)} />
    </>
  )
}

/* ----------------------------------------------------------------------------------------- len-den */

function MoneyTab() {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const small = useSmall()
  const [period, setPeriod] = useState<Period>(() => periodOf('month'))
  const [side, setSide] = useState<'customer' | 'lab'>('customer')
  const [paying, setPaying] = useState<Pay | null>(null)
  const { data: d, error, refetch } = useGet<Money>(['repairs', 'money', period.from, period.to], `/api/v1/repairs/money?${periodQuery(period)}`)
  if (!d) return <Pending error={error} retry={refetch} />
  const labs = d.to_give !== null
  const owed = d.owed.filter((o) => o.side === side)
  const hero = (s: 'customer' | 'lab', amount: M) => (
    <button type="button" aria-pressed={side === s} onClick={() => setSide(s)} className={`tap flex flex-col rounded-3xl border-[3px] px-4 py-3 text-start ${s === 'customer' ? 'bg-get-tint text-get' : 'bg-out-tint text-out'} ${side === s ? (s === 'customer' ? 'border-get' : 'border-out') : 'border-transparent'}`} data-testid={`repair-owed-${s}`}>
      <span className="flex items-center gap-1"><BiLabel text={`rhub.owed.${s}`} size="sm" bold tone="text-current" /></span>
      <span className="num text-2xl" dir="ltr">{n(amount)}</span>
    </button>
  )
  const take = (o: Owed) => setPaying({ partyId: o.party_id, direction: side === 'lab' ? 'out' : 'in', amount: Number(o.left), allocation: side === 'lab' ? undefined : { document_type: 'repair', document_id: o.job_id, document_no: o.no ?? '', remaining: Number(o.left) } })
  const owedCols: Col<Owed>[] = [
    { key: 'name', label: 'lv.c.name', get: (o) => o.party_name },
    { key: 'phone', label: 'lv.c.phone', get: (o) => o.party_phone, ltr: true },
    { key: 'device', label: 'lv.c.device', get: (o) => o.device_desc },
    { key: 'no', label: 'lv.c.number', get: (o) => o.no, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (o) => o.date, date: true },
    { key: 'total', label: 'lv.c.total', get: (o) => amt(o.total), money: true },
    { key: 'paid', label: 'lv.c.paid', get: (o) => amt(o.paid), money: true },
    { key: 'left', label: 'lv.c.left', get: (o) => amt(o.left), money: side === 'lab' ? 'give' : 'get' },
  ]
  const entryCols: Col<Entry>[] = [
    { key: 'name', label: 'lv.c.name', get: (e) => e.party_name ?? pick('rhub.side.own') },
    { key: 'date', label: 'lv.c.date', get: (e) => e.at, date: true },
    { key: 'kind', label: 'lv.c.what', get: (e) => `${pick(`rhub.k.${e.kind}`)}${e.undone ? ` · ${pick('rhub.undone')}` : ''}` },
    { key: 'in', label: 'rhub.cameIn', get: (e) => (Number(e.amount) >= 0 ? Number(e.amount) : null), money: 'get' },
    { key: 'out', label: 'rhub.wentOut', get: (e) => (Number(e.amount) < 0 ? -Number(e.amount) : null), money: 'give' },
    { key: 'method', label: 'lv.c.method', get: (e) => `${method(e.method)}${e.bank ? ` · ${e.bank}` : ''}` },
    { key: 'device', label: 'lv.c.device', get: (e) => e.device_desc },
    { key: 'no', label: 'lv.c.number', get: (e) => e.no, ltr: true },
    { key: 'ref', label: 'lv.c.reference', get: (e) => e.reference, ltr: true, off: true },
  ]
  const method = (m: string) => pick(`rhub.m.${['cash', 'online', 'cheque', 'remittance', 'card', 'bank', 'easypaisa', 'jazzcash'].includes(m) ? m : 'other'}`)
  return (
    <>
      <span className="flex items-center gap-1"><BiLabel text="rhub.stillOpen" size="md" bold /><Help term="repair.owed" size="sm" /></span>
      <div className={`grid gap-2.5 ${labs ? 'grid-cols-2' : 'grid-cols-1'}`}>{hero('customer', d.to_get)}{labs ? hero('lab', d.to_give!) : null}</div>
      {!owed.length ? <Empty text={`rhub.noOwed.${side}`} /> : (
        <ListView
          id={`repair-owed-${side}`}
          key={side}
          rows={owed}
          cols={owedCols}
          rowKey={(o) => `${o.side}-${o.job_id}-${o.party_id}-${o.date}`}
          onOpen={(o) => nav(`/repairs/${o.job_id}`)}
          actions={(o) => (
            <>
              <RowBtn Icon={side === 'lab' ? ArrowUp : ArrowDown} label={side === 'lab' ? 'rhub.payLab' : 'rhub.take'} solid={side !== 'lab'} tone="text-payable" onClick={() => take(o)} testid={side === 'lab' ? 'repair-pay' : 'repair-take'} />
              {side === 'customer' ? <WaShare kind="repair" id={o.job_id} look="row" /> : null}
            </>
          )}
        >
        {(sorted) => (
        <div className="card divide-y divide-line p-0" data-testid="repair-owed-list">
          {sorted.map((o) => (
            <div key={`${o.side}-${o.job_id}-${o.party_id}-${o.date}`} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <Link to={side === 'lab' ? `/repairs/labs/${o.party_id}` : `/parties/${o.party_id}`} className="truncate text-[15px] font-extrabold">{o.party_name}</Link>
                  <Link to={`/repairs/${o.job_id}`} className={`truncate text-muted underline-offset-2 hover:underline ${small}`}>{o.device_desc} · <span dir="ltr">{o.no}</span>{o.date ? <> · <span dir="ltr">{fmtDate(o.date)}</span></> : null}</Link>
                  <span className={`text-muted ${small}`}>{pick('bal.total')} <span className="num" dir="ltr">{n(o.total)}</span> · {pick('bal.paid')} <span className="num" dir="ltr">{n(o.paid)}</span></span>
                </span>
                <span className={`num shrink-0 text-lg ${side === 'lab' ? 'text-payable' : 'text-get'}`} dir="ltr">{n(o.left)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => take(o)} className={`tap flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl font-bold ${side === 'lab' ? 'bg-out-fill text-white' : 'bg-in-fill text-white'}`} data-testid={side === 'lab' ? 'repair-pay' : 'repair-take'}>
                  {side === 'lab' ? <ArrowUp size={18} /> : <ArrowDown size={18} />}{pick(side === 'lab' ? 'rhub.payLab' : 'rhub.take')}
                </button>
                {o.party_phone ? <a href={`tel:${o.party_phone}`} aria-label={pick('counter.call')} className="tap inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line"><Phone size={18} /></a> : null}
                {side === 'customer' ? <WaTap look="icon" className="!h-11 !w-11" onClick={() => openWa({ kind: 'repair', id: o.job_id })} /> : null}
              </div>
            </div>
          ))}
        </div>
        )}
        </ListView>
      )}

      <span className="mt-2 flex items-center gap-1"><BiLabel text="rhub.paidHow" size="md" bold /><Help term="repair.paidHow" size="sm" /></span>
      <PeriodPicker value={period} onChange={setPeriod} size="sm" />
      <div className="grid grid-cols-2 gap-2" data-testid="repair-moved">
        <Fig k="rhub.cameIn" v={n(d.came_in)} tone="text-in" />
        {d.went_out !== null ? <Fig k="rhub.wentOut" v={n(d.went_out)} tone="text-payable" /> : null}
      </div>
      {d.methods.length ? (
        <div className="flex flex-wrap gap-1.5" data-testid="repair-methods">
          {d.methods.map((m) => <span key={m.method} className={`rounded-full border border-line bg-surface px-3 py-1.5 ${small}`}>{method(m.method)}{Number(m.in) ? <span className="num ms-1.5 text-in" dir="ltr">+{n(m.in)}</span> : null}{Number(m.out) ? <span className="num ms-1.5 text-payable" dir="ltr">−{n(m.out)}</span> : null}</span>)}
        </div>
      ) : null}
      {!d.entries.length ? <Empty text="rhub.noEntries" /> : (
        <ListView id="repair-entries" bare={owed.length > 0} rows={d.entries} cols={entryCols} rowKey={(e) => String(d.entries.indexOf(e))} dim={(e) => e.undone} canOpen={(e) => !!(e.job_id || e.party_id)} onOpen={(e) => nav(e.job_id ? `/repairs/${e.job_id}` : `/parties/${e.party_id}`)}>
        {(sorted) => (
        <div className="card divide-y divide-line p-0" data-testid="repair-entries">
          {sorted.map((e, i) => {
            const plus = Number(e.amount) >= 0
            return (
              <Link key={i} to={e.job_id ? `/repairs/${e.job_id}` : `/parties/${e.party_id}`} className="tap flex items-center gap-3 px-4 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={`truncate font-bold ${ur ? cls('sm') : 'text-sm'}`}>{e.party_name ?? pick('rhub.side.own')}{e.undone ? ` · ${pick('rhub.undone')}` : ''}</span>
                  <span className={`truncate text-muted ${small}`}>{pick(`rhub.k.${e.kind}`)}{e.no ? <> · <span dir="ltr">{e.no}</span></> : null}{e.device_desc ? ` · ${e.device_desc}` : ''}</span>
                  <span className={`truncate text-muted ${small}`}><span dir="ltr">{fmtDate(e.at)}</span> · {method(e.method)}{e.bank ? ` · ${e.bank}` : ''}{e.reference ? <> · <span dir="ltr">{e.reference}</span></> : null}</span>
                </span>
                <span className={`num shrink-0 ${plus ? 'text-in' : 'text-payable'}`} dir="ltr">{plus ? '+' : '−'}{n(e.amount)}</span>
              </Link>
            )
          })}
        </div>
        )}
        </ListView>
      )}
      <BiLabel text="rhub.khataNote" size="sm" tone="text-muted" />
      <PaySheet what={paying} onClose={() => setPaying(null)} />
    </>
  )
}

/* -------------------------------------------------------------------------------------- statistics */

function StatsTab() {
  const { pick } = useLang()
  const small = useSmall()
  const [period, setPeriod] = useState<Period>(() => periodOf('month'))
  const q = periodQuery(period)
  const { data: d, error, refetch } = useGet<Stats>(['repairs', 'stats', period.from, period.to], `/api/v1/repairs/stats?${q}`)
  const canExport = useCan('export')
  return (
    <>
      <PeriodPicker value={period} onChange={setPeriod} size="sm" />
      {!d ? <Pending error={error} retry={refetch} /> : (
        <div className="flex flex-col gap-3" data-testid="repair-stats">
          <div className="grid grid-cols-2 gap-2">
            <Fig k="rhub.side.customer" v={d.sides.customer} />
            <Fig k="rhub.side.own" v={d.sides.own} />
          </div>
          <RepairFigures d={d} />
          {d.kinds.length ? (
            <>
              <span className="flex items-center gap-1"><BiLabel text="rhub.whatCame" size="md" bold /><Help term="repair.kinds" size="sm" /></span>
              <section className="card"><Bars data={d.kinds.map((k) => ({ label: pick(`rhub.type.${k.kind}`), value: k.count, key: k.kind }))} empty="audit.noData" testid="repair-kinds" /></section>
            </>
          ) : null}
          {d.customers.length || d.technicians.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {d.customers.length ? <Names title="rhub.bestCustomers" rows={d.customers.map((c) => ({ id: c.party_id, name: c.name, n: c.count, to: `/repairs?party=${c.party_id}&who=${encodeURIComponent(c.name)}&view=all` }))} /> : null}
              {d.technicians.length ? <Names title="rhub.byPeople" rows={d.technicians.map((c) => ({ id: c.user_id, name: c.name, n: c.jobs, to: `/repairs?tech=${c.user_id}&who=${encodeURIComponent(c.name)}&view=all` }))} /> : null}
            </div>
          ) : null}
        </div>
      )}
      {canExport ? (
        <section className="card flex flex-col gap-2" data-testid="repair-reports">
          <span className="flex items-center gap-1"><Receipt size={18} className="text-repair-fg" /><BiLabel text="rhub.sheets" size="md" bold /><Help term="rwho.reports" size="sm" /></span>
          <span className={`text-muted ${small}`}>{pick('rhub.sheetsHint')}</span>
          {([['rwho.jobsReport', `/api/v1/repairs/report?${q}`, `repairs-${period.from}-${period.to}`], ['rwho.labsReport', `/api/v1/repairs/labs/report?${q}`, `repair-labs-${period.from}-${period.to}`]] as const).map(([t, path, name]) => (
            <div key={t} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ground px-3 py-2" data-testid={t === 'rwho.labsReport' ? 'labs-report' : 'jobs-report'}>
              <span className="font-bold">{pick(t)}</span>
              <DownloadButton path={path} name={name} formats={['pdf', 'xlsx']} />
            </div>
          ))}
        </section>
      ) : null}
    </>
  )
}

function Names({ title, rows }: { title: string; rows: { id: string; name: string; n: number; to: string }[] }) {
  return (
    <section className="flex flex-col gap-1.5">
      <BiLabel text={title} size="md" bold />
      <div className="card divide-y divide-line p-0">
        {rows.map((r) => <Link key={r.id} to={r.to} className="tap flex items-center justify-between gap-3 px-4 py-2.5"><span className="truncate font-bold">{r.name}</span><span className="num">{r.n}</span></Link>)}
      </div>
    </section>
  )
}

/** on a customer's repair: what is left on it, his khata, and taking the money right here */
export function PersonMoney({ jobId, partyId, given }: { jobId: string; partyId: string; given: boolean }) {
  const { pick } = useLang()
  const nav = useNavigate()
  const may = useRepairRights()
  const [paying, setPaying] = useState<Pay | null>(null)
  const { data } = useGet<Board>(['repairs', 'board', 'party', partyId], may.money ? `/api/v1/repairs/board?view=all&party_id=${partyId}` : null)
  const { data: party } = useGet<Party>(['party', partyId], may.money ? `/api/v1/parties/${partyId}` : null)
  if (may.moneyLocked) return <Masked label="rhub.lenden" />
  if (!may.money || !data) return null
  const me = data.rows.find((r) => r.id === jobId)
  const due = Number(me?.due ?? 0)
  const others = data.total - 1
  return (
    <section className="card flex flex-col gap-2" data-testid="repair-person-money">
      <span className="flex items-center gap-1"><HandCoins size={18} className="text-repair-fg" /><BiLabel text="rhub.lenden" size="md" bold /><Help term="repair.lenden" size="sm" /></span>
      <div className="grid grid-cols-2 gap-2">
        <Fig k="rhub.leftThis" v={withCur(n(due))} tone={due > 0 ? 'text-get' : ''} />
        {party?.balance == null ? null : <Fig k={Number(party.balance) < 0 ? 'rhub.khataWe' : 'rhub.khataHe'} v={withCur(n(party.balance))} tone={Number(party.balance) > 0 ? 'text-get' : Number(party.balance) < 0 ? 'text-payable' : ''} />}
      </div>
      {given && due > 0 && me ? <BiButton text="rhub.take" icon={<ArrowDown size={20} />} full onClick={() => setPaying({ partyId, direction: 'in', amount: due, allocation: { document_type: 'repair', document_id: jobId, document_no: me.no, remaining: due } })} data-testid="repair-take" /> : null}
      <div className="grid grid-cols-2 gap-2">
        <BiButton text="rhub.khata" icon={<Receipt size={18} />} size="md" variant="secondary" onClick={() => nav(`/parties/${partyId}`)} />
        <BiButton text="rhub.another" icon={<Plus size={18} />} size="md" variant="secondary" onClick={() => nav(`/repairs/new?for=customer&party=${partyId}`)} />
      </div>
      {others > 0 ? <Link to={`/repairs?party=${partyId}&who=${encodeURIComponent(me?.party_name ?? '')}&view=all`} className="tap text-sm font-bold text-emerald-deep">{pick('rhub.othersN').replace('{{n}}', String(others))}</Link> : null}
      <PaySheet what={paying} onClose={() => setPaying(null)} />
    </section>
  )
}
