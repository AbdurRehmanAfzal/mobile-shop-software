/** Any list as cards or as a table (shopkeepers 2026-12-16, ADR-183): a column per detail, sort by a
 *  heading, pick the columns, 25 rows a page, and at the end of every row the buttons that list has —
 *  open, edit, delete and its own. `children` are the list's cards, drawn as they always were.
 *
 *  A table shows what the server sent and adds nothing up; its buttons are the live ones (`RowActions`,
 *  `BillActions`, …), never a second way to edit or delete. One choice for every list (`useListView`). */

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, Eye, RotateCcw, Rows3, Table2, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { BiButton, BiLabel, useLang } from './Bilingual'
import Help from './Help'
import { MoneyText, Sheet, fmtDate } from './ui'
import { loadCols, pageOf, saveCols, SIZES, sortBy, useListView } from '@/lib/listView'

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
}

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
    <button type="button" aria-label={pick(label)} title={pick(label)} onClick={(e) => { e.stopPropagation(); onClick() }} className={`tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${solid ? 'bg-emerald text-white' : `border border-line bg-surface ${tone}`}`} data-testid={testid}>
      <Icon size={16} />
    </button>
  )
}

/** Cards | Table, and for a table its columns */
function Bar<T>({ id, cols, ticks, onTicks, fixed }: { id: string; cols: Col<T>[]; ticks: Record<string, boolean>; onTicks: (v: Record<string, boolean>) => void; fixed?: boolean }) {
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

function Table<T>({ id, rows, cols, rowKey, onOpen, canOpen, actions, dim, sel }: TableProps<T>) {
  const { pick, ur, cls } = useLang()
  const { size, setSize } = useListView()
  const [by, setBy] = useState<{ key: string; up: boolean } | null>(null)
  const [at, setAt] = useState(0)
  const col = by ? cols.find((c) => c.key === by.key) : undefined
  const page = pageOf(col ? sortBy(rows, col.get, by!.up) : rows, at, size)
  const head = ur ? cls('sm') : 'text-[12px] font-bold'
  const small = ur ? cls('sm') : 'text-[13px] font-semibold'
  const right = (c: Col<T>) => !!(c.money || c.num)
  const opens = (r: T) => !!onOpen && (canOpen ? canOpen(r) : true)
  const Prev = ur ? ChevronRight : ChevronLeft
  const Next = ur ? ChevronLeft : ChevronRight

  function value(c: Col<T>, r: T): ReactNode {
    if (c.cell) return c.cell(r) ?? <span className="text-muted">—</span>
    const v = c.get(r)
    if (none(v)) return <span className="text-muted">—</span>
    if (c.date) return <span dir="ltr">{fmtDate(String(v))}</span>
    if (c.money === 'get' || c.money === 'give') return <span className={Number(v) ? (c.money === 'get' ? '[&>span]:!text-receivable' : '[&>span]:!text-payable') : ''}><MoneyText value={v} tone={Number(v) ? 'ink' : 'muted'} size="sm" /></span>
    if (c.money) return <MoneyText value={v} tone={c.money === 'signed' ? 'auto' : 'ink'} signed={c.money === 'signed'} size="sm" />
    return v
  }

  return (
    <div className="card overflow-hidden p-0" data-testid={`lv-table-${id}`}>
      <div className="max-h-[75vh] overflow-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-ground">
            <tr>
              {sel ? <th className="border-b border-line px-2" /> : null}
              {cols.map((c, i) => {
                const on = by?.key === c.key
                return (
                  <th key={c.key} aria-sort={on ? (by!.up ? 'ascending' : 'descending') : undefined} className={`border-b border-line p-0 ${i ? 'border-s' : 'sticky start-0 z-10 bg-ground'}`}>
                    <button type="button" onClick={() => { setBy(on ? (by!.up ? { key: c.key, up: false } : null) : { key: c.key, up: true }); setAt(0) }} className={`tap flex min-h-11 w-full items-center gap-1 whitespace-nowrap px-3 ${right(c) ? 'justify-end' : 'justify-start'} ${on ? 'text-emerald-deep' : 'text-muted'} ${head}`} data-testid={`lv-sort-${c.key}`}>
                      {pick(c.label)}
                      {on ? by!.up ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : null}
                    </button>
                  </th>
                )
              })}
              {onOpen || actions ? <th className={`border-b border-s border-line bg-ground px-3 text-start text-muted lg:sticky lg:end-0 lg:z-10 ${head}`}>{pick('lv.actions')}</th> : null}
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r, i) => {
              const picked = sel?.has(r)
              const bg = picked ? 'bg-emerald-tint' : i % 2 ? 'bg-ground' : 'bg-surface'
              return (
                <tr key={rowKey(r)} onClick={opens(r) ? () => onOpen!(r) : undefined} className={`${bg} ${opens(r) ? 'cursor-pointer hover:bg-emerald-tint' : ''}`} data-testid="lv-row">
                  {sel ? <td className="border-b border-line px-2 text-center" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={pick('lv.pick')} checked={!!picked} onChange={() => sel.toggle(r)} className="h-5 w-5 accent-[rgb(var(--emerald))]" /></td> : null}
                  {cols.map((c, j) => (
                    <td key={c.key} className={`whitespace-nowrap border-b border-line px-3 py-2 ${j ? 'border-s' : `sticky start-0 font-bold text-ink ${bg}`} ${right(c) ? 'num text-end' : ''} ${dim?.(r) ? 'opacity-60' : ''}`} data-col={c.key}>
                      {j === 0 ? (
                        <span className="flex items-center gap-2">
                          <span className="num text-[11px] font-semibold text-muted">{page.from + i + 1}</span>
                          <span className={`block max-w-[36vw] truncate sm:max-w-[280px] ${dim?.(r) ? 'line-through' : ''}`} dir="auto">{value(c, r)}</span>
                        </span>
                      ) : right(c) || c.ltr ? <span dir="ltr">{value(c, r)}</span> : <span className="inline-block max-w-[240px] truncate align-middle" dir="auto">{value(c, r)}</span>}
                    </td>
                  ))}
                  {onOpen || actions ? (
                    <td className={`border-b border-s border-line px-2 py-1.5 lg:sticky lg:end-0 ${bg}`} onClick={(e) => e.stopPropagation()}>
                      <span className="flex items-center gap-1" data-testid="lv-actions">
                        {opens(r) ? <RowBtn Icon={Eye} label="lv.open" onClick={() => onOpen!(r)} testid="lv-open" /> : null}
                        {actions?.(r)}
                      </span>
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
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
export default function ListView<T>({ children, fixed, bare, ...t }: TableProps<T> & { children?: ReactNode; fixed?: boolean; bare?: boolean }) {
  const mode = useListView((s) => s.mode)
  const [ticks, setTicks] = useState(() => loadCols(t.id))
  const cols = t.cols.filter((c) => !c.auto || t.rows.some((r) => !none(c.get(r))))
  const shown = cols.filter((c, i) => i === 0 || (ticks[c.key] ?? !c.off))
  const table = fixed || mode === 'table'
  return (
    <div className="flex flex-col gap-2">
      {bare && !table ? null : <Bar id={t.id} cols={cols} ticks={ticks} onTicks={(v) => { setTicks(v); saveCols(t.id, v) }} fixed={fixed || bare} />}
      {table ? <Table {...t} cols={shown} /> : children}
    </div>
  )
}
