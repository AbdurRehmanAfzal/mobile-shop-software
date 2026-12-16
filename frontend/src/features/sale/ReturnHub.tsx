/** Return (shopkeepers 2026-12-01, ADR-158): the one door to both kinds of return. Two cards say
 *  which way the goods go — back from the buyer (what the shop sold) or back to the seller (what
 *  the shop bought); the shop sells to and buys from both customers and dealers, so each side can
 *  be narrowed to either. A search finds the line by IMEI, bill number, model or name; picking it
 *  shows its bill and the person's khata. Nothing is posted here: "Take this back" hands over to
 *  the live return form (`/return/new`) and "Send this back" to the purchase bill's return sheet,
 *  which ask for the money and show the server's preview. Every figure is the server's
 *  (`GET /returns/candidates`, the person, the statement). */

import { ArrowDownLeft, ArrowUpRight, BookOpen, FileText, ListChecks, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BiButton, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import Say from '@/components/Say'
import { BalanceLabel, Empty, KV, Loading, MoneyText, PageHeader, SearchBox, fmtDate } from '@/components/ui'
import { useCan } from '@/lib/auth'
import { useGet, useParty, useStatement } from '@/lib/queries'
import { useTrade } from '@/lib/modules'
import { beep, useScan } from '@/lib/scanner'

type Mode = 'sale' | 'purchase'
type Who = 'all' | 'dealer' | 'customer'
interface Candidate {
  mode: Mode
  line_id: string
  doc_id: string
  doc_no: string
  date: string
  party_id: string | null
  party_name: string | null
  party_phone: string | null
  party_kind: 'dealer' | 'customer'
  device_id: string | null
  label: string | null
  detail: string | null
  imei1: string | null
  imei2: string | null
  barcode: string | null
  condition: string | null
  pta_status: string | null
  description: string | null
  qty: number
  amount: string
  bill_total: string
  bill_paid: string
  bill_due: string
}

export default function ReturnHub() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { pick, ur, cls } = useLang()
  const trade = useTrade() // ADR-162: a shop without phones is not told about mobiles or IMEIs
  const cost = useCan('view_cost')
  // the purchases side shows what the shop paid, so it is offered only to a login that may see cost
  const mode: Mode = params.get('mode') === 'purchase' && cost ? 'purchase' : 'sale'
  const [who, setWho] = useState<Who>('all')
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const detail = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 250)
    return () => clearTimeout(t)
  }, [typed])
  useScan((code) => { beep('ok'); setTyped(code) })

  const qs = new URLSearchParams({ mode, who, ...(q ? { q } : {}) }).toString()
  const { data: rows, isLoading } = useGet<Candidate[]>(['returns', 'candidates', mode, who, q], `/api/v1/returns/candidates?${qs}`)
  const sel = rows?.find((r) => r.line_id === picked) ?? (rows?.length === 1 ? rows[0] : null)
  const sale = mode === 'sale'
  const side = sale ? 'sale' : 'buy'
  const small = ur ? cls('sm') : 'text-sm font-semibold'

  function setMode(m: Mode) {
    setPicked(null)
    setWho('all')
    setParams(m === 'sale' ? {} : { mode: m }, { replace: true })
  }

  function choose(r: Candidate) {
    setPicked(r.line_id)
    // on a phone the bill and the khata sit below the list: bring them into view
    setTimeout(() => detail.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
  }

  function go(r: Candidate) {
    if (r.mode === 'sale') nav(`/return/new?invoice=${r.doc_id}&line=${r.line_id}`)
    else nav(`/purchases/${r.doc_id}?return=1&line=${r.line_id}`)
  }

  const card = (m: Mode, Icon: typeof ArrowDownLeft) => {
    const on = mode === m
    const k = m === 'sale' ? 'sale' : 'buy'
    return (
      <button type="button" aria-pressed={on} onClick={() => setMode(m)} data-testid={`ret-mode-${m}`} className={`tap flex items-start gap-3 rounded-3xl border-2 p-4 text-start ${on ? 'border-ink bg-ret text-ret-fg' : 'border-line bg-surface text-ink'}`}>
        <span className={`well h-12 w-12 shrink-0 rounded-2xl ${on ? 'bg-ink text-ground' : 'bg-ground text-muted'}`}><Icon size={26} strokeWidth={2.4} /></span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className={ur ? cls('lg') : 'text-lg font-extrabold leading-tight'}>{pick(`ret.hub.${k}.t`)}</span>
          <Say k={`${m === 'sale' ? 'say.retSale' : 'say.retBuy'}${trade.devices ? '' : 'Items'}`} className="opacity-85" />
          <span className={`mt-1 flex flex-wrap gap-x-3 gap-y-0.5 opacity-80 ${ur ? cls('sm') : 'text-xs font-bold'}`}>
            <span>{pick(`ret.hub.${k}.in`)}</span>
            <span>{pick(`ret.hub.${k}.money`)}</span>
          </span>
        </span>
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-4" data-testid="return-hub">
      <PageHeader
        title="ret.hub.title"
        help={<Help term="ret.hub" />}
        right={<button type="button" onClick={() => nav('/returns')} className={`tap flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-ink ${small}`} data-testid="ret-hub-list"><ListChecks size={18} />{pick('ret.hub.today')}</button>}
      />
      {/* ADR-160: each kind has its own list, with filters and a file */}
      <div className={`grid gap-2 ${cost ? 'grid-cols-2' : ''}`}>
        <button type="button" onClick={() => nav('/returns/sale')} className={`tap flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-ink ${small}`} data-testid="ret-hub-sale-list"><ListChecks size={18} />{pick('ret.hub.saleList')}</button>
        {cost ? <button type="button" onClick={() => nav('/returns/purchase')} className={`tap flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-ink ${small}`} data-testid="ret-hub-buy-list"><ListChecks size={18} />{pick('ret.hub.buyList')}</button> : null}
      </div>

      <BiLabel text="ret.hub.choose" size="md" bold />
      <div className={`grid gap-3 ${cost ? 'md:grid-cols-2' : ''}`}>
        {card('sale', ArrowDownLeft)}
        {cost ? card('purchase', ArrowUpRight) : null}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <section className="card flex min-w-0 flex-col gap-3">
          <BiLabel text={`ret.hub.list.${side}`} size="md" bold />
          <SearchBox value={typed} onChange={setTyped} placeholder={trade.devices ? `ret.hub.search.${side}` : `goods.retSearch.${side}`} scan />
          <div className="pills flex flex-wrap gap-1.5">
            {(['all', 'dealer', 'customer'] as const).map((w) => (
              <button key={w} type="button" aria-pressed={who === w} onClick={() => { setWho(w); setPicked(null) }} data-testid={`ret-who-${w}`} className={`tap min-h-10 rounded-full border-2 px-3.5 ${ur ? cls('sm') : 'text-sm font-bold'} ${who === w ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`}>{pick(`ret.hub.who.${w}`)}</button>
            ))}
          </div>
          {isLoading ? <Loading /> : !rows?.length ? <Empty text={trade.devices ? 'ret.hub.none' : 'goods.retNone'} /> : (
            <div className="flex max-h-[60vh] flex-col overflow-y-auto rounded-2xl border border-line" data-testid="ret-hub-rows">
              {rows.map((r) => {
                const on = sel?.line_id === r.line_id
                return (
                  <button key={r.line_id} type="button" onClick={() => choose(r)} data-testid="ret-hub-row" aria-pressed={on} className={`tap flex flex-col gap-1 border-b border-line px-3 py-3 text-start last:border-0 ${on ? 'bg-ret text-ret-fg' : 'bg-surface text-ink'}`}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="num text-xs font-extrabold" dir="ltr">{r.doc_no}</span>
                        <span className={`rounded-full border border-current px-2 py-0.5 opacity-80 ${ur ? cls('sm') : 'text-[11px] font-bold'}`}>{pick(`ret.hub.kind.${r.party_kind}`)}</span>
                      </span>
                      <MoneyText value={r.amount} tone="ink" size="sm" />
                    </span>
                    <span className="truncate text-[15px] font-extrabold">{r.label ?? r.description}{!r.device_id && r.qty > 1 ? <span className="num" dir="ltr"> × {r.qty}</span> : null}</span>
                    <span className="flex flex-wrap items-center justify-between gap-x-3 text-xs opacity-80">
                      <span>{r.party_name ?? pick('counter.walkIn')} · <span dir="ltr">{fmtDate(r.date)}</span></span>
                      {r.imei1 ? <span className="num" dir="ltr">{r.imei1}</span> : null}
                    </span>
                    {Number(r.bill_due) > 0 ? <span className={`opacity-90 ${ur ? cls('sm') : 'text-xs font-bold'}`}>{pick(`ret.hub.due.${side}`)}: <span className="num" dir="ltr">{Number(r.bill_due).toLocaleString('en-US')}</span></span> : null}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <div ref={detail} className="flex flex-col gap-4">
          {sel ? <Picked r={sel} side={side} onGo={() => go(sel)} /> : <div className="card"><BiLabel text="ret.hub.pick" size="sm" tone="text-muted" /></div>}
        </div>
      </div>
    </div>
  )
}

/** the picked line: its bill, the person's khata, and the way on */
function Picked({ r, side, onGo }: { r: Candidate; side: 'sale' | 'buy'; onGo: () => void }) {
  const nav = useNavigate()
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-sm font-semibold'
  return (
    <>
      <section className="card flex flex-col gap-2" data-testid="ret-hub-bill">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 flex-col">
            <BiLabel text={`ret.hub.bill.${side}`} size="sm" tone="text-muted" bold />
            <span className="num text-base font-extrabold" dir="ltr">{r.doc_no} · {fmtDate(r.date)}</span>
          </span>
          <button type="button" onClick={() => nav(side === 'sale' ? `/sales/${r.doc_id}` : `/purchases/${r.doc_id}`)} className={`tap flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-ink ${small}`} data-testid="ret-hub-open-bill"><FileText size={18} />{pick('ret.hub.openBill')}</button>
        </div>
        <span className="text-lg font-extrabold leading-tight">{r.label ?? r.description}</span>
        {r.detail ? <span className="text-sm text-muted">{r.detail}</span> : null}
        {r.imei1 ? (
          <div className="rounded-2xl border border-line bg-ground px-3 py-2 text-sm" dir="ltr">
            <div className="flex justify-between gap-3"><span className="text-muted">IMEI 1</span><span className="num font-bold">{r.imei1}</span></div>
            {r.imei2 ? <div className="flex justify-between gap-3"><span className="text-muted">IMEI 2</span><span className="num">{r.imei2}</span></div> : null}
            {r.barcode ? <div className="flex justify-between gap-3"><span className="text-muted">{pick('ret.hub.barcode')}</span><span className="num">{r.barcode}</span></div> : null}
          </div>
        ) : r.qty > 1 ? <span className="text-sm text-muted"><span className="num" dir="ltr">{r.qty}</span> {pick('ret.hub.pieces')}</span> : null}
        <KV k={side === 'sale' ? 'ret.hub.soldFor' : 'ret.hub.boughtFor'} v={<MoneyText value={r.amount} tone="ink" />} />
        <KV k="ret.hub.billTotal" v={<MoneyText value={r.bill_total} tone="ink" />} />
        <KV k={`ret.hub.paid.${side}`} v={<MoneyText value={r.bill_paid} tone="ink" />} />
        <KV k={`ret.hub.due.${side}`} v={<MoneyText value={r.bill_due} tone={Number(r.bill_due) > 0 ? 'ink' : 'muted'} />} />
      </section>

      {r.party_id ? <Khata partyId={r.party_id} kind={r.party_kind} /> : null}

      <div className="flex flex-col gap-2">
        <BiButton text={`ret.hub.go.${side}`} icon={<Undo2 size={22} />} full onClick={onGo} data-testid="ret-hub-go" />
        <BiLabel text="ret.hub.next" size="sm" tone="text-muted" align="center" />
      </div>
    </>
  )
}

/** the person: what stands between them and the shop, and the latest entries (the server's) */
function Khata({ partyId, kind }: { partyId: string; kind: 'dealer' | 'customer' }) {
  const nav = useNavigate()
  const { pick, ur, cls } = useLang()
  const { data: p } = useParty(partyId)
  const { data: st } = useStatement(partyId)
  const small = ur ? cls('sm') : 'text-sm font-semibold'
  if (!p) return null
  const last = st?.rows.filter((x) => !x.reversed).slice(-3).reverse() ?? []
  return (
    <section className="card flex flex-col gap-2" data-testid="ret-hub-khata">
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <BiLabel text="ret.hub.khata" size="sm" tone="text-muted" bold />
          <span className="truncate text-base font-extrabold">{p.name}</span>
          <span className="text-xs text-muted">{pick(`ret.hub.kind.${kind}`)}{p.phone ? <span dir="ltr"> · {p.phone}</span> : null}</span>
        </span>
        <BalanceLabel value={p.balance} />
      </div>
      {last.length ? (
        <>
          <BiLabel text="ret.hub.recent" size="sm" tone="text-muted" bold />
          <div className="flex flex-col gap-1">
            {last.map((x) => (
              <div key={x.entry_id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-ground px-3 py-2 text-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{x.memo ?? x.document_type}</span>
                  <span className="text-xs text-muted" dir="ltr">{fmtDate(x.at)}</span>
                </span>
                <MoneyText value={Number(x.debit) - Number(x.credit)} size="sm" signed />
              </div>
            ))}
          </div>
        </>
      ) : null}
      <button type="button" onClick={() => nav(`/parties/${partyId}`)} className={`tap flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-ink ${small}`} data-testid="ret-hub-open-khata"><BookOpen size={18} />{pick('ret.hub.openKhata')}</button>
    </section>
  )
}
