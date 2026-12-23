/** How lists are shown — cards or a table (shopkeepers 2026-12-16, ADR-183). One choice for every list,
 *  kept on this device; which columns a list shows and how many rows a page has are kept too. The
 *  stock list has four views of its own (ADR-054 / `StockViews`): cards and table go together with it. */

import { create } from 'zustand'

export type ListMode = 'cards' | 'table'
const KEY = 'lists.view'
const SIZE = 'lists.size'
const STOCK = 'stock.view'
const cols = (id: string) => `lists.cols.${id}`
const sorts = (id: string) => `lists.sort.${id}`

function read(k: string): string | null {
  try { return localStorage.getItem(k) } catch { return null }
}
function write(k: string, v: string) {
  try { localStorage.setItem(k, v) } catch { /* private mode: kept for this visit only */ }
}

export const SIZES = [25, 50, 100, 0] as const // 0 = all

interface State { mode: ListMode; size: number; setMode: (m: ListMode) => void; setSize: (n: number) => void }
export const useListView = create<State>()((set) => ({
  mode: read(KEY) === 'table' ? 'table' : 'cards',
  size: (SIZES as readonly number[]).includes(Number(read(SIZE) ?? 25)) ? Number(read(SIZE) ?? 25) : 25,
  setMode: (mode) => {
    write(KEY, mode)
    // the stock list follows, unless it stands on its own grid / list view and cards were picked
    const stock = read(STOCK)
    if (mode === 'table' || stock === 'table') write(STOCK, mode)
    set({ mode })
  },
  setSize: (size) => { write(SIZE, String(size)); set({ size }) },
}))

/** the shopkeeper's own ticks over a list's usual columns: `{ city: true, total: false }` */
export function loadCols(id: string): Record<string, boolean> {
  try {
    const v = JSON.parse(read(cols(id)) ?? '{}') as unknown
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'))
  } catch { return {} }
}
export const saveCols = (id: string, v: Record<string, boolean>) => write(cols(id), JSON.stringify(v))

/** the order a list was last sorted in on this device (shopkeepers 2026-12-23): null = the server's own order */
export function loadSort(id: string): { key: string; up: boolean } | null {
  try {
    const v = JSON.parse(read(sorts(id)) ?? 'null') as { key?: unknown; up?: unknown } | null
    return v && typeof v.key === 'string' && typeof v.up === 'boolean' ? { key: v.key, up: v.up } : null
  } catch { return null }
}
export const saveSort = (id: string, v: { key: string; up: boolean } | null) => write(sorts(id), JSON.stringify(v))

type Value = string | number | null | undefined
/** rows in the order of one column: numbers as numbers, words as words, empty ones last either way */
export function sortBy<T>(rows: T[], get: (r: T) => Value, up: boolean): T[] {
  const empty = (v: Value) => v === null || v === undefined || v === ''
  return rows.map((r) => ({ r, v: get(r) })).sort((a, b) => {
    if (empty(a.v) || empty(b.v)) return empty(a.v) === empty(b.v) ? 0 : empty(a.v) ? 1 : -1
    const d = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), undefined, { numeric: true })
    return up ? d : -d
  }).map((x) => x.r)
}

/** the rows of one page; a page past the end falls back to the last one */
export function pageOf<T>(rows: T[], page: number, size: number): { rows: T[]; page: number; pages: number; from: number } {
  if (!size) return { rows, page: 0, pages: 1, from: 0 }
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const p = Math.min(Math.max(0, page), pages - 1)
  return { rows: rows.slice(p * size, p * size + size), page: p, pages, from: p * size }
}

/** the columns that fit beside the name, the most important first (a smaller `rank` wins, then the
 *  list's own order); the rest are shown under the row, so a table never slides sideways (ADR-185) */
export function fitCols(cols: { key: string; rank: number; width: number }[], room: number): Set<string> {
  const keep = new Set<string>()
  let left = room
  for (const c of cols.map((x, i) => ({ ...x, i })).sort((a, b) => a.rank - b.rank || a.i - b.i)) {
    if (c.width <= left) { keep.add(c.key); left -= c.width }
  }
  return keep
}
