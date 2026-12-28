/** Pieces the provider's shop list and a customer's own page both use (owner 2026-12-28, ADR-205:
 *  the shop sheet became its own page, `/control/shops/:id`). */

import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'

export interface AdminShop { id: string; organisation_id: string; name: string; city: string | null; city_key?: string; owner_name: string | null; owner_phone: string | null; users: number; branches: number; created_at: string; plan: string; plan_expires_at: string | null; days_left: number | null; monthly_fee: string; signup_source?: string | null; fee_note: string | null; plan_status: 'unlimited' | 'ok' | 'due_soon' | 'expired' | 'locked'; modules: string[]; modules_custom: boolean; grace_days?: number | null; fee_due?: string; fee_deal?: { plan: string; price: string; months: number | null; months_left: number | null; note: string | null } | null; deleted_at?: string | null; deleted_reason?: string | null; frozen_at?: string | null; frozen_reason?: string | null; demo_call_at?: string | null; demo_note?: string | null }
export interface PwReq { id: string; shop_id: string; shop_name: string; user_id: string; name: string; phone: string; role: string; sent_to: string; created_at: string }
export interface ModuleCatalogue { modules: Record<string, { en: string; ur: string }>; plans: Record<string, string[]> }
export const PLANS = ['trial', 'basic', 'pro', 'chain'] as const

/** ADR-122: what the shop trades, as three plain ticks. They write the same module list the
 *  server already reads (`accessories`, `laptops`, and `no_mobiles` for "no mobiles") — the first
 *  change turns "follow the plan" into a hand-picked list. One line always stays on. */
const TRADE = ['mobiles', 'laptops', 'accessories'] as const
const TRADE_KEYS = ['no_mobiles', 'laptops', 'accessories']
export function TradePicker({ catalogue, plan, value, onChange }: { catalogue: ModuleCatalogue | undefined; plan: string; value: string[] | null; onChange: (v: string[] | null) => void }) {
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
export function ModulePicker({ catalogue, plan, value, onChange }: { catalogue: ModuleCatalogue | undefined; plan: string; value: string[] | null; onChange: (v: string[] | null) => void }) {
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

export function PlanChip({ s }: { s: AdminShop }) {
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
