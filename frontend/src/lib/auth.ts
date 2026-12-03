import { setCurrency } from './format'
import { hidesCap, useHide } from './hide'
import { create } from 'zustand'
import { usePrivacy } from './privacy'
import { persist } from 'zustand/middleware'

export type Role = 'owner' | 'manager' | 'salesman' | 'technician'

export interface UserOut {
  id: string
  organisation_id: string
  name: string
  phone: string
  email: string | null
  role: Role
  locale: 'en' | 'ur'
  is_active: boolean
  has_pin?: boolean
  /** the product owner: may open shops (super admin) */
  is_superuser?: boolean
  /** ADR-146: what this login may do — the role less what the owner switched off for it */
  caps?: Cap[]
  /** ADR-147: of those the role has, what the owner's PIN lock holds back until it is opened */
  locked?: Cap[]
}

/** the server's capabilities a screen asks about (core/permissions.py) */
export type Cap = 'view_cost' | 'view_profit' | 'view_sale_history' | 'view_dealer_totals' | 'view_ledger' | 'reports_all' | 'reports_own' | 'export' | 'manage_settings' | 'manage_staff'

/** ADR-146: may this login do it? The server's own list decides; a login stored before the list
 *  existed answers by its role, exactly as the screens did until now. */
export function canDo(user: UserOut | null | undefined, cap: Cap): boolean {
  if (!user) return false
  // ADR-167: closed by the eye on this screen (the server leaves it out of its answers too)
  if (hidesCap(cap)) return false
  // ADR-147: while the owner's PIN lock is open, the unlocked list (held in memory only)
  const open = usePrivacy.getState().openCaps
  if (open) return open.includes(cap)
  if (user.caps) return user.caps.includes(cap)
  const boss = user.role === 'owner' || user.role === 'manager'
  if (cap === 'view_cost' || cap === 'view_profit' || cap === 'reports_all') return boss
  return true
}

export interface ShopOut {
  id: string
  name: string
  name_ur: string | null
  city: string | null
  phone: string | null
  default_locale: 'en' | 'ur'
  tax_enabled: boolean
  is_active: boolean
  /** docs/30 */
  logo_path?: string | null
  currency?: { symbol: string; position: 'before' | 'after'; decimals: 0 | 2 } | null
}

export interface PlanOut {
  modules?: string[]
  modules_custom?: boolean
  plan: string
  expires_at: string | null
  days_left: number | null
  monthly_fee: string
  status: 'unlimited' | 'ok' | 'due_soon' | 'expired' | 'locked'
  grace_days: number
}

export interface MeOut {
  user: UserOut
  shops: ShopOut[]
  active_shop_id: string | null
  plan?: PlanOut | null
}

interface AuthState {
  accessToken: string | null
  refreshToken: string | null
  me: MeOut | null
  activeShopId: string | null
  setSession: (tokens: { access_token: string; refresh_token: string }, me: MeOut) => void
  setTokens: (tokens: { access_token: string; refresh_token: string }) => void
  setMe: (me: MeOut) => void
  setActiveShop: (shopId: string) => void
  logout: () => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      me: null,
      activeShopId: null,
      setSession: (tokens, me) =>
        set({
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token,
          me,
          activeShopId: me.active_shop_id ?? me.shops[0]?.id ?? null,
        }),
      setTokens: (tokens) => set({ accessToken: tokens.access_token, refreshToken: tokens.refresh_token }),
      setMe: (me) => set({ me }),
      setActiveShop: (shopId) => set({ activeShopId: shopId }),
      logout: () => {
        // owner 2026-11-14 (ADR-074): this phone's / browser's login session ends on the server too
        const t = get().accessToken
        if (t) void fetch(`${import.meta.env.VITE_API_URL?.replace(/\/$/, '') ?? ''}/api/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${t}` } }).catch(() => undefined)
        try { localStorage.removeItem('mobileshop.cache') } catch { /* private mode */ }
        set({ accessToken: null, refreshToken: null, me: null, activeShopId: null })
      },
    }),
    { name: 'mobileshop.auth' },
  ),
)

/** ADR-146: one hook for "may this login see / do it" — never a role comparison for these */
export const useCan = (cap: Cap): boolean => {
  usePrivacy((p) => p.openCaps) // re-render when the PIN lock opens or closes
  useHide((h) => h.areas) // … and when the eye opens or closes
  return useAuth((s) => canDo(s.me?.user, cap))
}

/** ADR-147: hidden by the owner's PIN lock (not by a switch): show it masked, with the eye */
export const isLocked = (user: UserOut | null | undefined, cap: Cap): boolean => hidesCap(cap) || (!usePrivacy.getState().openCaps && !!user?.locked?.includes(cap))
export const useLocked = (cap: Cap): boolean => {
  usePrivacy((p) => p.openCaps)
  useHide((h) => h.areas)
  return useAuth((s) => isLocked(s.me?.user, cap))
}

export const activeShop = (s: AuthState): ShopOut | undefined =>
  s.me?.shops.find((x) => x.id === s.activeShopId)

// the active shop's currency label for every money text in the app (docs/30)
const syncCurrency = (st: AuthState) => setCurrency(activeShop(st)?.currency ?? null)
syncCurrency(useAuth.getState())
useAuth.subscribe(syncCurrency)
