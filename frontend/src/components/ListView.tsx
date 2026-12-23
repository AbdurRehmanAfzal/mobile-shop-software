/** Any list as cards or as a table (shopkeepers 2026-12-16, ADR-183): a column per detail, sort by a
 *  heading, pick the columns, 25 rows a page, and at the end of every row the buttons that list has —
 *  open, edit, delete and its own. `children` are the list's cards, drawn as they always were.
 *
 *  A table never slides sideways (ADR-185): what does not fit beside the name stands under its row.
 *  A table shows what the server sent and adds nothing up; its buttons are the live ones (`RowActions`,
 *  `BillActions`, …), never a second way to edit or delete. One choice for every list (`useListView`). */

import { ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight, Columns3, Eye, RotateCcw, Rows3, Table2, type LucideIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { BiButton, BiLabel, useLang } from './Bilingual'
import Help from './Help'
import { MoneyText, Sheet, fmtDate } from './ui'
import { formatMoney } from '@/lib/format'
import { fitCols, loadCols, loadSort, pageOf, saveCols, saveSort, SIZES, sortBy, useListView } from '@/lib/listView'

type Value = string | number | null | undefined
export interface Col<T> {
  key: string
  label: string
  /** the value sorted by, and shown when there is no `cell` */
  get: (r: T) => Value
  cell?: (r: T) => ReactNode
  /** money: true in plain ink, 'get' green, 'give' red, 'signed' a profit that can be a loss */
  money?: true | 'get' | 'give' | 'signed'
  num?: boolean
  date?: boolean
  ltr?: boolean
  /** not ticked at first */
  off?: boolean
  /** left out altogether while no row has a value: cost and profit a login is not given */
  auto?: boolean
  /** how early it is kept beside the name on a narrow screen: 0 first (see `rankOf`) */
  main?: number
}
export type SortBy = { key: string; up: boolean } | null

interface TableProps<T> {
  /** names the list: its ticked columns are kept under it */
  id: string
  rows: T[]
  cols: Col<T>[]
  rowKey: (r: T) => string
  onOpen?: (r: T) => void
  canOpen?: (r: T) => boolean
  actions?: (r: T) => ReactNode
  /** a deleted entry */
  dim?: (r: T) => boolean
  sel?: { has: (r: T) => boolean; toggle: (r: T) => void }
}

/** the server's money (text) as a number to sort by */
export const amt = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? null : Number(v))
const none = (v: Value) => v === null || v === undefined || v === ''

/** a small button for one row: an icon with its name for the screen reader and on hover */
export function RowBtn({ Icon, label, onClick, tone = 'text-ink', solid = false, testid }: { Icon: LucideIcon; label: string; onClick: () => void; tone?: string; solid?: boolean; testid?: string }) {
  const { pick } = useLang()
  return (
    <button type="button" aria-label={pick(label)} title={pick(label)} onClick={(e) => { e.stopPropagation(); onClick() }} className={`tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${solid ? 'bg-in-fill text-white' : `border border-line bg-surface ${tone}`}`} data-testid={testid}>
      <Icon size={16} />
    </button>
  )
}

/** Cards | Table, and for a table its columns */
function Bar<T>({ id, cols, ticks, onTicks, fixed, sort }: { id: string; cols: Col<T>[]; ticks: Record<string, boolean>; onTicks: (v: Record<string, boolean>) => void; fixed?: boolean; sort?: { by: SortBy; set: (s: SortBy) => void } }) {
  const { pick, ur, cls } = useLang()
  const { mode, setMode } = useListView()
  const [open, setOpen] = useState(false)
  const table = fixed || mode === 'table'
  const small = ur ? cls('sm') : 'text-[13px]'
  const choices: { m: 'cards' | 'table'; Icon: LucideIcon }[] = [{ m: 'cards', Icon: Rows3 }, { m: 'table', Icon: Table2 }]
  return (
    <div className="flex flex-wrap items-center gap-1.5 print:hidden" data-testid={`lv-bar-${id}`}>
      {fixed ? null : (
        <div role="radiogroup" aria-label={pick('lv.how')} className="flex rounded-2xl border border-line bg-surface p-1">
          {choices.map(({ m, Icon }) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`tap inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 font-bold ${mode === m ? 'bg-ink text-ground' : 'text-muted'} ${small}`} data-testid={`lv-${m}`}>
              <Icon size={16} />{pick(`stock.view.${m}`)}
            </button>
          ))}
        </div>
      )}
      {table ? (
        <button type="button" onClick={() => setOpen(true)} className={`tap inline-flex min-h-12 items-center gap-1.5 rounded-2xl border border-line bg-surface px-3 font-bold text-ink ${small}`} data-testid="lv-fields">
          <Columns3 size={16} />{pick('stock.fields.button')}
        </button>
      ) : null}
      {/* shopkeepers 2026-12-23: cards are sorted from here, a table by its headings (the same order) */}
      {sort && !table ? <SortPick cols={cols} by={sort.by} set={sort.set} /> : null}
      {fixed ? null : <Help term="lists.view" size="sm" />}
      <Sheet open={open} onClose={() => setOpen(false)} title="lv.fieldsTitle">
        <div className="flex flex-col gap-3" data-testid="lv-fields-sheet">
          <BiLabel text="lv.fieldsHint" size="sm" tone="text-muted" />
          <div className="grid grid-cols-2 gap-2">
            {cols.slice(1).map((c) => {
              const on = ticks[c.key] ?? !c.off
              return (
                <button key={c.key} type="button" role="checkbox" aria-checked={on} onClick={() => onTicks({ ...ticks, [c.key]: !on })} className={`tap flex min-h-12 items-center gap-2 rounded-2xl border-2 px-3 text-start font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`} data-testid={`lv-field-${c.key}`}>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${on ? 'border-ground bg-ground text-ink' : 'border-line'}`}>{on ? '✓' : ''}</span>
                  {pick(c.label)}
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <BiButton text="stock.fields.reset" icon={<RotateCcw size={18} />} variant="secondary" full onClick={() => onTicks({})} />
            <BiButton text="common.done" full onClick={() => setOpen(false)} />
          </div>
        </div>
      </Sheet>
    </div>
  )
}

/** the order of a list: a detail of its rows and which way (shopkeepers 2026-12-23) */
function SortPick<T>({ cols, by, set }: { cols: Col<T>[]; by: SortBy; set: (s: SortBy) => void }) {
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-[13px]'
  return (
    <span className={`flex min-w-0 items-center gap-1 rounded-2xl border border-line bg-surface p-1 ${small}`} data-testid="lv-sortbar">
      <ArrowDownUp size={16} className="ms-1.5 shrink-0 text-muted" aria-hidden />
      <select aria-label={pick('lv.sortBy')} value={by?.key ?? ''} onChange={(e) => { const c = cols.find((x) => x.key === e.target.value); set(c ? { key: c.key, up: !(c.money || c.num || c.date) } : null) }} className="min-h-10 min-w-0 max-w-[11rem] rounded-xl bg-surface px-1.5 font-bold text-ink" data-testid="lv-sort-cards">
        <option value="">{pick('lv.sortNone')}</option>
        {cols.map((c) => <option key={c.key} value={c.key}>{pick(c.label)}</option>)}
      </select>
      {by ? <button type="button" aria-label={pick('lv.turn')} title={pick(by.up ? 'lv.sortUp' : 'lv.sortDown')} onClick={() => set({ key: by.key, up: !by.up })} className="tap inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-line px-2 font-bold text-ink" data-testid="lv-sort-turn">{by.up ? <ArrowUp size={16} /> : <ArrowDown size={16} />}<span>{pick(by.up ? 'lv.sortUp' : 'lv.sortDown')}</span></button> : null}
    </span>
  )
}

/** how early a column is kept beside the name when the screen is narrow: the list's own word, else
 *  money, then counts and the state, then the rest */
const rankOf = <T,>(c: Col<T>) => c.main ?? (c.money ? 1 : c.num || c.key === 'status' ? 2 : 3)
const plain = <T,>(c: Col<T>, r: T) => { const v = c.get(r); return none(v) ? '' : c.money ? formatMoney(v) : String(v) }

/** The table itself (ADR-185). It never slides sideways: the columns that fit stand beside the name,
 *  the others under the row with their names over them, so every detail of a row is seen at once. */
export function Table<T>({ id, rows, cols, rowKey, onOpen, canOpen, actions, dim, sel, sort, foot, testid }: TableProps<T> & { sort?: { by: SortBy; set: (s: SortBy) => void }; foot?: ReactNode; testid?: string }) {
  const { pick, ur, cls } = useLang()
  const { size, setSize } = useListView()
  const own = useState<SortBy>(null)
  const [by, setBy] = sort ? [sort.by, sort.set] : own
  const [at, setAt] = useState(0)
  const col = by ? cols.find((c) => c.key === by.key) : undefined
  const page = pageOf(col ? sortBy(rows, col.get, by!.up) : rows, at, size)
  const head = ur ? cls('sm') : 'text-[12px] font-bold'
  const small = ur ? cls('sm') : 'text-[13px] font-semibold'
  const tiny = ur ? 'ur text-[11px] !leading-snug' : 'text-[10.5px] font-semibold leading-tight'
  const right = (c: Col<T>) => !!(c.money || c.num)
  const opens = (r: T) => !!onOpen && (canOpen ? canOpen(r) : true)
  const Prev = ur ? ChevronRight : ChevronLeft
  const Next = ur ? ChevronLeft : ChevronRight
  const acts = !!(onOpen || actions)

  // one pass with every column on one line gives each column's own width; what fits is worked out from it
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [fonts, setFonts] = useState(0)
  const [seen, setSeen] = useState<{ key: string; w: Record<string, number> } | null>(null)
  const long = cols.map((c) => page.rows.reduce((m, r) => Math.max(m, plain(c, r).length), 0))
  const key = `${fonts}|${ur}|${acts}|${page.rows.length}|${cols.map((c, i) => `${pick(c.label)}:${long[i]}`).join('|')}`
  const measuring = seen?.key !== key
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    setWidth(el.clientWidth)
    let on = true
    void document.fonts?.ready.then(() => { if (on) setFonts(1) })
    if (typeof ResizeObserver === 'undefined') return () => { on = false }
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => { on = false; ro.disconnect() }
  }, [])
  useLayoutEffect(() => {
    if (!measuring || !box.current) return
    const w: Record<string, number> = {}
    box.current.querySelectorAll<HTMLElement>('th[data-w]').forEach((th) => { w[th.dataset.w!] = Math.ceil(th.getBoundingClientRect().width) })
    setSeen({ key, w })
  }, [measuring, key])

  const w = seen?.w ?? {}
  const name = Math.min(w[cols[0].key] ?? 0, width < 480 ? 128 : 210)
  const free = width - name - (sel ? 40 : 0) - 2
  const fits = (n: number) => fitCols(cols.slice(1).map((c) => ({ key: c.key, rank: rankOf(c), width: w[c.key] ?? 0 })), n)
  // the buttons keep a column of their own while enough of the row is left for the figures
  const side = acts && (measuring || !width || free - (w._acts ?? 0) >= 300 || fits(free - (w._acts ?? 0)).size === cols.length - 1)
  const keep = measuring || !width ? null : fits(free - (side ? w._acts ?? 0 : 0))
  const beside = keep ? cols.filter((c, i) => !i || keep.has(c.key)) : cols
  // what went under the row; a column empty on the whole page says nothing there
  const under = keep ? cols.filter((c, i) => i && !keep.has(c.key) && long[i]) : []
  const span = beside.length + (sel ? 1 : 0) + (side ? 1 : 0)
  const turn = (k: string) => { setBy(by?.key === k ? (by.up ? { key: k, up: false } : null) : { key: k, up: true }); setAt(0) }

  function value(c: Col<T>, r: T): ReactNode {
    if (c.cell) return c.cell(r) ?? <span className="text-muted">—</span>
    const v = c.get(r)
    if (none(v)) return <span className="text-muted">—</span>
    if (c.date) return <span dir="ltr">{fmtDate(String(v))}</span>
    if (c.money === 'get' || c.money === 'give') return <span className={Number(v) ? (c.money === 'get' ? '[&>span]:!text-get' : '[&>span]:!text-out') : ''}><MoneyText value={v} tone={Number(v) ? 'ink' : 'muted'} size="sm" /></span>
    if (c.money) return <MoneyText value={v} tone={c.money === 'signed' ? 'auto' : 'ink'} signed={c.money === 'signed'} size="sm" />
    return v
  }
  const buttons = (r: T) => (
    <span className="flex flex-wrap items-center gap-1" data-testid="lv-actions" onClick={(e) => e.stopPropagation()}>
      {opens(r) ? <RowBtn Icon={Eye} label="lv.open" onClick={() => onOpen!(r)} testid="lv-open" /> : null}
      {actions?.(r)}
    </span>
  )

  return (
    <div className="card overflow-hidden p-0" data-testid={testid ?? `lv-table-${id}`}>
      {under.length ? (
        // a heading sorts; what stands under the rows is sorted from here
        <div className={`flex items-center gap-1.5 border-b border-line bg-ground px-3 py-1.5 text-muted ${small}`}>
          <label className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0">{pick('lv.sortBy')}</span>
            <select value={by?.key ?? ''} onChange={(e) => { setBy(e.target.value ? { key: e.target.value, up: true } : null); setAt(0) }} className="min-h-9 min-w-0 rounded-xl border border-line bg-surface px-2 font-bold text-ink" data-testid="lv-sortby">
              <option value="">—</option>
              {cols.map((c) => <option key={c.key} value={c.key}>{pick(c.label)}</option>)}
            </select>
          </label>
          {by ? <button type="button" aria-label={pick('lv.turn')} title={pick('lv.turn')} onClick={() => { setBy({ key: by.key, up: !by.up }); setAt(0) }} className="tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink" data-testid="lv-turn">{by.up ? <ArrowUp size={16} /> : <ArrowDown size={16} />}</button> : null}
        </div>
      ) : null}
      <div ref={box} className={measuring ? 'overflow-hidden' : 'overflow-x-clip'}>
        <table className={`border-collapse text-sm ${measuring ? 'w-max' : 'w-full'}`}>
          <thead className="bg-ground">
            <tr>
              {sel ? <th className="w-10 border-b border-line px-2" /> : null}
              {beside.map((c, i) => {
                const on = by?.key === c.key
                return (
                  <th key={c.key} data-w={c.key} aria-sort={on ? (by!.up ? 'ascending' : 'descending') : undefined} className={`border-b border-line p-0 ${i ? 'border-s' : ''}`}>
                    <button type="button" onClick={() => turn(c.key)} className={`tap flex min-h-11 w-full items-center gap-1 whitespace-nowrap px-2.5 ${right(c) ? 'justify-end' : 'justify-start'} ${on ? 'text-emerald-deep' : 'text-muted'} ${head}`} data-testid={`lv-sort-${c.key}`}>
                      {pick(c.label)}
                      {on ? by!.up ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : null}
                    </button>
                  </th>
                )
              })}
              {side ? <th data-w="_acts" className={`border-b border-s border-line px-2.5 text-start text-muted ${head}`}>{pick('lv.actions')}</th> : null}
            </tr>
          </thead>
          {page.rows.map((r, i) => {
            const picked = sel?.has(r)
            const below = under.length > 0 || (acts && !side)
            const line = below ? '' : 'border-b border-line'
            return (
              // one person / bill / unit: its line, and under it the details that did not fit beside
              <tbody key={rowKey(r)} onClick={opens(r) ? () => onOpen!(r) : undefined} className={`${picked ? 'bg-emerald-tint' : i % 2 ? 'bg-ground' : 'bg-surface'} ${opens(r) ? 'cursor-pointer hover:bg-emerald-tint' : ''}`} data-testid="lv-row">
                <tr>
                  {sel ? <td rowSpan={below ? 2 : 1} className="border-b border-line px-2 text-center" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={pick('lv.pick')} checked={!!picked} onChange={() => sel.toggle(r)} className="h-5 w-5 accent-[rgb(var(--emerald))]" /></td> : null}
                  {beside.map((c, j) => (
                    <td key={c.key} className={`px-2.5 py-2 ${line} ${j ? `whitespace-nowrap ${below ? '' : 'border-s'}` : 'font-bold text-ink'} ${right(c) ? 'num text-end' : ''} ${dim?.(r) ? 'opacity-60' : ''}`} data-col={c.key}>
                      {j === 0 ? (
                        <span className="flex items-baseline gap-2">
                          <span className="num text-[11px] font-semibold text-muted">{page.from + i + 1}</span>
                          <span className={`${measuring ? 'block max-w-[220px] truncate' : 'line-clamp-2 min-w-0 [overflow-wrap:anywhere]'} ${dim?.(r) ? 'line-through' : ''}`} dir="auto">{value(c, r)}</span>
                        </span>
                      ) : right(c) || c.ltr ? <span dir="ltr">{value(c, r)}</span> : <span className="inline-block max-w-[200px] truncate align-middle" dir="auto">{value(c, r)}</span>}
                    </td>
                  ))}
                  {side ? <td className={`border-s border-line px-2 py-1.5 ${line}`}>{buttons(r)}</td> : null}
                </tr>
                {below ? (
                  <tr>
                    <td colSpan={span - (sel ? 1 : 0)} className="border-b border-line px-2.5 pb-2.5 pt-0">
                      {under.length ? (
                        <span className={`grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-x-2.5 gap-y-1.5 rounded-xl bg-ink/[0.035] px-2.5 py-2 lg:grid-cols-[repeat(auto-fill,minmax(104px,1fr))] ${dim?.(r) ? 'opacity-60' : ''}`} data-testid="lv-under">
                          {under.map((c) => {
                            const n = long[cols.indexOf(c)]
                            return (
                              <span key={c.key} className={`flex min-w-0 flex-col ${n > 34 ? 'col-span-full' : n > 13 ? 'col-span-2' : ''}`} data-col={c.key}>
                                <span className={`text-muted ${tiny}`}>{pick(c.label)}</span>
                                <span className="text-[13px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]" dir={right(c) || c.ltr ? 'ltr' : 'auto'}><span className={right(c) || c.ltr ? 'block text-start rtl:text-end' : ''}>{value(c, r)}</span></span>
                              </span>
                            )
                          })}
                        </span>
                      ) : null}
                      {acts && !side ? <span className="mt-2 block">{buttons(r)}</span> : null}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            )
          })}
          {foot ? <tfoot className="bg-ground"><tr><td colSpan={span} className="px-3 py-2.5 font-extrabold text-ink">{foot}</td></tr></tfoot> : null}
        </table>
      </div>
      <div className={`flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-muted ${small}`}>
        <label className="flex items-center gap-1.5">
          {pick('lv.perPage')}
          <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setAt(0) }} className="min-h-9 rounded-xl border border-line bg-surface px-2 font-bold text-ink" data-testid="lv-size">
            {SIZES.map((s) => <option key={s} value={s}>{s || pick('common.all')}</option>)}
          </select>
        </label>
        <span className="flex items-center gap-1.5">
          <span className="num" dir="ltr" data-testid="lv-range">{page.from + 1}–{page.from + page.rows.length} / {rows.length}</span>
          {page.pages > 1 ? (
            <>
              <button type="button" aria-label={pick('lv.prev')} disabled={!page.page} onClick={() => setAt(page.page - 1)} className="tap inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink disabled:opacity-40" data-testid="lv-prev"><Prev size={16} /></button>
              <button type="button" aria-label={pick('lv.next')} disabled={page.page >= page.pages - 1} onClick={() => setAt(page.page + 1)} className="tap inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink disabled:opacity-40" data-testid="lv-next"><Next size={16} /></button>
            </>
          ) : null}
        </span>
      </div>
    </div>
  )
}

/** `fixed`: always a table (the stock list decides for itself); `bare`: follows the choice without
 *  showing the switch again (the second list of a screen) */
/** `children`: the list's cards. Given as a function of the rows, the cards follow the list's sort
 *  too (shopkeepers 2026-12-23) — the same order as the table's, kept on this device per list. */
export default function ListView<T>({ children, fixed, bare, ...t }: TableProps<T> & { children?: ReactNode | ((rows: T[]) => ReactNode); fixed?: boolean; bare?: boolean }) {
  const mode = useListView((s) => s.mode)
  const [ticks, setTicks] = useState(() => loadCols(t.id))
  const [by, setByRaw] = useState<SortBy>(() => loadSort(t.id))
  const setBy = (s: SortBy) => { setByRaw(s); saveSort(t.id, s) }
  const cols = t.cols.filter((c) => !c.auto || t.rows.some((r) => !none(c.get(r))))
  const shown = cols.filter((c, i) => i === 0 || (ticks[c.key] ?? !c.off))
  const table = fixed || mode === 'table'
  // a sort on a detail this list (or this login) no longer has is left aside
  const col = by ? cols.find((c) => c.key === by.key) : undefined
  const live = col ? by : null
  const cards = typeof children === 'function'
  const sort = { by: live, set: setBy }
  return (
    <div className="flex flex-col gap-2">
      {bare && !table ? (cards ? <div className="flex print:hidden"><SortPick cols={cols} by={live} set={setBy} /></div> : null) : <Bar id={t.id} cols={cols} ticks={ticks} onTicks={(v) => { setTicks(v); saveCols(t.id, v) }} fixed={fixed || bare} sort={cards ? sort : undefined} />}
      {table ? <Table {...t} cols={shown} sort={sort} /> : cards ? (children as (rows: T[]) => ReactNode)(col ? sortBy(t.rows, col.get, live!.up) : t.rows) : children}
    </div>
  )
}
