/** Super admin (product owner only): every customer shop, and "Open a new shop" with the owner's
 *  login, which can be sent on WhatsApp. Owner (2026-10-26): shops are not self-service. */

import { BarChart3, CalendarClock, ChevronRight, Check, CheckCircle2, CreditCard, Image as ImageIcon, KeyRound, MessageCircle, Plus, Store, Trash2, X } from 'lucide-react'
import { withCur } from '@/lib/format'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { BiAlert, BiButton, BiInput, BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { PhoneInput, isMobileOk } from '@/components/FieldInputs'
import { BtnText, Empty, ErrorText, Loading, PageHeader, SearchBox, Sheet, fmtDate, fmtDateTime } from '@/components/ui'
import ListView, { RowBtn, amt, type Col } from '@/components/ListView'
import PinResets from './PinResets'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { fileObjectUrl } from '@/lib/files'
import AppLinkCard, { APP_LINK, SITE } from './AppLinkCard'
import { DEMO_EMPTY, DemoCalls, DemoFields, DemoWa, demoBody, useDemoMessage, type DemoBody } from './DemoCall'
import PlanEndingCard from './PlanEndingCard'
import PriceListCard from './PriceListCard'
import BackupsCard from './BackupsCard'
import { DataWipes } from './ShopDataCard'
import { ModulePicker, PLANS, PlanChip, TradePicker, type AdminShop, type ModuleCatalogue, type PwReq } from './adminShared'
import type { FeeRow } from './FeePayments'
import AdminPricing from './AdminPricing'
import { normalisePhone } from '@/lib/format'
import { waNumber } from '@/lib/phone'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'

interface CityRow { key: string; city: string | null; shops: number; customers: number; frozen: number }
interface BillingOut { bank: { bank_name: string; account_title: string; account_number: string; iban: string; branch: string }; support: { phone: string; whatsapp: string }; schedule: { info_days: number; warn_days: number; urgent_days: number; grace_days: number; snooze_hours: number; late_fee?: number; late_fee_per_day?: number; auto_wa_days?: number; auto_wa_trial_days?: number }; note: { en: string; ur: string; roman: string }; qr_path: string | null; placeholders: boolean }
type DueFilter = 'all' | 'due' | 'locked' | 'unpaid' | 'frozen' | 'bin'
interface Account { label: string; account_name: string; number: string; note: string | null }
interface ShopReq { id: string; name: string; shop_name: string; city: string | null; phone: string; plan: string; note: string | null; source?: string | null; landing?: string | null; created_at: string }
const EMPTY = { shop_name: '', city: '', owner_name: '', phone: '', password: '', locale: 'ur' as 'ur' | 'en', plan: 'trial' as (typeof PLANS)[number], modules: null as string[] | null }
const PASSWORD = () => `ms${Math.floor(1000 + Math.random() * 9000)}${Math.floor(100 + Math.random() * 900)}`

export default function AdminPage() {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const isSuper = useAuth((s) => !!s.me?.user.is_superuser)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [f, setF] = useState(EMPTY)
  const [made, setMade] = useState<{ shop: AdminShop; password: string } | null>(null)
  const [demoD, setDemoD] = useState(DEMO_EMPTY)
  const welcome = useDemoMessage(made?.shop.id ?? null, made?.password)
  const [due, setDue] = useState<DueFilter>('all')
  // ADR-171: one city's shops; null = every city. The counts are the server's
  const [city, setCity] = useState<string | null>(null)
  const [allCities, setAllCities] = useState(false)
  // ADR-205: a customer opens on its own page, with tabs
  const openShop = (s: { id: string }) => nav(`/control/shops/${s.id}`)
  const { data: reqs } = useGet<PwReq[]>(['pw-requests'], isSuper ? '/api/v1/admin/password-requests?open_only=true' : null)
  const { data: shopReqs } = useGet<ShopReq[]>(['shop-requests'], isSuper ? '/api/v1/admin/shop-requests?open_only=true' : null)
  const [fromReq, setFromReq] = useState<string | null>(null)
  const { data: fees } = useGet<FeeRow[]>(['fee-pending'], isSuper ? '/api/v1/admin/fee-payments?status=pending' : null)
  const { data: feeStats } = useGet<{ pending: number; month_total: string; month: string }>(['fee-stats'], isSuper ? '/api/v1/admin/fee-stats' : null)
  const { data: savedAccounts } = useGet<Account[]>(['pay-accounts'], isSuper ? '/api/v1/admin/payment-accounts' : null)
  const [accts, setAccts] = useState<Account[] | null>(null)
  // owner addendum 3: billing settings, manual payments, renewal codes, per-shop grace
  const { data: billing } = useGet<BillingOut>(['billing'], isSuper ? '/api/v1/admin/billing' : null)
  const [bill, setBill] = useState<BillingOut | null>(null)
  const [billOpen, setBillOpen] = useState(false)
  useEffect(() => { if (billOpen && !bill && billing) setBill(JSON.parse(JSON.stringify(billing))) }, [billOpen, bill, billing])
  const saveBilling = useDocMutation<BillingOut, BillingOut>('PUT', () => '/api/v1/admin/billing', (b) => ({ bank: b.bank, support: b.support, schedule: b.schedule, note: b.note }))
  const [acctsOpen, setAcctsOpen] = useState(false)
  const saveAccts = useDocMutation<Account[], Account[]>('PUT', () => '/api/v1/admin/payment-accounts')
  const [proofUrl, setProofUrl] = useState<string | null>(null)
  const inv = useInvalidate()
  const [decided, setDecided] = useState<string[]>([])
  const decide = async (f: FeeRow, action: 'approve' | 'reject', moneyOnly = false) => {
    const note = action === 'reject' ? window.prompt(pick('admin.rejectWhy')) ?? '' : null
    if (action === 'reject' && !note) return
    await api('POST', `/api/v1/admin/fee-payments/${f.id}/${action}`, action === 'approve' ? (moneyOnly ? { apply_order: false } : {}) : { note })
    // the row goes at once; the lists refresh behind it (the shop list can take a few seconds)
    setDecided((d) => [...d, f.id])
    inv('fee-pending', 'fee-stats', 'admin-shops', 'prov-overview', 'prov-shops', 'prov-pays')
  }
  const [params] = useSearchParams()
  const wantShop = params.get('shop')
  const { data, isLoading } = useGet<AdminShop[]>(['admin-shops', q], isSuper ? `/api/v1/admin/shops${q ? `?q=${encodeURIComponent(q)}` : ''}` : null)
  // the bin (ADR-054): customers the super admin deleted, kept until restored
  const { data: binned, isLoading: binLoading } = useGet<AdminShop[]>(['admin-shops', 'bin', q], isSuper ? `/api/v1/admin/shops?deleted=true${q ? `&q=${encodeURIComponent(q)}` : ''}` : null)
  const create = useDocMutation<typeof EMPTY & { request_id?: string | null } & DemoBody, AdminShop>('POST', () => '/api/v1/admin/shops', (x) => ({ ...x, city: x.city || null, phone: normalisePhone(x.phone) }))
  const { data: catalogue } = useGet<ModuleCatalogue>(['module-catalogue'], isSuper ? '/api/v1/admin/modules' : null)
  const owes = (s: AdminShop) => Number(s.fee_due ?? 0) > 0
  const { data: cities } = useGet<CityRow[]>(['admin-cities'], isSuper ? '/api/v1/admin/cities' : null)
  const inCity = (s: AdminShop) => city === null || (s.city_key ?? '') === city
  const shown = (due === 'bin' ? binned ?? [] : (data ?? []).filter((s) => due === 'all' || (due === 'unpaid' ? owes(s) : due === 'due' ? s.plan_status === 'due_soon' || s.plan_status === 'expired' : due === 'frozen' ? !!s.frozen_at : s.plan_status === 'locked'))).filter(inCity)
  const frozenCount = (data ?? []).filter((s) => !!s.frozen_at).length
  const unpaidCount = (data ?? []).filter(owes).length
  const dueCount = (data ?? []).filter((s) => s.plan_status === 'due_soon' || s.plan_status === 'expired').length
  const lockedCount = (data ?? []).filter((s) => s.plan_status === 'locked').length
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  if (!isSuper) return <Navigate to="/" replace />
  // an old link to a shop (`?shop=`) opens its page
  if (wantShop) return <Navigate to={`/control/shops/${wantShop}`} replace />

  // ADR-208: every list as cards or as a table — the table's buttons are the cards' own actions
  const waiting = (fees ?? []).filter((f) => !decided.includes(f.id))
  const feeCols: Col<FeeRow>[] = [
    { key: 'shop', label: 'lv.c.shop', get: (f) => f.shop_name },
    { key: 'amount', label: 'lv.c.amount', get: (f) => amt(f.amount), money: true, main: 0 },
    { key: 'months', label: 'lv.c.months', get: (f) => f.months, num: true },
    { key: 'method', label: 'lv.c.method', get: (f) => f.method },
    { key: 'reference', label: 'lv.c.reference', get: (f) => f.reference, ltr: true },
    { key: 'date', label: 'lv.c.date', get: (f) => f.created_at, date: true },
    { key: 'plan', label: 'lv.c.plan', get: (f) => f.order?.plan, cell: (f) => (f.order ? pick(`fees.pick.pkg.${f.order.plan}`) : null), auto: true },
    { key: 'total', label: 'lv.c.total', get: (f) => (f.order ? amt(f.order.total) : null), money: true, auto: true },
    { key: 'toGet', label: 'lv.c.toGet', get: (f) => (Number(f.fee_due ?? 0) > 0 ? amt(f.fee_due) : null), money: 'get', auto: true },
    { key: 'note', label: 'lv.c.note', get: (f) => f.note, auto: true },
  ]
  const feeActs = (f: FeeRow) => (
    <>
      {f.proof_path ? <RowBtn Icon={ImageIcon} label="admin.proof" onClick={async () => setProofUrl(await fileObjectUrl(f.proof_path!, f.shop_id))} /> : null}
      <RowBtn Icon={Check} label={pick('admin.approveMonths').replace('{{n}}', String(f.months))} onClick={() => void decide(f, 'approve')} solid />
      <RowBtn Icon={X} label="admin.reject" onClick={() => void decide(f, 'reject')} tone="text-del" />
      {f.order ? <RowBtn Icon={CalendarClock} label="admin.order.moneyOnly" onClick={() => void decide(f, 'approve', true)} /> : null}
    </>
  )
  const fromRequest = (r: ShopReq) => { setMade(null); setF({ ...EMPTY, shop_name: r.shop_name, city: r.city ?? '', owner_name: r.name, phone: r.phone.replace(/^0/, ''), plan: (r.plan as (typeof PLANS)[number]) || 'trial', password: PASSWORD() }); setFromReq(r.id); create.reset(); setOpen(true) }
  const shopReqDone = async (r: ShopReq) => { await api('POST', `/api/v1/admin/shop-requests/${r.id}/done`); create.reset() }
  const pwReqDone = async (r: PwReq) => { await api('POST', `/api/v1/admin/password-requests/${r.id}/done`); create.reset() }
  const waLink = (phone: string) => (
    <a href={`https://wa.me/${waNumber(phone)}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" onClick={(e) => e.stopPropagation()} className="tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-wa-fill text-white"><MessageCircle size={16} /></a>
  )
  const shopReqCols: Col<ShopReq>[] = [
    { key: 'shop', label: 'lv.c.shop', get: (r) => r.shop_name },
    { key: 'city', label: 'lv.c.city', get: (r) => r.city },
    { key: 'person', label: 'lv.c.name', get: (r) => r.name },
    { key: 'phone', label: 'lv.c.phone', get: (r) => r.phone, ltr: true, main: 0 },
    { key: 'plan', label: 'lv.c.plan', get: (r) => r.plan },
    { key: 'date', label: 'lv.c.date', get: (r) => r.created_at, date: true },
    { key: 'from', label: 'lv.c.cameFrom', get: (r) => (r.source ? `${r.source}${r.landing && r.landing !== '/welcome' ? ` · ${r.landing}` : ''}` : null), ltr: true, auto: true },
    { key: 'note', label: 'lv.c.note', get: (r) => r.note, auto: true },
  ]
  const shopReqActs = (r: ShopReq) => (
    <>
      <RowBtn Icon={Store} label="admin.newShop" onClick={() => fromRequest(r)} solid />
      {waLink(r.phone)}
      <RowBtn Icon={Check} label="admin.markDone" onClick={() => void shopReqDone(r)} />
    </>
  )
  const pwCols: Col<PwReq>[] = [
    { key: 'person', label: 'lv.c.name', get: (r) => r.name },
    { key: 'shop', label: 'lv.c.shop', get: (r) => r.shop_name },
    { key: 'phone', label: 'lv.c.phone', get: (r) => r.phone, ltr: true, main: 0 },
    { key: 'date', label: 'lv.c.date', get: (r) => r.created_at, date: true },
  ]
  const pwActs = (r: PwReq) => (
    <>
      <RowBtn Icon={KeyRound} label="admin.setPassword" onClick={() => nav(`/control/shops/${r.shop_id}?tab=logins&pw=${r.id}`)} solid />
      <RowBtn Icon={Check} label="admin.markDone" onClick={() => void pwReqDone(r)} />
    </>
  )
  const shopCols: Col<AdminShop>[] = [
    { key: 'shop', label: 'lv.c.shop', get: (s) => s.name },
    { key: 'city', label: 'lv.c.city', get: (s) => s.city },
    { key: 'owner', label: 'lv.c.owner', get: (s) => s.owner_name },
    { key: 'phone', label: 'lv.c.phone', get: (s) => s.owner_phone, ltr: true },
    { key: 'plan', label: 'lv.c.plan', get: (s) => s.plan, cell: (s) => (
      <span className="inline-flex flex-wrap items-center gap-1">
        <PlanChip s={s} />
        {s.frozen_at ? <span className="rounded-full bg-[#2563EB]/15 px-2 py-0.5 text-xs font-bold text-[#1D4ED8]">{pick('admin.freeze.chip')}</span> : null}
      </span>
    ), main: 0 },
    { key: 'daysLeft', label: 'lv.c.daysLeft', get: (s) => s.days_left, num: true },
    { key: 'fee', label: 'lv.c.fee', get: (s) => (Number(s.monthly_fee) ? amt(s.monthly_fee) : null), money: true },
    { key: 'toGet', label: 'lv.c.toGet', get: (s) => (Number(s.fee_due ?? 0) > 0 ? amt(s.fee_due) : null), money: 'get', auto: true },
    { key: 'branches', label: 'lv.c.branches', get: (s) => s.branches, num: true, off: true },
    { key: 'added', label: 'lv.c.added', get: (s) => s.created_at, date: true, off: true },
  ]

  const share = made
    ? `https://wa.me/${waNumber((made.shop.owner_phone ?? ''))}?text=${encodeURIComponent(
        `${made.shop.name}\nMobile Shop app\nLogin: ${made.shop.owner_phone}\nPassword: ${made.password}\n${SITE}\nAndroid app: ${APP_LINK}`,
      )}`
    : ''

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="admin.title"
        help={<Help term="admin.page" />}
        right={
          <button type="button" aria-label={pick('admin.newShop')} onClick={() => { setMade(null); setF(EMPTY); setDemoD(DEMO_EMPTY); create.reset(); setOpen(true) }} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-add-fill px-2 py-1 text-white">
            <Plus size={20} />
            <BtnText k="admin.newShop" />
          </button>
        }
      />
      <BiLabel text="admin.only" size="sm" tone="text-muted" />
      {/* docs/28: the business view — income, channels, time left, usage, keys */}
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => nav('/control/business')} className="tap hero flex flex-1 items-center gap-3 px-5 py-4 text-start" data-testid="open-business">
          <span className="well h-11 w-11 shrink-0 bg-white/15"><BarChart3 size={20} /></span>
          <span className="flex-1 text-base font-extrabold">{pick('prov.open')}</span>
          <ChevronRight size={20} className="rtl:rotate-180" />
        </button>
        <Help term="admin.business" size="sm" />
      </div>
      <DemoCalls />
      <AppLinkCard />
      <PlanEndingCard />
      <PriceListCard />
      <BackupsCard />
      <section className="card flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <span className="well h-10 w-10 shrink-0 bg-emerald-tint text-emerald-deep"><CreditCard size={20} /></span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-1"><BiLabel text="admin.feesTitle" size="md" bold /><Help term="admin.fees" size="sm" /></span>
            <span className="flex items-center gap-1 text-xs text-muted"><span>{pick('admin.thisMonth')} <span className="num" dir="ltr">{withCur(Number(feeStats?.month_total ?? 0).toLocaleString('en-US'))}</span> · {pick('admin.pendingN').replace('{{n}}', String(feeStats?.pending ?? 0))}</span><Help term="admin.feesMonth" size="sm" /></span>
          </span>
        </div>
        {/* on their own row: beside the title they squeezed it into a narrow column on a phone */}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setAccts(savedAccounts ? savedAccounts.map((a) => ({ ...a })) : []); setAcctsOpen(true) }} className={`tap rounded-full border border-line px-3 py-1.5 text-xs font-bold ${ur ? cls('sm') : ''}`}>{pick('admin.accounts')}</button>
          <button type="button" onClick={() => { if (billing) setBill(JSON.parse(JSON.stringify(billing))); setBillOpen(true) }} className={`tap rounded-full px-3 py-1.5 text-xs font-bold ${billing?.placeholders ? 'bg-payable-tint text-payable' : 'border border-line'} ${ur ? cls('sm') : ''}`} data-testid="billing-open">{pick('admin.billing')}</button>
          <AdminPricing />
        </div>
        {waiting.length ? (
          <ListView id="control-fees-waiting" bare rows={waiting} cols={feeCols} rowKey={(f) => f.id} actions={feeActs}>
          {(list) => (
          <div className="divide-y divide-line">
            {list.map((f) => (
              <div key={f.id} className="flex flex-col gap-1.5 py-3">
                <div className="flex items-center gap-2">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-bold">{f.shop_name}</span>
                    <span className="text-xs text-muted" dir="ltr">{f.method}{f.reference ? ` · ${f.reference}` : ''} · {f.months} {pick(f.months === 1 ? 'admin.month' : 'admin.months')} · {fmtDate(f.created_at)}</span>
                  </span>
                  <span className="num text-lg" dir="ltr">{withCur(Number(f.amount).toLocaleString('en-US'))}</span>
                </div>
                {f.note ? <span className="text-sm text-muted">{f.note}</span> : null}
                {f.order ? (
                  <div className={`flex flex-col gap-0.5 rounded-xl bg-ground px-3 py-2 ${ur ? cls('sm') : 'text-xs font-semibold'}`} data-testid="fee-order">
                    <span>{pick('admin.order.pkg')}: <b>{pick(`fees.pick.pkg.${f.order.plan}`)}</b>{f.order.extras.map((k) => ` + ${pick(`modules.${k}`)}`).join('')} · {f.order.years ? pick(f.order.years === 1 ? 'fees.pick.year' : 'fees.pick.years').replace('{{n}}', String(f.order.years)) : pick('fees.pick.month1')}{f.order.discount_pct ? ` · ${pick('fees.pick.off').replace('{{n}}', String(f.order.discount_pct))}` : ''}</span>
                    <span>{pick('admin.order.total')}: <span className="num" dir="ltr">{withCur(Number(f.order.total).toLocaleString('en-US'))}</span></span>
                    {Number(f.amount) < Number(f.order.total) + Number(f.fee_due ?? 0) ? <span className="text-payable">{pick('admin.order.short')}</span> : null}
                  </div>
                ) : null}
                {Number(f.fee_due ?? 0) > 0 ? <span className={`rounded-xl bg-payable-tint px-3 py-2 font-semibold text-payable ${ur ? cls('sm') : 'text-xs'}`}>{pick('admin.credit.clearsFirst').replace('{{n}}', withCur(Number(f.fee_due).toLocaleString('en-US')))}</span> : null}
                <div className="flex gap-2">
                  {f.proof_path ? <button type="button" onClick={async () => setProofUrl(await fileObjectUrl(f.proof_path!, f.shop_id))} className="tap flex h-10 items-center gap-1 rounded-xl border border-line px-3 text-xs font-bold"><ImageIcon size={16} /> {pick('admin.proof')}</button> : null}
                  <button type="button" onClick={() => decide(f, 'approve')} className="tap flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald text-sm font-bold text-white"><Check size={16} /> {pick('admin.approveMonths').replace('{{n}}', String(f.months))}</button>
                  <button type="button" onClick={() => decide(f, 'reject')} className="tap flex h-10 items-center gap-1 rounded-xl border border-line px-3 text-sm font-bold text-payable"><X size={16} /> {pick('admin.reject')}</button>
                </div>
                {f.order ? <button type="button" onClick={() => decide(f, 'approve', true)} className={`tap flex min-h-9 items-center justify-center rounded-xl border border-line px-3 font-bold text-muted ${ur ? cls('sm') : 'text-xs'}`} data-testid="fee-money-only">{pick('admin.order.moneyOnly')}</button> : null}
              </div>
            ))}
          </div>
          )}
          </ListView>
        ) : <BiLabel text="admin.noFees" size="sm" tone="text-muted" />}
      </section>
      <Sheet open={billOpen} onClose={() => setBillOpen(false)} title="admin.billing">
        {bill ? (
          <div className="flex flex-col gap-3" data-testid="billing-sheet">
            <span className="flex items-center gap-1"><BiLabel text="admin.billingHint" size="sm" tone="text-muted" /><Help term="admin.billing" size="sm" /></span>
            {bill.placeholders ? <BiAlert text="admin.placeholders" kind="info" /> : null}
            {([{ k: 'bank_name', label: 'admin.bankName', help: 'admin.bill.bankName' }, { k: 'account_title', label: 'admin.accountTitle', help: 'admin.bill.accountTitle' }, { k: 'account_number', label: 'admin.accountNumber', help: 'admin.bill.accountNumber' }, { k: 'iban', label: 'admin.iban', help: 'admin.bill.iban' }, { k: 'branch', label: 'admin.branch', help: 'admin.bill.branch' }] as const).map(({ k, label, help }) => (
              <BiInput key={k} label={label} help={<Help term={help} size="sm" />} value={bill.bank[k] ?? ''} onChange={(e) => setBill({ ...bill, bank: { ...bill.bank, [k]: e.target.value } })} dir="ltr" />
            ))}
            <div className="grid grid-cols-2 gap-2">
              <BiInput label="admin.supportPhone" help={<Help term="admin.bill.supportPhone" size="sm" />} value={bill.support.phone ?? ''} onChange={(e) => setBill({ ...bill, support: { ...bill.support, phone: e.target.value } })} dir="ltr" />
              <BiInput label="admin.supportWa" help={<Help term="admin.bill.supportWa" size="sm" />} value={bill.support.whatsapp ?? ''} onChange={(e) => setBill({ ...bill, support: { ...bill.support, whatsapp: e.target.value } })} dir="ltr" />
            </div>
            <span className="flex items-center gap-1"><BiLabel text="admin.schedule" size="md" bold /><Help term="admin.bill.schedule" size="sm" /></span>
            <div className="grid grid-cols-2 gap-2">
              {([{ k: 'info_days', label: 'admin.infoDays', help: 'admin.bill.infoDays' }, { k: 'warn_days', label: 'admin.warnDays', help: 'admin.bill.warnDays' }, { k: 'urgent_days', label: 'admin.urgentDays', help: 'admin.bill.urgentDays' }, { k: 'grace_days', label: 'admin.graceDays', help: 'admin.bill.graceDays' }, { k: 'snooze_hours', label: 'admin.snoozeHours', help: 'admin.bill.snoozeHours' }, { k: 'late_fee', label: 'admin.lateFee', help: 'admin.bill.lateFee' }, { k: 'late_fee_per_day', label: 'admin.lateFeeDay', help: 'admin.bill.lateFeeDay' }, { k: 'auto_wa_days', label: 'admin.autoWaDays', help: 'admin.bill.autoWaDays' }, { k: 'auto_wa_trial_days', label: 'admin.autoWaTrialDays', help: 'admin.bill.autoWaTrialDays' }] as const).map(({ k, label, help }) => (
                <BiInput key={k} label={label} help={<Help term={help} size="sm" />} type="number" inputMode="numeric" min={0} value={String(bill.schedule[k] ?? 0)} onChange={(e) => setBill({ ...bill, schedule: { ...bill.schedule, [k]: Number(e.target.value) } })} className="num" />
              ))}
            </div>
            <BiInput label={{ en: 'Note (English)', ur: 'نوٹ (انگریزی)', roman: 'Note (English)' }} help={<Help term="admin.bill.note" size="sm" />} value={bill.note.en ?? ''} onChange={(e) => setBill({ ...bill, note: { ...bill.note, en: e.target.value } })} />
            <BiInput label={{ en: 'Note (Urdu)', ur: 'نوٹ (اردو)', roman: 'Note (Urdu)' }} help={<Help term="admin.bill.note" size="sm" />} value={bill.note.ur ?? ''} onChange={(e) => setBill({ ...bill, note: { ...bill.note, ur: e.target.value } })} dir="rtl" />
            <BiInput label={{ en: 'Note (Roman)', ur: 'نوٹ (رومن)', roman: 'Note (Roman)' }} help={<Help term="admin.bill.note" size="sm" />} value={bill.note.roman ?? ''} onChange={(e) => setBill({ ...bill, note: { ...bill.note, roman: e.target.value } })} />
            <ErrorText error={saveBilling.error} />
            <BiButton text="common.save" full loading={saveBilling.isPending} onClick={async () => { await saveBilling.mutateAsync(bill); inv('billing'); setBillOpen(false) }} />
          </div>
        ) : null}
      </Sheet>
      <Sheet open={!!proofUrl} onClose={() => setProofUrl(null)} title="admin.proof">
        {proofUrl ? <img src={proofUrl} alt="" className="max-h-[70vh] w-full rounded-2xl object-contain" /> : null}
      </Sheet>
      <Sheet open={acctsOpen} onClose={() => setAcctsOpen(false)} title="admin.accounts">
        {accts ? (
          <div className="flex flex-col gap-3">
            <span className="flex items-center gap-1"><BiLabel text="admin.accountsHint" size="sm" tone="text-muted" /><Help term="admin.accounts" size="sm" /></span>
            {accts.map((a, i) => (
              <div key={i} className="card flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <BiInput label="admin.acctLabel" help={<Help term="admin.acct.label" size="sm" />} value={a.label} onChange={(e) => setAccts(accts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} maxLength={40} />
                  <BiInput label="admin.acctName" help={<Help term="admin.acct.name" size="sm" />} value={a.account_name} onChange={(e) => setAccts(accts.map((x, j) => (j === i ? { ...x, account_name: e.target.value } : x)))} maxLength={80} />
                </div>
                <BiInput label="admin.acctNumber" help={<Help term="admin.acct.number" size="sm" />} value={a.number} onChange={(e) => setAccts(accts.map((x, j) => (j === i ? { ...x, number: e.target.value } : x)))} maxLength={60} dir="ltr" className="num" />
                <div className="flex items-end gap-2">
                  <div className="flex-1"><BiInput label="admin.acctNote" help={<Help term="admin.acct.note" size="sm" />} value={a.note ?? ''} onChange={(e) => setAccts(accts.map((x, j) => (j === i ? { ...x, note: e.target.value || null } : x)))} maxLength={120} /></div>
                  <button type="button" aria-label={pick('crud.delete')} onClick={() => setAccts(accts.filter((_, j) => j !== i))} className="tap mb-1 flex h-12 w-12 items-center justify-center rounded-2xl border border-line text-payable"><Trash2 size={18} /></button>
                </div>
              </div>
            ))}
            <BiButton text="admin.addAccount" icon={<Plus size={20} />} variant="secondary" full onClick={() => setAccts([...accts, { label: '', account_name: '', number: '', note: null }])} />
            <ErrorText error={saveAccts.error} />
            <BiButton text="common.save" full loading={saveAccts.isPending} disabled={accts.some((a) => !a.label.trim() || a.number.trim().length < 3)} onClick={async () => { await saveAccts.mutateAsync(accts); inv('pay-accounts'); setAcctsOpen(false) }} />
          </div>
        ) : null}
      </Sheet>
      {shopReqs?.length ? (
        <section className="flex flex-col gap-2">
          <span className="flex items-center gap-1"><BiLabel text="admin.shopRequests" size="md" bold /><Help term="admin.shopRequests" size="sm" /></span>
          <ListView id="control-shop-requests" bare rows={shopReqs} cols={shopReqCols} rowKey={(r) => r.id} actions={shopReqActs}>
          {(list) => (
          <div className="card divide-y divide-line p-0">
            {list.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="well h-10 w-10 shrink-0 bg-emerald-tint text-emerald-deep"><Store size={18} /></span>
                <span className="flex min-w-0 flex-1 basis-[calc(100%-3.25rem)] flex-col">
                  <span className="truncate text-[15px] font-bold">{r.shop_name}{r.city ? <span className="font-medium text-muted"> · {r.city}</span> : null}</span>
                  <span className="truncate text-xs text-muted" dir="ltr">{r.name} · {r.phone} · {r.plan} · {fmtDate(r.created_at)}</span>
                  {r.note ? <span className="text-xs text-muted">{r.note}</span> : null}
                  {r.source ? <span className="text-xs font-semibold text-emerald-deep" data-testid="req-source">{pick('admin.reqFrom')} <span dir="ltr">{r.source}{r.landing && r.landing !== '/welcome' ? ` · ${r.landing}` : ''}</span></span> : null}
                </span>
                <button type="button" onClick={() => fromRequest(r)} className="tap ms-[3.25rem] rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-ground">{pick('admin.newShop')}</button>
                <a href={`https://wa.me/${waNumber(r.phone)}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="tap flex h-9 w-9 items-center justify-center rounded-full bg-wa-fill text-white"><MessageCircle size={16} /></a>
                <button type="button" aria-label={pick('admin.markDone')} onClick={() => void shopReqDone(r)} className="tap flex h-9 w-9 items-center justify-center rounded-full border border-line text-emerald"><Check size={16} /></button>
              </div>
            ))}
          </div>
          )}
          </ListView>
        </section>
      ) : null}
      {/* owner 2026-11-27 (ADR-148): shops that forgot their security PIN */}
      <PinResets on={isSuper} />
      {reqs?.length ? (
        <section className="flex flex-col gap-2">
          <span className="flex items-center gap-1"><BiLabel text="admin.pwRequests" size="md" bold /><Help term="admin.pwRequests" size="sm" /></span>
          <ListView id="control-pw-requests" bare rows={reqs} cols={pwCols} rowKey={(r) => r.id} actions={pwActs}>
          {(list) => (
          <div className="card divide-y divide-line p-0">
            {list.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="well h-10 w-10 shrink-0 bg-payable-tint text-payable"><KeyRound size={18} /></span>
                <span className="flex min-w-0 flex-1 basis-[calc(100%-3.25rem)] flex-col">
                  <span className="truncate text-[15px] font-bold">{r.name} · {r.shop_name}</span>
                  <span className="text-xs text-muted" dir="ltr">{r.phone} · {fmtDate(r.created_at)}</span>
                </span>
                <button type="button" onClick={() => nav(`/control/shops/${r.shop_id}?tab=logins&pw=${r.id}`)} className={`tap ms-[3.25rem] rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-ground`}>{pick('admin.setPassword')}</button>
                <button type="button" aria-label={pick('admin.markDone')} onClick={() => void pwReqDone(r)} className="tap flex h-9 w-9 items-center justify-center rounded-full border border-line text-emerald"><Check size={16} /></button>
              </div>
            ))}
          </div>
          )}
          </ListView>
        </section>
      ) : null}
      <SearchBox value={q} onChange={setQ} placeholder="common.search" />
      <div className="flex flex-wrap gap-1.5">
        {([['all', pick('common.all'), data?.length ?? 0], ['due', pick('admin.feesDue'), dueCount], ['locked', pick('admin.locked'), lockedCount], ['unpaid', pick('admin.credit.filter'), unpaidCount], ['frozen', pick('admin.freeze.filter'), frozenCount], ['bin', pick('admin.bin.filter'), binned?.length ?? 0]] as const).map(([k, label, n]) => (
          <button key={k} type="button" aria-pressed={due === k} onClick={() => setDue(k)} className={`tap h-10 rounded-full border-2 px-3.5 font-bold ${due === k ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[13px]'}`}>
            {label} <span className="num">{n}</span>
          </button>
        ))}
        <Help term="admin.filter" size="sm" />
      </div>
      {cities && cities.length > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="city-filter">
          <span className={`font-bold text-muted ${ur ? cls('sm') : 'text-[13px]'}`}>{pick('admin.city.label')}</span>
          <button type="button" aria-pressed={city === null} onClick={() => setCity(null)} className={`tap h-9 rounded-full border-2 px-3 font-bold ${city === null ? 'border-emerald bg-emerald-tint text-emerald-deep' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[13px]'}`} data-testid="city-all">
            {pick('admin.city.all')} <span className="num">{cities.reduce((a, c) => a + c.shops, 0)}</span>
          </button>
          {(allCities ? cities : cities.slice(0, 8)).map((c) => (
            <button key={c.key} type="button" aria-pressed={city === c.key} onClick={() => setCity(city === c.key ? null : c.key)} className={`tap h-9 rounded-full border-2 px-3 font-bold ${city === c.key ? 'border-emerald bg-emerald-tint text-emerald-deep' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[13px]'}`} data-testid={`city-${c.key || 'none'}`}>
              {c.city ?? pick('admin.city.none')} <span className="num">{c.shops}</span>
            </button>
          ))}
          {cities.length > 8 ? <button type="button" onClick={() => setAllCities(!allCities)} className={`tap h-9 px-2 font-bold text-emerald-deep underline ${ur ? cls('sm') : 'text-[13px]'}`} data-testid="city-more">{pick(allCities ? 'admin.city.less' : 'admin.city.more')}</button> : null}
          <Help term="admin.cityFilter" size="sm" />
        </div>
      ) : null}
      <span className="flex items-center gap-1"><BiLabel text="admin.shops" size="md" bold /><Help term="admin.shops" size="sm" /></span>
      {(due === 'bin' ? binLoading : isLoading) ? <Loading /> : !shown.length ? <Empty text="admin.none" /> : (
        <ListView id="control-shops" rows={shown} cols={shopCols} rowKey={(s) => s.id} onOpen={openShop} dim={(s) => !!s.deleted_at}>
        {(list) => (
        <div className="card divide-y divide-line p-0">
          {list.map((s) => (
            <button key={s.id} type="button" onClick={() => openShop(s)} className="tap flex w-full items-center gap-3 px-4 py-3 text-start">
              <span className="well h-11 w-11 shrink-0 bg-emerald-tint text-emerald-deep"><Store size={20} /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-bold">{s.name}{s.city ? <span className="font-medium text-muted"> · {s.city}</span> : null}</span>
                <span className="truncate text-xs text-muted" dir="ltr">{s.owner_name} · {s.owner_phone}{s.branches > 1 ? ` · ${s.branches} ${pick('admin.branches')}` : ''}</span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <PlanChip s={s} />
                {s.frozen_at ? <span className="rounded-full bg-[#2563EB]/15 px-2 py-0.5 text-xs font-bold text-[#1D4ED8]" data-testid="frozen-chip">{pick('admin.freeze.chip')}</span> : null}
                {Number(s.fee_due ?? 0) > 0 ? <span className="rounded-full bg-payable-tint px-2 py-0.5 text-xs font-bold text-payable" data-testid="fee-due-chip">{pick('admin.credit.chip')} <span className="num" dir="ltr">{withCur(Number(s.fee_due).toLocaleString('en-US'))}</span></span> : null}
                <span className="text-xs text-muted">{Number(s.monthly_fee) ? <span className="num" dir="ltr">{withCur(Number(s.monthly_fee).toLocaleString('en-US'))}/{pick('admin.month')}</span> : pick('admin.noFee')}</span>
              </span>
            </button>
          ))}
        </div>
        )}
        </ListView>
      )}

      {due === 'bin' ? <DataWipes /> : null}


      <Sheet open={open} onClose={() => setOpen(false)} title={made ? 'admin.created' : 'admin.newShop'}>
        {made ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col items-center gap-1 rounded-3xl bg-sell px-4 py-5 text-sell-fg">
              <CheckCircle2 size={28} />
              <span className="text-lg font-extrabold">{made.shop.name}</span>
            </div>
            <span className="flex items-center gap-1"><BiLabel text="admin.giveDetails" size="md" bold /><Help term="admin.giveDetails" size="sm" /></span>
            <div className="card flex flex-col gap-1" dir="ltr">
              <span className="text-sm text-muted">{pick('auth.phone')}</span>
              <span className="num text-xl">{made.shop.owner_phone}</span>
              <span className="mt-2 text-sm text-muted">{pick('auth.password')}</span>
              <span className="num text-xl">{made.password}</span>
            </div>
            {made.shop.demo_call_at ? <span className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 text-sm font-bold" data-testid="made-call"><CalendarClock size={18} className="text-emerald-deep" /><BiLabel text="demo.title" size="sm" bold /><span className="num ms-auto" dir="ltr">{fmtDateTime(made.shop.demo_call_at)}</span></span> : null}
            {/* ADR-204: the server writes the words; the password is put in them once, never kept */}
            {welcome.msg ? <DemoWa msg={welcome.msg} testid="made-wa" /> : (
              <a href={share} target="_blank" rel="noopener noreferrer" className="tap flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-wa-fill font-bold text-white">
                <MessageCircle size={20} /> {pick('admin.sendWhatsapp')}
              </a>
            )}
            <BiButton text="admin.another" icon={<Plus size={20} />} variant="secondary" full onClick={() => { setMade(null); setF(EMPTY); setDemoD(DEMO_EMPTY); create.reset() }} />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <BiInput label="auth.shopName" help={<Help term="admin.shopName" size="sm" />} value={f.shop_name} onChange={set('shop_name')} />
            <BiInput label="auth.city" help={<Help term="admin.city" size="sm" />} value={f.city} onChange={set('city')} />
            <BiInput label="admin.ownerName" help={<Help term="admin.ownerName" size="sm" />} value={f.owner_name} onChange={set('owner_name')} />
            <PhoneInput label="admin.ownerPhone" value={f.phone} onChange={(phone) => setF({ ...f, phone })} help={<Help term="admin.ownerPhone" size="sm" />} />
            <BiInput label="admin.password" help={<Help term="admin.password" size="sm" />} value={f.password} onChange={set('password')} minLength={6} />
            <span className="flex items-center gap-1"><BiLabel text="admin.language" size="md" tone="text-muted" /><Help term="admin.language" size="sm" /></span>
            <BiSegmented<'ur' | 'en'> value={f.locale} onChange={(locale) => setF({ ...f, locale })} options={[{ value: 'ur', text: { en: 'Urdu', ur: 'اردو', roman: 'Urdu' } }, { value: 'en', text: { en: 'English', ur: 'انگریزی', roman: 'English' } }]} />
            <span className="flex items-center gap-1"><BiLabel text="admin.planTitle" size="md" tone="text-muted" /><Help term="admin.plans" size="sm" /></span>
            <BiSegmented<(typeof PLANS)[number]> value={f.plan} onChange={(plan) => setF({ ...f, plan, modules: null })} options={PLANS.map((p) => ({ value: p, text: { en: p, ur: p, roman: p } }))} />
            <TradePicker catalogue={catalogue} plan={f.plan} value={f.modules} onChange={(modules) => setF({ ...f, modules })} />
            <ModulePicker catalogue={catalogue} plan={f.plan} value={f.modules} onChange={(modules) => setF({ ...f, modules })} />
            <DemoFields value={demoD} onChange={setDemoD} />
            <ErrorText error={create.error} />
            <BiButton
              text="admin.newShop"
              icon={<Store size={20} />}
              full
              loading={create.isPending}
              disabled={f.shop_name.trim().length < 2 || f.owner_name.trim().length < 2 || !isMobileOk(f.phone) || f.password.length < 6 || (demoD.on && !demoD.date)}
              onClick={async () => {
                const shop = await create.mutateAsync({ ...f, request_id: fromReq, ...demoBody(demoD) })
                setFromReq(null)
                setMade({ shop, password: f.password })
              }}
            />
          </div>
        )}
      </Sheet>
    </div>
  )
}
