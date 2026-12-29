/** A short message when something is done (shopkeepers 2026-11-30, ADR-152): "Stock added",
 *  "Payment saved", "Deleted". It is shown only after the server said the work is done — the one
 *  place that knows is the API client (`lib/api.ts`), which calls `announce` for every write that
 *  succeeded; a screen never raises one for work it has only sent. Which write says what is the
 *  table below; writes that are not a finished piece of the user's work (a preview, a scan check,
 *  a login, the PIN lock) say nothing. */

import { create } from 'zustand'

export interface Toast { id: number; key: string; tone: 'ok' | 'info' }
interface ToastState { items: Toast[]; push: (key: string, tone?: Toast['tone']) => void; drop: (id: number) => void }

let seq = 0
const LIFE = 3600

export const useToasts = create<ToastState>()((set, get) => ({
  items: [],
  push: (key, tone = 'ok') => {
    const id = ++seq
    // at most three at a time; the same message twice in a row is one message
    const items = get().items.filter((t) => t.key !== key).slice(-2)
    set({ items: [...items, { id, key, tone }] })
    setTimeout(() => get().drop(id), LIFE)
  },
  drop: (id) => set({ items: get().items.filter((t) => t.id !== id) }),
}))

export const toast = (key: string, tone: Toast['tone'] = 'ok') => useToasts.getState().push(key, tone)

const ID = '[0-9a-fA-F-]{36}'
/** writes that are not a finished piece of work: nothing is said */
const SILENT = new RegExp(
  `^/api/v1/(?:auth/|me/|otp|ai/|delete-check/force/|privacy/(?:unlock|forgot)|files|attendance/check|barcodes/(?:check|count)|labels/|login-activity|notifications/${ID}/|sales/held|staff-access/[a-z_]+/request|verification/skip|plan/|public/|admin/shops/${ID}/demo-message$)|/preview(?:/|$)|/remind$`,
)
/** the first rule that matches says it; `M` = the method it is for (any when left out) */
const RULES: [RegExp, string, string?][] = [
  [/\/(?:void|cancel|undo|reverse|cancel-opening)$/, 'toast.undone'],
  [/\/replace$/, 'toast.corrected'],
  [new RegExp(`^/api/v1/admin/fee-payments/${ID}/correct$`), 'toast.corrected', 'POST'],
  [new RegExp(`^/api/v1/admin/shops/${ID}/(?:clear|erase)$`), 'toast.deleted', 'POST'],
  [/^\/api\/v1\/sales$/, 'toast.sale', 'POST'],
  [/^\/api\/v1\/purchases$/, 'toast.purchase', 'POST'],
  [/^\/api\/v1\/devices\/opening-stock$/, 'toast.stock', 'POST'],
  [/^\/api\/v1\/accessories(?:\/with-variants)?$/, 'toast.item', 'POST'],
  [new RegExp(`^/api/v1/accessories/${ID}/variants$`), 'toast.item', 'POST'],
  [new RegExp(`^/api/v1/accessories/${ID}/adjust$`), 'toast.stockChanged', 'POST'],
  [/^\/api\/v1\/bulk\/import\//, 'toast.imported', 'POST'],
  [/^\/api\/v1\/payments(?:\/settle\/.*|\/split)?$/, 'toast.payment', 'POST'],
  [/^\/api\/v1\/expenses$/, 'toast.expense', 'POST'],
  [/^\/api\/v1\/returns\/(?:sale|purchase)$/, 'toast.return', 'POST'],
  [/^\/api\/v1\/exchanges$/, 'toast.exchange', 'POST'],
  [/^\/api\/v1\/repairs$/, 'toast.repair', 'POST'],
  [new RegExp(`^/api/v1/repairs/${ID}/deliver$`), 'toast.delivered', 'POST'],
  [/^\/api\/v1\/parties$/, 'toast.person', 'POST'],
  [/^\/api\/v1\/loans$/, 'toast.amanat', 'POST'],
  [/^\/api\/v1\/transfers$/, 'toast.transfer', 'POST'],
  [/^\/api\/v1\/ledger\/transfers$/, 'toast.moneyMoved', 'POST'],
  [new RegExp(`^/api/v1/(?:ledger/transfers|cash-days/owner-money)/${ID}$`), 'toast.corrected', 'PUT'],
  [/^\/api\/v1\/cash-days\/close$/, 'toast.dayClosed', 'POST'],
  [/^\/api\/v1\/cash-days\/day\/[^/]+\/reopen$/, 'toast.undone', 'POST'],
  [/^\/api\/v1\/payments\/moved\/[^/]+\/undo$/, 'toast.undone', 'POST'], // ADR-209
  [/^\/api\/v1\/cash-days\/notebook\/[^/]+\/delete$/, 'toast.deleted', 'POST'],
  [/^\/api\/v1\/staff$/, 'toast.staff', 'POST'],
  [/^\/api\/v1\/(?:shops\/current|notifications\/settings|security\/rules|barcodes\/settings|privacy\/(?:pin|areas|reset|pin\/remove))$/, 'toast.settings'],
]

/** called by the API client after a write the server accepted */
export function announce(method: string, path: string): void {
  if (method === 'GET') return
  const p = path.split('?')[0]
  if (SILENT.test(p)) return
  const hit = RULES.find(([re, , m]) => (!m || m === method) && re.test(p))
  toast(hit ? hit[1] : method === 'DELETE' ? 'toast.deleted' : 'toast.saved')
}
