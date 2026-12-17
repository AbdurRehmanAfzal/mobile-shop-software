/** A table that never slides sideways (ADR-185). While its columns fit they stand as a table; when
 *  the screen is narrower, every row folds into a small even grid with the column's name over each
 *  value — so the whole row is seen at once. For the tables drawn by hand (ledgers); lists use
 *  `ListView`, which folds only the columns that do not fit. */

import { useLayoutEffect, useRef, type ReactNode } from 'react'

export default function FitTable({ children, className = '', testid }: { children: ReactNode; className?: string; testid?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    const table = el?.querySelector('table')
    if (!el || !table) return
    const names = Array.from(table.querySelectorAll('thead th')).map((th) => (th.textContent ?? '').trim())
    const fit = () => {
      table.querySelectorAll('tbody tr').forEach((tr) => {
        let at = 0
        for (const td of Array.from(tr.children) as HTMLTableCellElement[]) { if (td.colSpan === 1) td.dataset.label = names[at] ?? ''; at += td.colSpan }
      })
      el.removeAttribute('data-fold')
      if (table.scrollWidth > el.clientWidth + 1) el.setAttribute('data-fold', '')
    }
    fit()
    void document.fonts?.ready.then(fit)
    if (typeof ResizeObserver === 'undefined') return
    let was = el.clientWidth
    const ro = new ResizeObserver(() => { if (el.clientWidth !== was) { was = el.clientWidth; fit() } })
    ro.observe(el)
    return () => ro.disconnect()
  })
  return <div ref={box} className={`fit-table ${className}`} data-testid={testid}>{children}</div>
}
