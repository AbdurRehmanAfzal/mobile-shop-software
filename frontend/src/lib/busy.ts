/** "Please wait" while a file is being made (shopkeepers 2026-11-30, ADR-152). A PDF of a long
 *  report is fetched, drawn and cut into pages on the device and takes several seconds; until now
 *  nothing on the screen said so. Every maker of a file or print page (`lib/share.ts`,
 *  `lib/files.ts`) runs inside `busy(...)`, and `BusyOverlay` shows what is happening. The step is
 *  told as it changes: getting the page, drawing it, page 2 of 5. */

import { create } from 'zustand'

export type BusyStep = 'file' | 'fetch' | 'draw' | 'pages' | 'open'
interface BusyState {
  /** how many makers are running (one inside another counts once on the screen) */
  n: number
  step: BusyStep
  page: number
  pages: number
}

export const useBusy = create<BusyState>()(() => ({ n: 0, step: 'file', page: 0, pages: 0 }))

/** lets the screen draw before heavy work goes on (the drawing of a page blocks the browser) */
export const paint = () => new Promise<void>((ok) => requestAnimationFrame(() => setTimeout(ok, 0)))

/** tell the overlay where the work is */
export async function busyStep(step: BusyStep, page = 0, pages = 0): Promise<void> {
  if (!useBusy.getState().n) return
  useBusy.setState({ step, page, pages })
  await paint()
}

/** run a maker with the overlay up; it comes down when the maker ends, also when it fails */
export async function busy<T>(step: BusyStep, fn: () => Promise<T>): Promise<T> {
  const first = useBusy.getState().n === 0
  useBusy.setState((s) => ({ n: s.n + 1, ...(first ? { step, page: 0, pages: 0 } : {}) }))
  if (first) await paint()
  try {
    return await fn()
  } finally {
    useBusy.setState((s) => ({ n: Math.max(0, s.n - 1) }))
  }
}
