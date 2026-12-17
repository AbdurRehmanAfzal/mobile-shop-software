/** What the shop's menu holds, once for every screen size (ADR-184): the laptop side panel and the
 *  phone's menu read this list, so a page can never be on one of them only. Order: the owner's
 *  (ADR-145) — the work done all day first, then the other jobs, then the shop's own pages. */

import { ArrowLeftRight, BarChart3, CalendarDays, Landmark, LineChart, Package, Settings, UserCog, Users, type LucideIcon } from 'lucide-react'
import { useAuth, useCan } from '@/lib/auth'
import { moduleFor, useModules, useTrade } from '@/lib/modules'
import { jobsFor } from '@/features/counter/jobs'

export interface ShopLink { to: string; key: string; Icon: LucideIcon; roles?: string[] }
export interface Quick { id: string; to: string; label: string; Icon: LucideIcon; tone: string; ink: string; soft: string; fkey: string; homeOnly?: boolean }

const MANAGERS = ['owner', 'manager']
const SHOP_LINKS: ShopLink[] = [
  { to: '/audit', key: 'audit.title', Icon: LineChart, roles: MANAGERS },
  { to: '/hisaab', key: 'counter.dayTitle', Icon: CalendarDays },
  { to: '/reports', key: 'more.reports', Icon: BarChart3 },
  { to: '/more/cash', key: 'more.cashAccounts', Icon: Landmark, roles: MANAGERS },
  { to: '/purchases', key: 'nav.purchases', Icon: Package },
  { to: '/more/staff', key: 'more.staff', Icon: UserCog, roles: ['owner'] },
  { to: '/more/settings', key: 'more.settings', Icon: Settings, roles: ['owner'] },
]

/** owner 2026-11-26 (ADR-145): the work done all day comes first, in this order — sell, purchase,
 *  People & khata, Sale & purchase, return, stock — then the other jobs. */
const FIRST = ['sell', 'addStock', 'people', 'trade', 'return', 'stock']
const PAGES: Quick[] = [
  { id: 'people', to: '/parties', label: 'party.title', Icon: Users, tone: 'bg-khata text-khata-fg', ink: 'text-khata-icon', soft: 'bg-khata-soft text-khata-icon', fkey: '' },
  { id: 'trade', to: '/sale-purchase', label: 'nav.trade', Icon: ArrowLeftRight, tone: 'bg-khata text-khata-fg', ink: 'text-sell-icon', soft: 'bg-sell-soft text-sell-icon', fkey: '' },
]

/** `jobs` holds the home-only ones too (the phone has room for them; the side panel leaves them out) */
export function useShopMenu(): { jobs: Quick[]; links: ShopLink[] } {
  const has = useModules()
  const role = useAuth((s) => s.me?.user.role)
  const trade = useTrade()
  const canAudit = useCan('view_profit') // ADR-146: the Shop Audit is the profit pages
  const allowed = (to: string) => !moduleFor(to) || has(moduleFor(to)!)
  const every: Quick[] = [...jobsFor(trade).filter((j) => !j.module || has(j.module)), ...PAGES.filter((p) => allowed(p.to))]
  return {
    jobs: [...FIRST.flatMap((id) => every.filter((x) => x.id === id)), ...every.filter((x) => !FIRST.includes(x.id))],
    links: SHOP_LINKS.filter((l) => (l.to !== '/audit' || canAudit) && (!l.roles || (role !== undefined && l.roles.includes(role))) && allowed(l.to)),
  }
}
