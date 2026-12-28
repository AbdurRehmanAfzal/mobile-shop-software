/** One customer in the control room, on its own wide page (owner 2026-12-28, ADR-205): it was one
 *  long sheet with everything under everything. Now the same tools sit in tabs — Summary, Fees,
 *  Package, Logins, Branches & data — at `/control/shops/:id?tab=`. Nothing new is decided here:
 *  every card is the one the sheet had and every figure is the server's. */

import { ArrowLeft, CalendarClock, CreditCard, GitBranch, KeyRound, LayoutDashboard, LogIn, MessageCircle, Package, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BiAlert, BiButton, BiInput, BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { PhoneInput, isMobileOk } from '@/components/FieldInputs'
import { ErrorText, Loading, MoneyText, fmtDate, fmtDateTime } from '@/components/ui'
import { useAuth, type MeOut } from '@/lib/auth'
import { api, get } from '@/lib/api'
import { waNumber } from '@/lib/phone'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { SITE } from './AppLinkCard'
import AdminDealCard from './AdminDealCard'
import AdminCredentials from './AdminCredentials'
import FeeCreditCard from './FeeCreditCard'
import RenewalInvoice from './RenewalInvoice'
import LoginCard from './LoginCard'
import { DemoCallCard } from './DemoCall'
import ShopBinCard from './ShopBinCard'
import ShopDataCard from './ShopDataCard'
import ShopFreezeCard from './ShopFreezeCard'
import { FeeHistory, RecordPayment, type FeeRow } from './FeePayments'
import { ModulePicker, PLANS, PlanChip, TradePicker, type AdminShop, type ModuleCatalogue, type PwReq } from './adminShared'

const TABS = [
  { key: 'summary', icon: LayoutDashboard, label: 'shopc.tab.summary' },
  { key: 'fees', icon: CreditCard, label: 'shopc.tab.fees' },
  { key: 'package', icon: Package, label: 'shopc.tab.package' },
  { key: 'logins', icon: KeyRound, label: 'shopc.tab.logins' },
  { key: 'more', icon: GitBranch, label: 'shopc.tab.more' },
] as const
type Tab = (typeof TABS)[number]['key']

export default function ShopConsolePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const want = params.get('tab') as Tab | null
  const tab: Tab = TABS.some((t) => t.key === want) ? (want as Tab) : 'summary'
  const isSuper = useAuth((s) => !!s.me?.user.is_superuser)
  const { pick, ur, cls } = useLang()
  const { data: loaded, isLoading, error } = useGet<AdminShop>(['admin-shop', id], isSuper && id ? `/api/v1/admin/shops/${id}` : null)
  // what the last save answered, else what was loaded
  const [saved, setSaved] = useState<AdminShop | null>(null)
  const sel = saved && saved.id === id ? saved : loaded ?? null
  const inv = useInvalidate()
  const setSel = (r: AdminShop) => { setSaved(r); inv('admin-shops') }
  const nav = useNavigate()
  const go = (t: Tab) => { const p = new URLSearchParams(params); p.set('tab', t); p.delete('pw'); setParams(p, { replace: true }) }

  if (!isSuper) return <Navigate to="/control" replace />
  if (isLoading && !sel) return <Loading />
  if (!sel) return <ErrorText error={error ?? new Error('not found')} />

  return (
    <div className="flex flex-col gap-4" data-testid="shop-console">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/control" className={`tap flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 font-bold ${ur ? cls('sm') : 'text-sm'}`} data-testid="shopc-back"><ArrowLeft size={16} className="rtl:rotate-180" />{pick('control.shops')}</Link>
        <span className="well h-11 w-11 shrink-0 bg-emerald-tint text-emerald-deep"><Store size={20} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-xl font-extrabold">{sel.name}{sel.city ? <span className="font-medium text-muted"> · {sel.city}</span> : null}</span>
          <span className="truncate text-sm text-muted" dir="ltr">{sel.owner_name} · {sel.owner_phone} · {sel.users} {pick('admin.users')}</span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5"><PlanChip s={sel} /></span>
      </div>
      <nav className="pills pill-tabs flex flex-wrap gap-1.5" aria-label={sel.name}>
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => go(t.key)} className={`tap flex min-h-11 items-center gap-1.5 rounded-full border-2 px-4 font-bold ${tab === t.key ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`} data-testid={`shopc-tab-${t.key}`}>
            <t.icon size={16} />{pick(t.label)}
          </button>
        ))}
      </nav>
      {sel.deleted_at ? (
        <div className="grid gap-4 lg:grid-cols-2"><ShopBinCard shop={sel} onSaved={setSel} /><ShopDataCard key={sel.id} shop={sel} onErased={() => nav('/control')} /></div>
      ) : tab === 'summary' ? <Summary sel={sel} setSel={setSel} go={go} />
        : tab === 'fees' ? <Fees sel={sel} setSel={setSel} />
        : tab === 'package' ? <PackageTab sel={sel} setSel={setSel} />
        : tab === 'logins' ? <Logins sel={sel} setSel={setSel} pwId={params.get('pw')} />
        : <More sel={sel} setSel={setSel} />}
    </div>
  )
}

type P = { sel: AdminShop; setSel: (s: AdminShop) => void }

function Summary({ sel, setSel, go }: P & { go: (t: Tab) => void }) {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const setActiveShop = useAuth((s) => s.setActiveShop)
  const setMe = useAuth((s) => s.setMe)
  const { data: pays } = useGet<FeeRow[]>(['shop-fees', sel.id], `/api/v1/admin/shops/${sel.id}/fee-payments`)
  const last = pays?.find((p) => p.status === 'approved')
  const waiting = pays?.filter((p) => p.status === 'pending').length ?? 0
  const openAsAdmin = async () => {
    await api('POST', `/api/v1/admin/shops/${sel.id}/enter`)
    setActiveShop(sel.id)
    setMe(await get<MeOut>('/api/v1/me'))
    nav('/')
  }
  const tile = (label: string, value: React.ReactNode, testid?: string) => (
    <div className="card flex flex-col gap-1" data-testid={testid}>
      <span className={`text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick(label)}</span>
      <span className="text-lg font-extrabold">{value}</span>
    </div>
  )
  return (
    <div className="flex flex-col gap-4">
      <ShopFreezeCard shop={sel} onSaved={setSel} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tile('shopc.plan', <span className="capitalize">{sel.plan}</span>)}
        {tile('admin.expires', sel.plan_expires_at ? <span className="num" dir="ltr">{fmtDate(sel.plan_expires_at)}</span> : pick('admin.unlimited'), 'shopc-expires')}
        {tile('admin.monthlyFee', Number(sel.monthly_fee) ? <MoneyText value={sel.monthly_fee} tone="ink" /> : pick('admin.noFee'))}
        {tile('admin.credit.chip', Number(sel.fee_due ?? 0) > 0 ? <span className="text-payable"><MoneyText value={sel.fee_due ?? 0} tone="auto" /></span> : '—')}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <button type="button" onClick={() => go('fees')} className="tap card flex items-center gap-3 text-start" data-testid="shopc-go-fees">
          <span className="well h-11 w-11 shrink-0 bg-emerald-tint text-emerald-deep"><CreditCard size={20} /></span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold">{pick('shopc.lastPay')}</span>
            <span className={`text-muted ${ur ? cls('sm') : 'text-sm'}`}>{last ? <><span className="num" dir="ltr">{last.receipt_no}</span> · <MoneyText value={last.amount} tone="muted" size="sm" /> · <span dir="ltr">{fmtDate(last.paid_on ?? last.created_at)}</span></> : '—'}</span>
            {waiting ? <span className={`font-bold text-warn ${ur ? cls('sm') : 'text-sm'}`}>{pick('admin.pendingN').replace('{{n}}', String(waiting))}</span> : null}
          </span>
        </button>
        {sel.demo_call_at ? (
          <button type="button" onClick={() => go('logins')} className="tap card flex items-center gap-3 text-start">
            <span className="well h-11 w-11 shrink-0 bg-emerald-tint text-emerald-deep"><CalendarClock size={20} /></span>
            <span className="flex flex-col"><BiLabel text="demo.title" size="sm" bold /><span className="num text-sm text-muted" dir="ltr">{fmtDateTime(sel.demo_call_at)}</span></span>
          </button>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <div className="flex-1"><BiButton text="admin.openShop" icon={<LogIn size={20} />} full onClick={() => void openAsAdmin()} /></div>
        <Help term="admin.openShop" size="sm" />
      </div>
    </div>
  )
}

function Fees({ sel, setSel }: P) {
  const refresh = async () => { const r = await get<AdminShop>(`/api/v1/admin/shops/${sel.id}`); setSel(r) }
  const [codeMonths, setCodeMonths] = useState('1')
  const [codeOut, setCodeOut] = useState<string | null>(null)
  const makeCode = useDocMutation<{ months: number }, { code: string }>('POST', () => `/api/v1/admin/shops/${sel.id}/renewal-code`)
  const { pick } = useLang()
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <RecordPayment shop={sel} onDone={() => void refresh()} />
        <FeeHistory shop={sel} onChanged={() => void refresh()} />
      </div>
      <div className="flex flex-col gap-4">
        {sel.plan_expires_at ? <RenewalInvoice key={sel.id} shopId={sel.id} /> : null}
        <AdminDealCard key={sel.id} shop={sel} onSaved={setSel} payment={false} />
        <FeeCreditCard shop={sel} onSaved={setSel} />
        <section className="card flex flex-col gap-2">
          <span className="flex items-center gap-1"><BiLabel text="admin.renewalCode" size="md" bold /><Help term="admin.renewalCode" size="sm" /></span>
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
              <a href={`https://wa.me/${waNumber(sel.owner_phone ?? '')}?text=${encodeURIComponent(`${sel.name}\nMobile Shop renewal code (${codeMonths} month):\n${codeOut}\nMore → Software fees → Renewal code`)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl bg-wa-fill font-bold text-white"><MessageCircle size={18} /> {pick('admin.sendCode')}</a>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}

function PackageTab({ sel, setSel }: P) {
  const { pick, ur, cls } = useLang()
  const { data: catalogue } = useGet<ModuleCatalogue>(['module-catalogue'], '/api/v1/admin/modules')
  const [mods, setMods] = useState<string[] | null>(sel.modules_custom ? sel.modules : null)
  const [plan, setPlan] = useState({ plan: sel.plan, monthly_fee: Number(sel.monthly_fee) ? String(Number(sel.monthly_fee)) : '', expires_on: sel.plan_expires_at ? sel.plan_expires_at.slice(0, 10) : '', note: sel.fee_note ?? '' })
  const [grace, setGrace] = useState(sel.grace_days == null ? '' : String(sel.grace_days))
  const saveModules = useDocMutation<{ modules: string[] | null }, AdminShop>('PATCH', () => `/api/v1/admin/shops/${sel.id}/modules`)
  const savePlan = useDocMutation<Record<string, unknown>, AdminShop>('PATCH', () => `/api/v1/admin/shops/${sel.id}/plan`)
  const modsDirty = JSON.stringify(mods ? [...mods].sort() : null) !== JSON.stringify(sel.modules_custom ? [...sel.modules].sort() : null)
  const afterPlan = (r: AdminShop) => { setSel(r); setPlan((p) => ({ ...p, expires_on: r.plan_expires_at ? r.plan_expires_at.slice(0, 10) : '' })) }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="card flex flex-col gap-3">
        <span className="flex items-center gap-1"><BiLabel text="admin.planTitle" size="md" bold /><Help term="admin.plans" size="sm" /></span>
        <BiSegmented<(typeof PLANS)[number]> value={plan.plan as (typeof PLANS)[number]} onChange={(p) => setPlan({ ...plan, plan: p })} options={PLANS.map((p) => ({ value: p, text: { en: p, ur: p, roman: p } }))} />
        <div className="grid grid-cols-2 gap-2">
          <BiInput label="admin.monthlyFee" help={<Help term="admin.monthlyFee" size="sm" />} type="number" inputMode="numeric" min={0} value={plan.monthly_fee} onChange={(e) => setPlan({ ...plan, monthly_fee: e.target.value })} className="num" />
          <BiInput label="admin.expiresOn" help={<Help term="admin.expiresOn" size="sm" />} type="date" value={plan.expires_on} onChange={(e) => setPlan({ ...plan, expires_on: e.target.value })} dir="ltr" data-testid="plan-expires" />
        </div>
        <BiInput label="admin.feeNote" help={<Help term="admin.feeNote" size="sm" />} value={plan.note} onChange={(e) => setPlan({ ...plan, note: e.target.value })} maxLength={200} />
        <div className="flex items-center gap-1">
          <div className="grid flex-1 grid-cols-3 gap-2">
            {[1, 3, 12].map((m) => (
              <button key={m} type="button" disabled={savePlan.isPending} onClick={async () => afterPlan(await savePlan.mutateAsync({ plan: plan.plan, monthly_fee: plan.monthly_fee === '' ? null : Number(plan.monthly_fee), note: plan.note, extend_months: m }))} className={`tap flex min-h-12 items-center justify-center gap-1 rounded-2xl bg-emerald-tint font-bold text-emerald-deep ${ur ? cls('sm') : 'text-sm'}`}>
                <CalendarClock size={16} /> +{m} {pick(m === 1 ? 'admin.month' : 'admin.months')}
              </button>
            ))}
          </div>
          <Help term="admin.extend" size="sm" />
        </div>
        <ErrorText error={savePlan.error} />
        <div className="flex items-center gap-1">
          <div className="grid flex-1 grid-cols-2 gap-2">
            <BiButton text="admin.savePlan" full loading={savePlan.isPending} onClick={async () => setSel(await savePlan.mutateAsync({ plan: plan.plan, monthly_fee: plan.monthly_fee === '' ? null : Number(plan.monthly_fee), note: plan.note, expires_on: plan.expires_on || null, clear_expiry: !plan.expires_on }))} data-testid="plan-save" />
            <BiButton text="admin.unlimited" variant="secondary" full loading={savePlan.isPending} onClick={async () => { setSel(await savePlan.mutateAsync({ clear_expiry: true })); setPlan({ ...plan, expires_on: '' }) }} />
          </div>
          <Help term="admin.unlimited" size="sm" />
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <BiInput label="admin.shopGrace" help={<Help term="admin.shopGrace" size="sm" />} type="number" inputMode="numeric" min={0} max={90} value={grace} onChange={(e) => setGrace(e.target.value)} className="num" />
          <BiButton text="common.save" variant="secondary" loading={savePlan.isPending} onClick={async () => { const r = await savePlan.mutateAsync({ set_grace: true, grace_days: grace === '' ? null : Number(grace) }); setSel({ ...r, grace_days: grace === '' ? null : Number(grace) }) }} />
        </div>
      </section>
      <section className="card flex flex-col gap-3">
        <span className="flex items-center gap-1"><BiLabel text="admin.modulesTitle" size="md" bold /><Help term="admin.modules" size="sm" /></span>
        <TradePicker catalogue={catalogue} plan={plan.plan} value={mods} onChange={setMods} />
        {modsDirty ? (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-gold bg-gold/15 px-3 py-2.5" data-testid="mods-unsaved" role="alert">
            <span className={`min-w-0 flex-1 font-bold text-ink ${ur ? cls('sm') : 'text-sm'}`}>{pick('admin.modsUnsaved')}</span>
            <BiButton text="admin.saveModules" size="md" loading={saveModules.isPending} onClick={async () => setSel(await saveModules.mutateAsync({ modules: mods }))} data-testid="mods-save-now" />
          </div>
        ) : sel.modules.includes('no_mobiles') && !sel.modules.includes('laptops') ? (
          <span className={`rounded-xl bg-emerald-tint px-3 py-2 font-semibold text-emerald-deep ${ur ? cls('sm') : 'text-xs'}`} data-testid="mods-acc-only">{pick('admin.accOnlySaved')}</span>
        ) : null}
        <ModulePicker catalogue={catalogue} plan={plan.plan} value={mods} onChange={setMods} />
        <ErrorText error={saveModules.error} />
        <BiButton text="admin.saveModules" variant="secondary" full loading={saveModules.isPending} onClick={async () => setSel(await saveModules.mutateAsync({ modules: mods }))} />
      </section>
    </div>
  )
}

function Logins({ sel, setSel, pwId }: P & { pwId: string | null }) {
  const { pick } = useLang()
  const inv = useInvalidate()
  const { data: reqs } = useGet<PwReq[]>(['pw-requests'], '/api/v1/admin/password-requests?open_only=true')
  // the person who asked for a new password (opened from their request), else the owner
  const [pwFor, setPwFor] = useState<PwReq | null>(null)
  useEffect(() => { if (pwId && reqs) setPwFor(reqs.find((r) => r.id === pwId) ?? null) }, [pwId, reqs])
  const [pw, setPw] = useState('')
  const [pwDone, setPwDone] = useState<{ name: string; phone: string; password: string } | null>(null)
  const setPassword = useDocMutation<{ password: string; user_id?: string }, { user_id: string; name: string; phone: string }>('POST', () => `/api/v1/admin/shops/${sel.id}/owner-password`)
  const [newPhone, setNewPhone] = useState('')
  const [phoneDone, setPhoneDone] = useState<{ name: string; phone: string } | null>(null)
  const setPhone = useDocMutation<{ phone: string; user_id?: string }, { user_id: string; name: string; phone: string }>('POST', () => `/api/v1/admin/shops/${sel.id}/owner-phone`)
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="card flex flex-col gap-3">
        <span className="flex items-center gap-1"><BiLabel text="admin.ownerPassword" size="md" bold /><Help term="admin.ownerPassword" size="sm" /></span>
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
            <a href={`https://wa.me/${waNumber(pwDone.phone)}?text=${encodeURIComponent(`${sel.name}\nMobile Shop\nLogin: ${pwDone.phone}\nNew password: ${pwDone.password}\n${SITE}`)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl bg-wa-fill font-bold text-white"><MessageCircle size={18} /> {pick('admin.sendWhatsapp')}</a>
          </div>
        ) : null}

        {/* owner 2026-12-02: the login number was typed wrong when the shop was opened */}
        <span className="mt-1 flex items-center gap-1"><BiLabel text="admin.loginPhone.t" size="md" bold /><Help term="admin.loginPhone" size="sm" /></span>
        <span className="text-sm text-muted">{pick('admin.loginPhone.now')}: <span className="num font-bold text-ink" dir="ltr">{phoneDone?.phone ?? pwFor?.phone ?? sel.owner_phone ?? '—'}</span>{pwFor ? <span> · {pwFor.name}</span> : null}</span>
        <div className="flex flex-col gap-2" data-testid="login-phone">
          <PhoneInput label="admin.loginPhone.new" value={newPhone} onChange={setNewPhone} />
          <BiButton text="common.save" variant="secondary" full disabled={!isMobileOk(newPhone)} loading={setPhone.isPending} onClick={async () => { const r = await setPhone.mutateAsync({ phone: newPhone, user_id: pwFor?.user_id }); setPhoneDone(r); setNewPhone(''); inv('admin-shops'); setSel(await get<AdminShop>(`/api/v1/admin/shops/${sel.id}`)) }} data-testid="login-phone-save" />
        </div>
        <ErrorText error={setPhone.error} />
        {phoneDone ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-sell p-3 text-sell-fg" data-testid="login-phone-done">
            <span className="text-sm font-bold">{pick('admin.loginPhone.done')}</span>
            <span className="num" dir="ltr">{phoneDone.name} · {phoneDone.phone}</span>
            <a href={`https://wa.me/${waNumber(phoneDone.phone)}?text=${encodeURIComponent(`${sel.name}\nMobile Shop\nLogin: ${phoneDone.phone}\n${SITE}`)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl bg-wa-fill font-bold text-white"><MessageCircle size={18} /> {pick('admin.sendWhatsapp')}</a>
          </div>
        ) : null}

        {/* owner 2026-11-15 (ADR-088): a new PIN and the password / PIN history — never the values */}
        <span className="mt-1 flex items-center gap-1"><BiLabel text="cred.adminPin" size="md" bold /><Help term="cred.adminPin" size="sm" /></span>
        <AdminCredentials key={sel.id} shopId={sel.id} userId={pwFor?.user_id} />
      </section>
      <div className="flex flex-col gap-4">
        <LoginCard key={`lc-${sel.id}`} shopId={sel.id} />
        <DemoCallCard key={`dc-${sel.id}-${sel.demo_call_at ?? ''}`} shop={sel} onSaved={setSel} />
      </div>
    </div>
  )
}

function More({ sel, setSel }: P) {
  const nav = useNavigate()
  const [branch, setBranch] = useState({ name: '', city: '' })
  const addBranch = useDocMutation<typeof branch, AdminShop>('POST', () => `/api/v1/admin/shops/${sel.id}/branches`, (b) => ({ name: b.name, city: b.city || null }))
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="card flex flex-col gap-3">
        <span className="flex items-center gap-1"><BiLabel text="admin.addBranch" size="md" bold /><Help term="admin.addBranch" size="sm" /></span>
        <BiLabel text="admin.branchHint" size="sm" tone="text-muted" />
        <BiInput label="auth.shopName" help={<Help term="admin.branchName" size="sm" />} value={branch.name} onChange={(e) => setBranch({ ...branch, name: e.target.value })} />
        <BiInput label="auth.city" help={<Help term="admin.city" size="sm" />} value={branch.city} onChange={(e) => setBranch({ ...branch, city: e.target.value })} />
        <ErrorText error={addBranch.error} />
        {addBranch.data ? <BiAlert text="shopc.branchAdded" kind="success" /> : null}
        <BiButton text="admin.addBranch" icon={<GitBranch size={20} />} variant="secondary" full loading={addBranch.isPending} disabled={branch.name.trim().length < 2} onClick={async () => { setSel(await addBranch.mutateAsync(branch)); setBranch({ name: '', city: '' }) }} />
      </section>
      <div className="flex flex-col gap-4">
        <ShopDataCard key={sel.id} shop={sel} onErased={() => nav('/control')} />
        <ShopBinCard shop={sel} onSaved={setSel} />
      </div>
    </div>
  )
}
