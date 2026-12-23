import DownloadButton from '@/components/DownloadButton'
import ForceDelete from '@/components/ForceDelete'
import { ArrowDown, ArrowLeftRight, ArrowUp, BookOpen, Boxes, HandCoins, History, LayoutDashboard, PackagePlus, Pencil, Smartphone, Tag, Trash2, Wallet, Wrench, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { SOFT } from '@/lib/actions'
import { useModule, useTrade } from '@/lib/modules'
import type { Party } from '@/lib/types'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BiLabel, useLang, BiInput } from '@/components/Bilingual'
import Help from '@/components/Help'
import RemoveSheet from '@/components/RemoveSheet'
import { BtnText, Chip, Loading, PageHeader, Sheet } from '@/components/ui'
import { api } from '@/lib/api'
import { useAuth, useCan, useLocked } from '@/lib/auth'
import { Masked } from '@/components/PrivacyLock'
import { useInvalidate, useParty, useStatement } from '@/lib/queries'
import PartyForm from './PartyForm'
import PaymentForm from '@/features/payments/PaymentForm'
import PartyUnits, { usePartyUnits } from './PartyUnits'
import PartyJourney from './PartyJourney'
import PartyLending from './PartyLending'
import OldBalance from './OldBalance'
import ActionButton from '@/components/ActionButton'
import MoneyDock from '@/components/MoneyDock'
import { useLaptop } from '@/lib/useMedia'
import { KhataBook, KhataButtons, KhataCards, OpenPeople, PartyFacts, usePartyKhata } from './PartyKhataFull'
import {withCur } from '@/lib/format'

/** the page's sections (shopkeepers 2026-11-26, ADR-138): one thing at a time instead of one long page */
type Tab = 'summary' | 'ledger' | 'phones' | 'lenden' | 'payments'
const TABS: [Tab, string, LucideIcon][] = [['summary', 'pkh.t.summary', LayoutDashboard], ['ledger', 'pkh.t.ledger', BookOpen], ['phones', 'pkh.t.phones', Smartphone], ['lenden', 'pkh.t.lenden', HandCoins], ['payments', 'pkh.t.payments', Wallet]]

export default function PartyDetailPage() {
  const { id } = useParams()
  const { pick, ur, cls } = useLang()
  const [sp, setSp] = useSearchParams()
  const tab = (TABS.find((x) => x[0] === sp.get('tab'))?.[0] ?? 'summary') as Tab
  const setTab = (k: Tab) => { const n = new URLSearchParams(sp); if (k === 'summary') n.delete('tab'); else n.set('tab', k); n.delete('edit'); setSp(n, { replace: true }) }
  const { data: party, isLoading } = useParty(id)
  // owner 2026-11-27 (ADR-146): the khata is closed for this login when the owner switched the
  // ledger off, or this is a dealer and the dealer switch is off (the server then sends no balance)
  const canLedger = useCan('view_ledger')
  const lockedLedger = useLocked('view_ledger') // ADR-147: by the owner's PIN lock
  const lockedDealer = useLocked('view_dealer_totals')
  const closed = !canLedger || party?.balance === null
  const open = party && !closed ? id : undefined
  const lockedHere = lockedLedger || (lockedDealer && party?.balance === null)
  const { data: st } = useStatement(open)
  const { data: units } = usePartyUnits(open)
  // ADR-090: a row's Edit opens the form straight away (?edit=1)
  const [editing, setEditing] = useState(() => new URLSearchParams(window.location.search).get('edit') === '1')
  const [paying, setPaying] = useState<'in' | 'out' | null>(null)
  const [removing, setRemoving] = useState(false)
  // owner 2026-11-26 (ADR-136): the full khata — their phones, channels, profit, the book in tabs
  const { data: kh } = usePartyKhata(open)
  const [showProfit, setShowProfit] = useState(true)
  const nav = useNavigate()
  const inv = useInvalidate()
  const canDelete = useAuth((s) => s.me?.user.role === 'owner' || s.me?.user.role === 'manager')

  const phone = !useLaptop()

  if (isLoading || !party) return <Loading />
  // ADR-185: the len-den tab puts its own two buttons at the foot
  const dock = phone && (closed || tab !== 'lenden')
  const bal = Number(party.balance)
  const canCost = canDelete
  // an action that lives in another section: open that section and bring its card into view
  const jump = (k: Tab, testid: string) => { setTab(k); setTimeout(() => document.querySelector(`[data-testid="${testid}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={{ en: party.name, ur: party.name_ur || party.name }}
        help={<Help term="party.detail" />}
        right={
          <div className="flex gap-2">
            {canDelete ? (
              <button type="button" aria-label={pick('crud.delete')} onClick={() => setRemoving(true)} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1 border border-line bg-surface text-payable">
                <Trash2 size={18} />
              <BtnText k={'crud.delete'} /></button>
            ) : null}
            <button type="button" aria-label={pick('common.edit')} onClick={() => setEditing(true)} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1 border border-line bg-surface">
              <Pencil size={18} />
            <BtnText k={'common.edit'} /></button>
          </div>
        }
      />

      {party.balance === null ? null : <section className={`flex flex-col gap-2 rounded-3xl p-5 ${bal > 0 ? 'bg-get-tint text-get' : bal < 0 ? 'bg-out-tint text-out' : 'border border-line bg-surface text-ink'}`}>
        <span className="flex items-center gap-1 [&_button]:text-current"><BiLabel text={bal > 0 ? 'counter.toGet' : bal < 0 ? 'counter.toGive' : 'party.clear'} size="md" bold tone="text-current" /><Help term="party.balance" size="sm" /></span>
        <div className="num text-[34px] leading-none" dir="ltr">
          {bal === 0 ? '0' : `${withCur(Math.abs(bal).toLocaleString('en-US'))}`}
        </div>
        {units && (Number(units.receivable) > 0 || Number(units.payable ?? 0) > 0 || Number(units.other ?? 0) !== 0) ? (
          <div className="mt-1 grid grid-cols-3 gap-2" data-testid="party-split">
            <div className="flex flex-col rounded-2xl bg-surface/70 px-3 py-2"><span className="flex items-center gap-1 text-xs font-semibold opacity-80 [&_button]:text-current">{pick('unit.theyOweTotal')}<Help term="party.unitsReceivable" size="sm" /></span><span className="num text-lg" dir="ltr">{Number(units.receivable).toLocaleString('en-US')}</span></div>
            {units.payable != null ? <div className="flex flex-col rounded-2xl bg-surface/70 px-3 py-2"><span className="flex items-center gap-1 text-xs font-semibold opacity-80 [&_button]:text-current">{pick('unit.weOweTotal')}<Help term="party.unitsPayable" size="sm" /></span><span className="num text-lg" dir="ltr">{Number(units.payable).toLocaleString('en-US')}</span></div> : null}
            {units.other != null && Number(units.other) !== 0 ? <div className="flex flex-col rounded-2xl bg-surface/70 px-3 py-2"><span className="flex items-center gap-1 text-xs font-semibold opacity-80 [&_button]:text-current">{pick('unit.other')}<Help term="party.other" size="sm" /></span><span className="num text-lg" dir="ltr">{Number(units.other).toLocaleString('en-US')}</span></div> : null}
          </div>
        ) : null}
        <div className="mt-1 flex flex-wrap gap-1.5">
          {party.kinds.map((k) => (
            <Chip key={k} text={`party.${k}`} tone="muted" />
          ))}
          {(party.tags ?? []).map((t) => <OwnType key={t} text={t} />)}
          <span className="[&_button]:text-current"><Help term="party.kinds" size="sm" /></span>
        </div>
      </section>}
      {closed ? (
        <div className="card flex flex-col gap-2" data-testid="party-closed">
          {party.balance === null ? <div className="flex flex-wrap gap-1.5">{party.kinds.map((k) => <Chip key={k} text={`party.${k}`} tone="muted" />)}{(party.tags ?? []).map((t) => <OwnType key={t} text={t} />)}</div> : null}
          {lockedHere ? <><BiLabel text="privacy.lockedNote" size="md" tone="text-muted" /><div><Masked label="party.balance" testid="party-locked" /></div></> : <BiLabel text="staff.access.off" size="md" tone="text-muted" />}
        </div>
      ) : (
        // shopkeepers 2026-11-26 (ADR-138): the person in one card — who they are and the account's dates
        <PartyFacts party={party} rows={st?.rows ?? []} kh={kh} />
      )}

      {/* every action in one block: the two money buttons, then the rest */}
      <section className="flex flex-col gap-2" data-testid="party-actions">
        <BiLabel text="pkh.t.actions" size="sm" tone="text-muted" bold />
        {/* shopkeepers 2026-12-23 (ADR-202): every job with this person starts here, named for him */}
        <PartyStarts party={party} closed={closed} onLenden={() => jump('lenden', 'party-lending')} onOld={() => jump('lenden', 'old-balance')} />
        {/* owner 2026-11-19 (ADR-112): each money button says underneath what it is for */}
        {/* ADR-113: big filled buttons with an icon, the line and an arrow — one per row on a phone */}
        {/* ADR-185: on a phone they are fixed at the foot of the screen; on the len-den tab its own two are */}
        {dock ? null : <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <ActionButton tone="get" icon={<ArrowDown size={24} />} title="counter.gotMoney" say="say.got" onClick={() => setPaying('in')} testid="party-got" help={<Help term="party.gotMoney" size="sm" />} />
          <ActionButton tone="give" icon={<ArrowUp size={24} />} title="counter.gaveMoney" say="say.gave" onClick={() => setPaying('out')} testid="party-gave" help={<Help term="party.gaveMoney" size="sm" />} />
        </div>}
        {closed ? null : <KhataButtons party={party} kh={kh} canCost={canCost} />}
      </section>

      {/* the rest of the page, one section at a time */}
      {closed ? null : <>
      <div className="pills pill-tabs -mx-1 flex gap-1.5 lg:sticky lg:top-0 lg:z-10 flex-wrap bg-ground px-1 py-1.5" role="tablist" data-testid="party-tabs">
        {TABS.map(([k, label, Icon]) => {
          const count = k === 'ledger' ? st?.rows.length : k === 'phones' ? units?.rows.length : undefined
          return (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`tap inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 font-bold ${tab === k ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'}`} data-testid={`party-tab-${k}`}>
              <Icon size={16} /><span className={ur ? cls('sm') : 'text-sm'}>{pick(label)}</span>
              {count ? <span className="num text-xs opacity-80" dir="ltr">{count}</span> : null}
            </button>
          )
        })}
      </div>

      {tab === 'summary' ? (
        <>
          {/* every figure about this person in one place: their phones, the money, the profit, the journey */}
          {kh ? <KhataCards kh={kh} canCost={canCost} showProfit={showProfit} setShowProfit={setShowProfit} /> : <Loading />}
          <PartyJourney partyId={party.id} />
        </>
      ) : tab === 'ledger' ? (
        <>
          <KhataBook
            only="ledger"
            party={party}
            rows={st?.rows ?? []}
            kh={kh}
            canCost={canCost}
            showProfit={showProfit}
            right={<span className="flex items-center gap-1"><Help term="party.statement" size="sm" /><DownloadButton path={`/api/v1/exports/parties/${party.id}/statement`} name={`khata-${party.name}`} /></span>}
          />
          {/* owner 2026-11-18 (ADR-103): the khata as an account ledger — bills with their items */}
          <LedgerDownload partyId={party.id} name={party.name} />
        </>
      ) : tab === 'phones' ? (
        <>
          <PartyUnits party={party} />
          <KhataBook only="items" party={party} rows={st?.rows ?? []} kh={kh} canCost={canCost} showProfit={showProfit} />
          <KhataBook only="models" party={party} rows={st?.rows ?? []} kh={kh} canCost={canCost} showProfit={showProfit} />
        </>
      ) : tab === 'lenden' ? (
        <>
          <PartyLending party={party} />
          {/* owner 2026-11-19 (ADR-110): dealings from before the software */}
          <OldBalance party={party} />
        </>
      ) : (
        <KhataBook only="methods" party={party} rows={st?.rows ?? []} kh={kh} canCost={canCost} showProfit={showProfit} />
      )}
      <OpenPeople current={party.id} />
      </>}
      <Sheet open={editing} onClose={() => setEditing(false)} title="party.edit">
        <PartyForm party={party} onDone={() => setEditing(false)} />
      </Sheet>
      <RemoveSheet
        warn="party"
        open={removing}
        onClose={() => setRemoving(false)}
        name={party.name}
        onConfirm={async () => {
          await api('DELETE', `/api/v1/parties/${party.id}`)
          await inv('parties')
          nav('/parties', { replace: true })
        }}
      />
      {/* ADR-165: a person with bills or a balance cannot simply be deleted — the owner may delete
          them with every entry of theirs, after the list and a copy of the ledger */}
      {tab === 'summary' ? <div className="mt-2" data-testid="party-force"><ForceDelete kind="party" id={party.id} name={party.name} onDone={() => { void inv('parties'); nav('/parties', { replace: true }) }} /></div> : null}
      {dock ? <MoneyDock buttons={[
        { title: 'counter.gotMoney', say: 'say.gotShort', tone: 'get', icon: <ArrowDown size={20} />, onClick: () => setPaying('in'), testid: 'party-got' },
        { title: 'counter.gaveMoney', say: 'say.gaveShort', tone: 'give', icon: <ArrowUp size={20} />, onClick: () => setPaying('out'), testid: 'party-gave' },
      ]} /> : null}
      <Sheet open={paying !== null} onClose={() => setPaying(null)} title={paying === 'out' ? 'counter.gaveMoney' : 'counter.gotMoney'}>
        {paying ? <PaymentForm party={party} direction={paying} onDone={() => setPaying(null)} /> : null}
      </Sheet>
    </div>
  )
}

/** ADR-202: the shop's own type of a person, as it was typed (never translated) */
export function OwnType({ text }: { text: string }) {
  return <span className="inline-flex min-h-7 items-center rounded-full border border-line bg-surface px-2.5 text-xs font-bold text-ink" data-testid="own-type">{text}</span>
}

/** ADR-202: the jobs that start with this person, each button named for him ("Add stock from Ali").
 *  Each only opens the live form on him - nothing here posts or works anything out. */
function PartyStarts({ party, closed, onLenden, onOld }: { party: Party; closed: boolean; onLenden: () => void; onOld: () => void }) {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const trade = useTrade()
  const canCost = useCan('view_cost')
  const exchange = useModule('exchange')
  const repairs = useModule('repairs')
  const id = party.id
  const say = (k: string) => pick(k).replace('{{name}}', party.name)
  const btns: [string, string, ReactNode, string, () => void][] = [
    ['add', 'pst.addStock', <PackagePlus size={18} />, SOFT.add, () => nav(`/purchase/new?party=${id}`)],
    ['sell', 'pst.sell', <Tag size={18} />, SOFT.in, () => nav(`/sale/new?party=${id}`)],
    ...(exchange && trade.devices ? [['exchange', 'pst.exchange', <ArrowLeftRight size={18} />, 'bg-sell-soft text-sell-icon', () => nav(`/exchange/new?party=${id}`)] as [string, string, ReactNode, string, () => void]] : []),
    ...(repairs ? [['repair', 'pst.repair', <Wrench size={18} />, 'bg-repair-soft text-repair-icon', () => nav(`/repairs/new?party=${id}`)] as [string, string, ReactNode, string, () => void]] : []),
    ...(closed ? [] : [
      ['lenden', 'pst.lenden', <HandCoins size={18} />, SOFT.get, onLenden],
      ['old', 'pst.oldBalance', <History size={18} />, 'bg-khata-soft text-khata-icon', onOld],
    ] as [string, string, ReactNode, string, () => void][]),
    ...(canCost && trade.devices ? [['oldstock', 'pst.oldStock', <Boxes size={18} />, 'bg-stockt-soft text-stockt-icon', () => nav(`/stock/opening?party=${id}`)] as [string, string, ReactNode, string, () => void]] : []),
  ]
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="party-starts">
      {btns.map(([key, text, icon, tone, go]) => (
        <button key={key} type="button" onClick={go} className="tap flex min-h-16 items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 text-start text-ink" data-testid={`pst-${key}`}>
          <span className={`well h-10 w-10 shrink-0 ${tone}`}>{icon}</span>
          <span className={`min-w-0 font-extrabold ${ur ? cls('sm') : 'text-sm'}`}>{say(text)}</span>
        </button>
      ))}
    </div>
  )
}

function LedgerDownload({ partyId, name }: { partyId: string; name: string }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const q = [from ? `date_from=${from}` : '', to ? `date_to=${to}` : ''].filter(Boolean).join('&')
  return (
    <section className="card flex flex-col gap-2" data-testid="party-ledger">
      <div className="flex items-center justify-between gap-2">
        <BiLabel text="ledgerRep.title" size="md" bold />
        <DownloadButton path={`/api/v1/exports/parties/${partyId}/ledger${q ? `?${q}` : ''}`} name={`ledger-${name}`} />
      </div>
      <BiLabel text="ledgerRep.hint" size="sm" tone="text-muted" />
      <div className="grid grid-cols-2 gap-2">
        <BiInput label="ledgerRep.from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} dir="ltr" data-testid="ledger-from" />
        <BiInput label="ledgerRep.to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} dir="ltr" data-testid="ledger-to" />
      </div>
    </section>
  )
}
