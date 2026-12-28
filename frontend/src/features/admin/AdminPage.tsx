/** Super admin (product owner only): every customer shop, and "Open a new shop" with the owner's
 *  login, which can be sent on WhatsApp. Owner (2026-10-26): shops are not self-service. */

import { BarChart3, CalendarClock, ChevronRight, Check, CheckCircle2, CreditCard, GitBranch, Image as ImageIcon, KeyRound, LogIn, MessageCircle, Plus, Store, Trash2, X } from 'lucide-react'
import {isoDay, withCur } from '@/lib/format'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { BiAlert, BiButton, BiInput, BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { PhoneInput, isMobileOk } from '@/components/FieldInputs'
import { BtnText, Empty, ErrorText, Loading, PageHeader, SearchBox, Sheet, fmtDate, fmtDateTime } from '@/components/ui'
import PinResets from './PinResets'
import { useAuth, type MeOut } from '@/lib/auth'
import { api, get } from '@/lib/api'
import { fileObjectUrl } from '@/lib/files'
import AppLinkCard, { APP_LINK, SITE } from './AppLinkCard'
import AdminDealCard from './AdminDealCard'
import FeeReceipt from '@/components/FeeReceipt'
import FeeCreditCard from './FeeCreditCard'
import RenewalInvoice from './RenewalInvoice'
import LoginCard from './LoginCard'
import { DEMO_EMPTY, DemoCallCard, DemoCalls, DemoFields, DemoWa, demoBody, useDemoMessage, type DemoBody } from './DemoCall'
import PlanEndingCard from './PlanEndingCard'
import PriceListCard from './PriceListCard'
import BackupsCard from './BackupsCard'
import ShopBinCard from './ShopBinCard'
import ShopDataCard, { DataWipes } from './ShopDataCard'
import ShopFreezeCard from './ShopFreezeCard'
import AdminCredentials from './AdminCredentials'
import AdminPricing from './AdminPricing'
import { normalisePhone } from '@/lib/format'
import { waNumber } from '@/lib/phone'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'

interface CityRow { key: string; city: string | null; shops: number; customers: number; frozen: number }
interface AdminShop { id: string; organisation_id: string; name: string; city: string | null; city_key?: string; owner_name: string | null; owner_phone: string | null; users: number; branches: number; created_at: string; plan: string; plan_expires_at: string | null; days_left: number | null; monthly_fee: string; signup_source?: string | null; fee_note: string | null; plan_status: 'unlimited' | 'ok' | 'due_soon' | 'expired' | 'locked'; modules: string[]; modules_custom: boolean; grace_days?: number | null; fee_due?: string; fee_deal?: { plan: string; price: string; months: number | null; months_left: number | null; note: string | null } | null; deleted_at?: string | null; deleted_reason?: string | null; frozen_at?: string | null; frozen_reason?: string | null; demo_call_at?: string | null; demo_note?: string | null }
interface BillingOut { bank: { bank_name: string; account_title: string; account_number: string; iban: string; branch: string }; support: { phone: string; whatsapp: string }; schedule: { info_days: number; warn_days: number; urgent_days: number; grace_days: number; snooze_hours: number; late_fee?: number; late_fee_per_day?: number; auto_wa_days?: number; auto_wa_trial_days?: number }; note: { en: string; ur: string; roman: string }; qr_path: string | null; placeholders: boolean }
type DueFilter = 'all' | 'due' | 'locked' | 'unpaid' | 'frozen' | 'bin'
interface Account { label: string; account_name: string; number: string; note: string | null }
interface FeeRow { id: string; shop_id: string; shop_name: string; plan: string; amount: string; method: string; reference: string | null; proof_path: string | null; months: number; note: string | null; status: string; decision_note: string | null; created_at: string; paid_on?: string | null; receipt_no?: string | null; to_dues?: string; fee_due?: string; order?: { plan: string; months: number; years: number; discount_pct: number; total: string; extras: string[] } | null }
interface ShopReq { id: string; name: string; shop_name: string; city: string | null; phone: string; plan: string; note: string | null; source?: string | null; landing?: string | null; created_at: string }
interface PwReq { id: string; shop_id: string; shop_name: string; user_id: string; name: string; phone: string; role: string; sent_to: string; created_at: string }
const PLANS = ['trial', 'basic', 'pro', 'chain'] as const
const EMPTY = { shop_name: '', city: '', owner_name: '', phone: '', password: '', locale: 'ur' as 'ur' | 'en', plan: 'trial' as (typeof PLANS)[number], modules: null as string[] | null }
const PASSWORD = () => `ms${Math.floor(1000 + Math.random() * 9000)}${Math.floor(100 + Math.random() * 900)}`
interface ModuleCatalogue { modules: Record<string, { en: string; ur: string }>; plans: Record<string, string[]> }

/** ADR-122: what the shop trades, as three plain ticks. They write the same module list the
 *  server already reads (`accessories`, `laptops`, and `no_mobiles` for "no mobiles") — the first
 *  change turns "follow the plan" into a hand-picked list. One line always stays on. */
const TRADE = ['mobiles', 'laptops', 'accessories'] as const
const TRADE_KEYS = ['no_mobiles', 'laptops', 'accessories']
function TradePicker({ catalogue, plan, value, onChange }: { catalogue: ModuleCatalogue | undefined; plan: string; value: string[] | null; onChange: (v: string[] | null) => void }) {
  const { pick, ur, cls } = useLang()
  if (!catalogue) return null
  const list = value ?? catalogue.plans[plan] ?? []
  const on = { mobiles: !list.includes('no_mobiles'), laptops: list.includes('laptops'), accessories: list.includes('accessories') }
  const count = TRADE.filter((l) => on[l]).length
  const toggle = (l: (typeof TRADE)[number]) => {
    const key = l === 'mobiles' ? 'no_mobiles' : l
    const has = list.includes(key)
    let next = has ? list.filter((k) => k !== key) : [...list, key]
    // owner 2026-12-02 (ADR-163): a shop left with accessories only has nothing to repair, so
    // Repairs goes off with the tick; it comes back with Mobiles or Laptops when the package has it.
    // The module list below still lets the provider tick it by hand.
    const devices = !next.includes('no_mobiles') || next.includes('laptops')
    if (!devices) next = next.filter((k) => k !== 'repairs')
    else if (!on.mobiles && !on.laptops && (catalogue.plans[plan] ?? []).includes('repairs') && !next.includes('repairs')) next = [...next, 'repairs']
    onChange(next)
  }
  const noRepairs = !on.mobiles && !on.laptops && !list.includes('repairs')
  return (
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-ink p-3" data-testid="trade-picker">
      <span className="flex items-center gap-1"><BiLabel text="admin.trade.title" size="md" bold /><Help term="admin.trade" size="sm" /></span>
      <BiLabel text="admin.trade.hint" size="sm" tone="text-muted" />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {TRADE.map((l) => (
          <label key={l} className={`flex min-h-12 items-center gap-3 rounded-2xl border-2 px-3 py-2 ${on[l] ? 'border-emerald bg-emerald-tint/50' : 'border-line bg-surface'}`}>
            <input type="checkbox" checked={on[l]} disabled={on[l] && count === 1} onChange={() => toggle(l)} className="h-6 w-6 accent-[rgb(var(--emerald))]" data-testid={`trade-${l}`} />
            <span className={`flex-1 font-bold ${ur ? cls('sm') : 'text-sm'}`}>{pick(`pkg.line.${l}`)}</span>
          </label>
        ))}
      </div>
      {noRepairs ? <span className={`rounded-xl bg-ground px-3 py-2 text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`} data-testid="trade-no-repairs">{pick('admin.trade.noRepairs')}</span> : null}
    </div>
  )
}

/** "Follow the plan" (its defaults shown greyed) or a hand-picked list of modules */
function ModulePicker({ catalogue, plan, value, onChange }: { catalogue: ModuleCatalogue | undefined; plan: string; value: string[] | null; onChange: (v: string[] | null) => void }) {
  const { pick, ur, cls } = useLang()
  if (!catalogue) return null
  const defaults = catalogue.plans[plan] ?? []
  const custom = value !== null
  const shown = value ?? defaults
  const toggle = (k: string) => onChange(shown.includes(k) ? shown.filter((x) => x !== k) : [...shown, k])
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5">
        <input type="checkbox" checked={!custom} onChange={(e) => onChange(e.target.checked ? null : [...defaults])} className="h-6 w-6 accent-[rgb(var(--emerald))]" />
        <span className={`flex-1 font-semibold ${ur ? cls('sm') : 'text-sm'}`}>{pick('admin.followPlan').replace('{{plan}}', plan)}</span>
        <Help term="admin.followPlan" size="sm" />
      </label>
      <div className="card grid grid-cols-1 divide-y divide-line p-0">
        {/* what the shop trades has its own three ticks above (ADR-122) */}
        {Object.entries(catalogue.modules).filter(([k]) => !TRADE_KEYS.includes(k)).map(([k, names]) => (
          <label key={k} className={`flex items-center gap-3 px-4 py-2.5 ${custom ? '' : 'opacity-60'}`}>
            <input type="checkbox" disabled={!custom} checked={shown.includes(k)} onChange={() => toggle(k)} className="h-5 w-5 accent-[rgb(var(--emerald))]" data-testid={`mod-${k}`} />
            <span className={`flex-1 ${ur ? cls('sm') : 'text-sm font-semibold'}`}>{ur ? names.ur : names.en}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

function PlanChip({ s }: { s: AdminShop }) {
  const { pick } = useLang()
  const tone = s.plan_status === 'locked' ? 'bg-payable-tint text-payable' : s.plan_status === 'expired' ? 'bg-payable-tint text-payable' : s.plan_status === 'due_soon' ? 'bg-[#F59E0B]/15 text-[#92400E]' : 'bg-emerald-tint text-emerald-deep'
  const text = s.plan_status === 'unlimited' ? pick('admin.unlimited') : s.plan_status === 'locked' ? pick('admin.locked') : s.days_left != null && s.days_left < 0 ? pick('admin.expiredDays').replace('{{n}}', String(-s.days_left)) : pick('admin.daysLeft').replace('{{n}}', String(s.days_left ?? 0))
  return (
    <>
      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${tone}`}>{s.plan} · {text}</span>
      {s.signup_source ? <span className="rounded-full bg-ground px-2 py-0.5 text-xs font-bold text-ink" data-testid="self-opened">{pick('admin.selfOpened')} · <span dir="ltr">{s.signup_source}</span></span> : null}
    </>
  )
}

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
  const [sel, setSel] = useState<AdminShop | null>(null)
  const [plan, setPlan] = useState({ plan: 'basic', monthly_fee: '', expires_on: '', note: '' })
  const [branch, setBranch] = useState({ name: '', city: '' })
  const [pw, setPw] = useState('')
  // the person who asked for a new password (opened from their request), else the owner
  const [pwFor, setPwFor] = useState<PwReq | null>(null)
  const [pwDone, setPwDone] = useState<{ name: string; phone: string; password: string } | null>(null)
  // owner 2026-12-02: a shop opened with a wrong number — its login number is corrected here
  const [newPhone, setNewPhone] = useState('')
  const [phoneDone, setPhoneDone] = useState<{ name: string; phone: string } | null>(null)
  const setPhone = useDocMutation<{ phone: string; user_id?: string }, { user_id: string; name: string; phone: string }>('POST', () => `/api/v1/admin/shops/${sel?.id}/owner-phone`)
  const setActiveShop = useAuth((s) => s.setActiveShop)
  const setMe = useAuth((s) => s.setMe)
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
  const [pay, setPay] = useState({ amount: '', method: 'cash', months: '1', reference: '', paid_on: isoDay(0) })
  const recordPay = useDocMutation<typeof pay, FeeRow>('POST', () => `/api/v1/admin/shops/${sel?.id}/payments`, (p) => ({ amount: Number(p.amount), method: p.method, months: p.months === '' ? 1 : Number(p.months), reference: p.reference || null, paid_on: p.paid_on || null }))
  const [codeMonths, setCodeMonths] = useState('1')
  const [codeOut, setCodeOut] = useState<string | null>(null)
  const makeCode = useDocMutation<{ months: number }, { code: string }>('POST', () => `/api/v1/admin/shops/${sel?.id}/renewal-code`)
  const [grace, setGrace] = useState('')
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
  const setPassword = useDocMutation<{ password: string; user_id?: string }, { user_id: string; name: string; phone: string }>('POST', () => `/api/v1/admin/shops/${sel?.id}/owner-password`)
  const openAsAdmin = async (shop: AdminShop) => {
    await api('POST', `/api/v1/admin/shops/${shop.id}/enter`)
    setActiveShop(shop.id)
    const me = await get<MeOut>('/api/v1/me')
    setMe(me)
    nav('/')
  }
  const savePlan = useDocMutation<Record<string, unknown>, AdminShop>('PATCH', () => `/api/v1/admin/shops/${sel?.id}/plan`)
  const addBranch = useDocMutation<typeof branch, AdminShop>('POST', () => `/api/v1/admin/shops/${sel?.id}/branches`, (b) => ({ name: b.name, city: b.city || null }))
  const openShop = (s: AdminShop) => { setCodeOut(null); makeCode.reset(); recordPay.reset(); setPay({ amount: Number(s.monthly_fee) ? String(Number(s.monthly_fee)) : '', method: 'cash', months: '1', reference: '', paid_on: isoDay(0) }); setGrace(s.grace_days == null ? '' : String(s.grace_days)); setMods(s.modules_custom ? s.modules : null); saveModules.reset(); setPw(''); setPwFor(null); setPwDone(null); setPassword.reset(); setNewPhone(''); setPhoneDone(null); setPhone.reset(); setSel(s); setPlan({ plan: s.plan, monthly_fee: Number(s.monthly_fee) ? String(Number(s.monthly_fee)) : '', expires_on: s.plan_expires_at ? s.plan_expires_at.slice(0, 10) : '', note: s.fee_note ?? '' }); setBranch({ name: '', city: '' }); savePlan.reset(); addBranch.reset() }
  const [params] = useSearchParams()
  const wantShop = params.get('shop')
  const { data, isLoading } = useGet<AdminShop[]>(['admin-shops', q], isSuper ? `/api/v1/admin/shops${q ? `?q=${encodeURIComponent(q)}` : ''}` : null)
  // the bin (ADR-054): customers the super admin deleted, kept until restored
  const { data: binned, isLoading: binLoading } = useGet<AdminShop[]>(['admin-shops', 'bin', q], isSuper ? `/api/v1/admin/shops?deleted=true${q ? `&q=${encodeURIComponent(q)}` : ''}` : null)
  const create = useDocMutation<typeof EMPTY & { request_id?: string | null } & DemoBody, AdminShop>('POST', () => '/api/v1/admin/shops', (x) => ({ ...x, city: x.city || null, phone: normalisePhone(x.phone) }))
  const { data: catalogue } = useGet<ModuleCatalogue>(['module-catalogue'], isSuper ? '/api/v1/admin/modules' : null)
  const [mods, setMods] = useState<string[] | null>(null)
  const saveModules = useDocMutation<{ modules: string[] | null }, AdminShop>('PATCH', () => `/api/v1/admin/shops/${sel?.id}/modules`)
  // what is ticked now against what the shop has saved (null = follow the plan)
  const modsDirty = !!sel && JSON.stringify(mods ? [...mods].sort() : null) !== JSON.stringify(sel.modules_custom ? [...sel.modules].sort() : null)
  const owes = (s: AdminShop) => Number(s.fee_due ?? 0) > 0
  const { data: cities } = useGet<CityRow[]>(['admin-cities'], isSuper ? '/api/v1/admin/cities' : null)
  const inCity = (s: AdminShop) => city === null || (s.city_key ?? '') === city
  const shown = (due === 'bin' ? binned ?? [] : (data ?? []).filter((s) => due === 'all' || (due === 'unpaid' ? owes(s) : due === 'due' ? s.plan_status === 'due_soon' || s.plan_status === 'expired' : due === 'frozen' ? !!s.frozen_at : s.plan_status === 'locked'))).filter(inCity)
  const frozenCount = (data ?? []).filter((s) => !!s.frozen_at).length
  const unpaidCount = (data ?? []).filter(owes).length
  const dueCount = (data ?? []).filter((s) => s.plan_status === 'due_soon' || s.plan_status === 'expired').length
  const lockedCount = (data ?? []).filter((s) => s.plan_status === 'locked').length
  useEffect(() => { if (wantShop && data && !sel) { const s = data.find((x) => x.id === wantShop); if (s) openShop(s) } }, [wantShop, data]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  if (!isSuper) return <Navigate to="/" replace />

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
        {fees?.filter((f) => !decided.includes(f.id)).length ? (
          <div className="divide-y divide-line">
            {fees.filter((f) => !decided.includes(f.id)).map((f) => (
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
          <div className="card divide-y divide-line p-0">
            {shopReqs.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="well h-10 w-10 shrink-0 bg-emerald-tint text-emerald-deep"><Store size={18} /></span>
                <span className="flex min-w-0 flex-1 basis-[calc(100%-3.25rem)] flex-col">
                  <span className="truncate text-[15px] font-bold">{r.shop_name}{r.city ? <span className="font-medium text-muted"> · {r.city}</span> : null}</span>
                  <span className="truncate text-xs text-muted" dir="ltr">{r.name} · {r.phone} · {r.plan} · {fmtDate(r.created_at)}</span>
                  {r.note ? <span className="text-xs text-muted">{r.note}</span> : null}
                  {r.source ? <span className="text-xs font-semibold text-emerald-deep" data-testid="req-source">{pick('admin.reqFrom')} <span dir="ltr">{r.source}{r.landing && r.landing !== '/welcome' ? ` · ${r.landing}` : ''}</span></span> : null}
                </span>
                <button type="button" onClick={() => { setMade(null); setF({ ...EMPTY, shop_name: r.shop_name, city: r.city ?? '', owner_name: r.name, phone: r.phone.replace(/^0/, ''), plan: (r.plan as (typeof PLANS)[number]) || 'trial', password: PASSWORD() }); setFromReq(r.id); create.reset(); setOpen(true) }} className="tap ms-[3.25rem] rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-ground">{pick('admin.newShop')}</button>
                <a href={`https://wa.me/${waNumber(r.phone)}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="tap flex h-9 w-9 items-center justify-center rounded-full bg-wa-fill text-white"><MessageCircle size={16} /></a>
                <button type="button" aria-label={pick('admin.markDone')} onClick={async () => { await api('POST', `/api/v1/admin/shop-requests/${r.id}/done`); create.reset() }} className="tap flex h-9 w-9 items-center justify-center rounded-full border border-line text-emerald"><Check size={16} /></button>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {/* owner 2026-11-27 (ADR-148): shops that forgot their security PIN */}
      <PinResets on={isSuper} />
      {reqs?.length ? (
        <section className="flex flex-col gap-2">
          <span className="flex items-center gap-1"><BiLabel text="admin.pwRequests" size="md" bold /><Help term="admin.pwRequests" size="sm" /></span>
          <div className="card divide-y divide-line p-0">
            {reqs.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="well h-10 w-10 shrink-0 bg-payable-tint text-payable"><KeyRound size={18} /></span>
                <span className="flex min-w-0 flex-1 basis-[calc(100%-3.25rem)] flex-col">
                  <span className="truncate text-[15px] font-bold">{r.name} · {r.shop_name}</span>
                  <span className="text-xs text-muted" dir="ltr">{r.phone} · {fmtDate(r.created_at)}</span>
                </span>
                <button type="button" onClick={() => { const s = data?.find((x) => x.id === r.shop_id); if (s) { openShop(s); setPwFor(r) } }} className={`tap ms-[3.25rem] rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-ground`}>{pick('admin.setPassword')}</button>
                <button type="button" aria-label={pick('admin.markDone')} onClick={async () => { await api('POST', `/api/v1/admin/password-requests/${r.id}/done`); create.reset() }} className="tap flex h-9 w-9 items-center justify-center rounded-full border border-line text-emerald"><Check size={16} /></button>
              </div>
            ))}
          </div>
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
        <div className="card divide-y divide-line p-0">
          {shown.map((s) => (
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

      {due === 'bin' ? <DataWipes /> : null}

      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel ? { en: sel.name, ur: sel.name, roman: sel.name } : 'admin.shops'}>
        {sel ? (
          <div className="flex flex-col gap-3">
            <div className="card flex flex-col gap-1" dir="ltr">
              <span className="text-sm text-muted">{sel.owner_name} · {sel.owner_phone} · {sel.users} {pick('admin.users')}</span>
              <span className="flex items-center gap-2"><PlanChip s={sel} />{sel.plan_expires_at ? <span className="text-sm text-muted">{pick('admin.expires')} {fmtDate(sel.plan_expires_at)}</span> : null}<Help term="admin.planStatus" size="sm" /></span>
            </div>
            {sel.deleted_at ? <><ShopBinCard shop={sel} onSaved={setSel} /><ShopDataCard key={sel.id} shop={sel} onErased={() => setSel(null)} /></> : <>
            {/* ADR-170: frozen until the shopkeeper gets in touch — first thing the provider sees */}
            <ShopFreezeCard shop={sel} onSaved={setSel} />
            <div className="flex items-center gap-1">
              <div className="flex-1"><BiButton text="admin.openShop" icon={<LogIn size={20} />} full onClick={() => openAsAdmin(sel)} /></div>
              <Help term="admin.openShop" size="sm" />
            </div>

            <span className="flex items-center gap-1 mt-1"><BiLabel text="admin.ownerPassword" size="md" bold /><Help term="admin.ownerPassword" size="sm" /></span>
            {pwFor ? (
              <span className="flex flex-wrap items-center gap-2 rounded-2xl bg-ground px-3 py-2 text-sm" data-testid="pw-for">
                <span className="text-muted">{pick('admin.pwFor')}</span>
                <span className="font-bold">{pwFor.name}</span>
                <span className="text-muted" dir="ltr">{pwFor.phone}</span>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold">{pick(`staff.roles.${pwFor.role}`)}</span>
                <button type="button" onClick={() => setPwFor(null)} className="tap ms-auto text-xs font-bold text-emerald underline">{pick('admin.pwForOwner')}</button>
              </span>
            ) : null}
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <BiInput label="admin.password" help={<Help term="admin.newPassword" size="sm" />} value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} />
              <BiButton text="common.save" variant="secondary" disabled={pw.length < 6} loading={setPassword.isPending} onClick={async () => { const r = await setPassword.mutateAsync({ password: pw, user_id: pwFor?.user_id }); setPwDone({ ...r, password: pw }); setPw('') }} />
            </div>
            <ErrorText error={setPassword.error} />
            {pwDone ? (
              <div className="flex flex-col gap-2 rounded-2xl bg-sell p-3 text-sell-fg">
                <span className="text-sm font-bold">{pick('admin.pwSet')}</span>
                <span className="num" dir="ltr">{pwDone.phone} · {pwDone.password}</span>
                <a href={`https://wa.me/${waNumber(pwDone.phone)}?text=${encodeURIComponent(`${sel.name}\nMobile Shop\nLogin: ${pwDone.phone}\nNew password: ${pwDone.password}\n${SITE}`)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl bg-wa-fill font-bold text-white">
                  <MessageCircle size={18} /> {pick('admin.sendWhatsapp')}
                </a>
              </div>
            ) : null}

            {/* owner 2026-12-02: the login number was typed wrong when the shop was opened */}
            <span className="mt-1 flex items-center gap-1"><BiLabel text="admin.loginPhone.t" size="md" bold /><Help term="admin.loginPhone" size="sm" /></span>
            <span className="text-sm text-muted">{pick('admin.loginPhone.now')}: <span className="num font-bold text-ink" dir="ltr">{phoneDone?.phone ?? pwFor?.phone ?? sel.owner_phone ?? '—'}</span>{pwFor ? <span> · {pwFor.name}</span> : null}</span>
            <div className="flex flex-col gap-2" data-testid="login-phone">
              <PhoneInput label="admin.loginPhone.new" value={newPhone} onChange={setNewPhone} />
              <BiButton text="common.save" variant="secondary" full disabled={!isMobileOk(newPhone)} loading={setPhone.isPending} onClick={async () => { const r = await setPhone.mutateAsync({ phone: newPhone, user_id: pwFor?.user_id }); setPhoneDone(r); setNewPhone(''); inv('admin-shops'); const rows = await get<AdminShop[]>('/api/v1/admin/shops'); const s = rows.find((x) => x.id === sel.id); if (s) setSel(s) }} data-testid="login-phone-save" />
            </div>
            <ErrorText error={setPhone.error} />
            {phoneDone ? (
              <div className="flex flex-col gap-2 rounded-2xl bg-sell p-3 text-sell-fg" data-testid="login-phone-done">
                <span className="text-sm font-bold">{pick('admin.loginPhone.done')}</span>
                <span className="num" dir="ltr">{phoneDone.name} · {phoneDone.phone}</span>
                <a href={`https://wa.me/${waNumber(phoneDone.phone)}?text=${encodeURIComponent(`${sel.name}\nMobile Shop\nLogin: ${phoneDone.phone}\n${SITE}`)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl bg-wa-fill font-bold text-white">
                  <MessageCircle size={18} /> {pick('admin.sendWhatsapp')}
                </a>
              </div>
            ) : null}

            {/* owner 2026-11-15 (ADR-088): a new PIN and the password / PIN history — never the values */}
            <span className="flex items-center gap-1 mt-1"><BiLabel text="cred.adminPin" size="md" bold /><Help term="cred.adminPin" size="sm" /></span>
            <AdminCredentials key={sel.id} shopId={sel.id} userId={pwFor?.user_id} />

            <span className="flex items-center gap-1 mt-1"><BiLabel text="admin.modulesTitle" size="md" bold /><Help term="admin.modules" size="sm" /></span>
            <TradePicker catalogue={catalogue} plan={plan.plan} value={mods} onChange={setMods} />
            {/* owner 2026-12-03: the ticks were changed and the Save button, far below the list, was
                missed — the shop then still showed phones. Say it here, with the button. */}
            {modsDirty ? (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-gold bg-gold/15 px-3 py-2.5" data-testid="mods-unsaved" role="alert">
                <span className={`min-w-0 flex-1 font-bold text-ink ${ur ? cls('sm') : 'text-sm'}`}>{pick('admin.modsUnsaved')}</span>
                <BiButton text="admin.saveModules" size="md" loading={saveModules.isPending} onClick={async () => { const r = await saveModules.mutateAsync({ modules: mods }); setSel(r) }} data-testid="mods-save-now" />
              </div>
            ) : sel.modules.includes('no_mobiles') && !sel.modules.includes('laptops') ? (
              <span className={`rounded-xl bg-emerald-tint px-3 py-2 font-semibold text-emerald-deep ${ur ? cls('sm') : 'text-xs'}`} data-testid="mods-acc-only">{pick('admin.accOnlySaved')}</span>
            ) : null}
            <ModulePicker catalogue={catalogue} plan={plan.plan} value={mods} onChange={setMods} />
            <ErrorText error={saveModules.error} />
            <BiButton text="admin.saveModules" variant="secondary" full loading={saveModules.isPending} onClick={async () => { const r = await saveModules.mutateAsync({ modules: mods }); setSel(r) }} />

            <span className="flex items-center gap-1 mt-1"><BiLabel text="admin.planTitle" size="md" bold /><Help term="admin.plans" size="sm" /></span>
            <BiSegmented<(typeof PLANS)[number]> value={plan.plan as (typeof PLANS)[number]} onChange={(p) => setPlan({ ...plan, plan: p })} options={PLANS.map((p) => ({ value: p, text: { en: p, ur: p, roman: p } }))} />
            <div className="grid grid-cols-2 gap-2">
              <BiInput label="admin.monthlyFee" help={<Help term="admin.monthlyFee" size="sm" />} type="number" inputMode="numeric" min={0} value={plan.monthly_fee} onChange={(e) => setPlan({ ...plan, monthly_fee: e.target.value })} className="num" />
              <BiInput label="admin.expiresOn" help={<Help term="admin.expiresOn" size="sm" />} type="date" value={plan.expires_on} onChange={(e) => setPlan({ ...plan, expires_on: e.target.value })} dir="ltr" />
            </div>
            <BiInput label="admin.feeNote" help={<Help term="admin.feeNote" size="sm" />} value={plan.note} onChange={(e) => setPlan({ ...plan, note: e.target.value })} maxLength={200} />
            <div className="flex items-center gap-1">
            <div className="grid flex-1 grid-cols-3 gap-2">
              {[1, 3, 12].map((m) => (
                <button key={m} type="button" disabled={savePlan.isPending} onClick={async () => { const r = await savePlan.mutateAsync({ plan: plan.plan, monthly_fee: plan.monthly_fee === '' ? null : Number(plan.monthly_fee), note: plan.note, extend_months: m }); setSel(r); setPlan({ ...plan, expires_on: r.plan_expires_at ? r.plan_expires_at.slice(0, 10) : '' }) }} className={`tap flex min-h-12 items-center justify-center gap-1 rounded-2xl bg-emerald-tint font-bold text-emerald-deep ${ur ? cls('sm') : 'text-sm'}`}>
                  <CalendarClock size={16} /> +{m} {pick(m === 1 ? 'admin.month' : 'admin.months')}
                </button>
              ))}
            </div>
            <Help term="admin.extend" size="sm" />
            </div>
            <ErrorText error={savePlan.error} />
            <div className="flex items-center gap-1">
            <div className="grid flex-1 grid-cols-2 gap-2">
              <BiButton text="admin.savePlan" full loading={savePlan.isPending} onClick={async () => { const r = await savePlan.mutateAsync({ plan: plan.plan, monthly_fee: plan.monthly_fee === '' ? null : Number(plan.monthly_fee), note: plan.note, expires_on: plan.expires_on || null, clear_expiry: !plan.expires_on }); setSel(r) }} />
              <BiButton text="admin.unlimited" variant="secondary" full loading={savePlan.isPending} onClick={async () => { const r = await savePlan.mutateAsync({ clear_expiry: true }); setSel(r); setPlan({ ...plan, expires_on: '' }) }} />
            </div>
            <Help term="admin.unlimited" size="sm" />
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <BiInput label="admin.shopGrace" help={<Help term="admin.shopGrace" size="sm" />} type="number" inputMode="numeric" min={0} max={90} value={grace} onChange={(e) => setGrace(e.target.value)} className="num" />
              <BiButton text="common.save" variant="secondary" loading={savePlan.isPending} onClick={async () => { const r = await savePlan.mutateAsync({ set_grace: true, grace_days: grace === '' ? null : Number(grace) }); setSel({ ...r, grace_days: grace === '' ? null : Number(grace) }) }} />
            </div>

            <span className="flex items-center gap-1 mt-2"><BiLabel text="admin.recordPayment" size="md" bold /><Help term="admin.recordPayment" size="sm" /></span>
            <BiLabel text="admin.recordHint" size="sm" tone="text-muted" />
            <div className="grid grid-cols-2 gap-2">
              <BiInput label="fees.amount" help={<Help term="admin.payAmount" size="sm" />} type="number" inputMode="numeric" min={1} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} className="num" data-testid="pay-amount" />
              <BiInput label="fees.months" help={<Help term="admin.payMonths" size="sm" />} type="number" inputMode="numeric" min={0} max={36} value={pay.months} onChange={(e) => setPay({ ...pay, months: e.target.value })} className="num" />
              <BiInput label="fees.method" help={<Help term="admin.payMethod" size="sm" />} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} />
              <BiInput label="admin.paidOn" help={<Help term="admin.paidOn" size="sm" />} type="date" value={pay.paid_on} onChange={(e) => setPay({ ...pay, paid_on: e.target.value })} dir="ltr" />
            </div>
            <BiInput label="fees.reference" help={<Help term="tid" size="sm" />} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} dir="ltr" />
            {Number(sel.fee_due ?? 0) > 0 ? <span className={`rounded-xl bg-payable-tint px-3 py-2 font-semibold text-payable ${ur ? cls('sm') : 'text-xs'}`}>{pick('admin.credit.clearsFirst').replace('{{n}}', withCur(Number(sel.fee_due).toLocaleString('en-US')))}</span> : null}
            <ErrorText error={recordPay.error} />
            {recordPay.data ? <BiAlert text={{ en: `${pick('admin.receipt')} ${recordPay.data.receipt_no ?? ''}`, ur: `${pick('admin.receipt')} ${recordPay.data.receipt_no ?? ''}`, roman: `${pick('admin.receipt')} ${recordPay.data.receipt_no ?? ''}` }} kind="success" /> : null}
            {recordPay.data ? <FeeReceipt id={recordPay.data.id} no={recordPay.data.receipt_no} admin /> : null}
            <BiButton text="admin.recordPayment" icon={<CreditCard size={20} />} variant="secondary" full disabled={!Number(pay.amount)} loading={recordPay.isPending} onClick={async () => { await recordPay.mutateAsync(pay); inv('admin-shops', 'fee-stats'); const rows = await get<AdminShop[]>('/api/v1/admin/shops'); const r = rows.find((x) => x.id === sel.id); if (r) setSel(r) }} data-testid="record-payment" />

            <AdminDealCard key={sel.id} shop={sel} onSaved={(r) => { setSel(r); setPlan({ plan: r.plan, monthly_fee: Number(r.monthly_fee) ? String(Number(r.monthly_fee)) : '', expires_on: r.plan_expires_at ? r.plan_expires_at.slice(0, 10) : '', note: r.fee_note ?? '' }); setMods(r.modules_custom ? r.modules : null) }} />

            <LoginCard key={`lc-${sel.id}`} shopId={sel.id} />
            <DemoCallCard key={`dc-${sel.id}-${sel.demo_call_at ?? ''}`} shop={sel} onSaved={(r) => setSel(r)} />

            {sel.plan_expires_at ? <RenewalInvoice key={sel.id} shopId={sel.id} /> : null}

            <FeeCreditCard shop={sel} onSaved={(r) => { setSel(r); setPlan({ ...plan, expires_on: r.plan_expires_at ? r.plan_expires_at.slice(0, 10) : '' }) }} />

            <span className="flex items-center gap-1 mt-2"><BiLabel text="admin.renewalCode" size="md" bold /><Help term="admin.renewalCode" size="sm" /></span>
            <BiLabel text="admin.renewalHint" size="sm" tone="text-muted" />
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <BiInput label="fees.months" help={<Help term="admin.codeMonths" size="sm" />} type="number" inputMode="numeric" min={1} max={36} value={codeMonths} onChange={(e) => setCodeMonths(e.target.value)} className="num" />
              <BiButton text="admin.renewalCode" variant="secondary" loading={makeCode.isPending} onClick={async () => { const r = await makeCode.mutateAsync({ months: Number(codeMonths) || 1 }); setCodeOut(r.code) }} data-testid="make-code" />
            </div>
            <ErrorText error={makeCode.error} />
            {codeOut ? (
              <div className="flex flex-col gap-2 rounded-2xl bg-sell p-3 text-sell-fg">
                <span className="text-sm font-bold">{pick('admin.codeMade')}</span>
                <span className="num break-all text-xs" dir="ltr" data-testid="renewal-code-out">{codeOut}</span>
                <a href={`https://wa.me/${waNumber((sel.owner_phone ?? ''))}?text=${encodeURIComponent(`${sel.name}\nMobile Shop renewal code (${codeMonths} month):\n${codeOut}\nMore → Software fees → Renewal code`)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl bg-wa-fill font-bold text-white"><MessageCircle size={18} /> {pick('admin.sendCode')}</a>
              </div>
            ) : null}

            <span className="flex items-center gap-1 mt-2"><BiLabel text="admin.addBranch" size="md" bold /><Help term="admin.addBranch" size="sm" /></span>
            <BiLabel text="admin.branchHint" size="sm" tone="text-muted" />
            <BiInput label="auth.shopName" help={<Help term="admin.branchName" size="sm" />} value={branch.name} onChange={(e) => setBranch({ ...branch, name: e.target.value })} />
            <BiInput label="auth.city" help={<Help term="admin.city" size="sm" />} value={branch.city} onChange={(e) => setBranch({ ...branch, city: e.target.value })} />
            <ErrorText error={addBranch.error} />
            <BiButton text="admin.addBranch" icon={<GitBranch size={20} />} variant="secondary" full loading={addBranch.isPending} disabled={branch.name.trim().length < 2} onClick={async () => { const r = await addBranch.mutateAsync(branch); setSel(r); setBranch({ name: '', city: '' }) }} />
            <ShopDataCard key={sel.id} shop={sel} onErased={() => setSel(null)} />
            <ShopBinCard shop={sel} onSaved={setSel} />
            </>}
          </div>
        ) : null}
      </Sheet>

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
