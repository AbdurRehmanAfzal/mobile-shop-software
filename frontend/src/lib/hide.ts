/** The eye on the screen (shopkeepers 2026-12-02, ADR-167): someone is standing at the counter, so
 *  the person at the screen closes the eye on cost and profit, the khata, dealers' balances or the
 *  asking prices. It is not a lock — no PIN, any login, one tap back. Every request then says what
 *  is hidden (`X-Hide`) and the server answers as it does for a login without those, so every
 *  module follows at once, downloads and print pages included. The choice is kept on this device,
 *  so a reload does not show what was hidden. Asking prices are masked by the app (they are not a
 *  permission): the stock list and a phone's page. */

import { create } from 'zustand'

/** the areas the server knows (privacy.service.SCREEN_AREAS) and what each takes away */
export const HIDE_AREAS = ['cost', 'ledger', 'dealer_totals'] as const
export type HideArea = (typeof HIDE_AREAS)[number]
const CAPS: Record<HideArea, string[]> = { cost: ['view_cost', 'view_profit'], ledger: ['view_ledger'], dealer_totals: ['view_dealer_totals'] }
const KEY = 'mobileshop.hide'

interface Saved { areas: HideArea[]; asking: boolean }
function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>
    return { areas: (v.areas ?? []).filter((a): a is HideArea => (HIDE_AREAS as readonly string[]).includes(a)), asking: !!v.asking }
  } catch { return { areas: [], asking: false } }
}
function save(s: Saved) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* kept for this visit only */ } }

interface HideState extends Saved {
  /** the menu is open */
  menu: boolean
  setMenu: (v: boolean) => void
  set: (areas: HideArea[], asking: boolean) => void
}

export const useHide = create<HideState>()((set) => ({
  ...load(),
  menu: false,
  setMenu: (menu) => set({ menu }),
  set: (areas, asking) => { save({ areas, asking }); set({ areas, asking }) },
}))

/** is anything hidden right now */
export const hideOn = (s: Saved = useHide.getState()) => s.areas.length > 0 || s.asking
/** the header a request carries while something is hidden */
export const hideHeader = (): string | null => { const a = useHide.getState().areas; return a.length ? a.join(',') : null }
/** is this capability closed by the eye */
export const hidesCap = (cap: string, areas: HideArea[] = useHide.getState().areas): boolean => areas.some((a) => CAPS[a].includes(cap))
