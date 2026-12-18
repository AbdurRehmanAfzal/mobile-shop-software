/** What the shopkeeper writes about his cash (ADR-188), each form every account at once: closing a
 *  day, the money there was on the first day, a day of his notebook, and the old dues that were
 *  written as paid from the cash. A count and a notebook day move no money; the totals here only help
 *  while typing — what is kept is the server's. */

import { Minus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { Empty, ErrorText, Loading, Pending, SearchBox, Sheet, fmtDate } from '@/components/ui'
import { api, post } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { isoDay } from '@/lib/format'
import { useCashAccounts, useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { num, rs, shiftDay, signed, type DayFull } from './lib'
import { AddAccountLine, AddAccountSheet, AmountRow, CountLine, MoneySum, TotalLine, sumOf, useSmall } from './parts'

/** cheques and remittance are not counted in a drawer or an app at night */
const byHand = (a: { kind: string }) => a.kind !== 'cheque' && a.kind !== 'remittance'
const useName = () => { const { ur } = useLang(); return (a: { name: string; name_ur?: string | null }) => (ur && a.name_ur ? a.name_ur : a.name) }
const useBoth = () => { const { t } = useTranslation(); return (k: string, v: Record<string, unknown>) => { const s = t(k, v); return { en: s, ur: s } } }
type Amounts = Record<string, string>

/** Close the day: what is really there tonight, each account on its own line */
export function CloseDaySheet({ open, date, onClose }: { open: boolean; date?: string; onClose: () => void }) {
  const { pick } = useLang()
  const name = useName()
  const small = useSmall()
  const inv = useInvalidate()
  const owner = useAuth((s) => s.me?.user.role === 'owner')
  const { data: accounts } = useCashAccounts()
  const [day, setDay] = useState(date ?? isoDay(0))
  const [typed, setTyped] = useState<Amounts>({})
  const [notes, setNotes] = useState('')
  const [adding, setAdding] = useState(false)
  const [done, setDone] = useState<DayFull | null>(null)
  const { data, error, refetch } = useGet<DayFull>(['cash-day', day], open ? `/api/v1/cash-days/day/${day}` : null)
  const save = useDocMutation<Record<string, unknown>, DayFull>('POST', () => '/api/v1/cash-days/close')
  useEffect(() => { if (open) { setDay(date ?? isoDay(0)); setDone(null); setTyped({}) } }, [open, date])
  const known = useMemo(() => Object.fromEntries((data?.day.accounts ?? []).map((a) => [a.account_id, a])), [data])
  // a day already counted opens with its counts, to be put right; what is typed stays
  useEffect(() => {
    if (!data || !open) return
    const counted = data.day.accounts.filter((a) => a.close_id && a.counted !== null)
    setTyped((t) => ({ ...Object.fromEntries(counted.map((a) => [a.account_id, String(num(a.counted))])), ...t }))
    setNotes((n) => n || (counted.find((a) => a.notes)?.notes ?? ''))
  }, [data, open])
  const rows = (accounts ?? []).filter(byHand)
  const filled = Object.entries(typed).filter(([, v]) => v !== '')
  return (
    <Sheet open={open} onClose={onClose} title="cd.close" wide>
      {done ? (
        <div className="flex flex-col gap-3" data-testid="cd-close-done">
          <BiAlert text="cd.closeDone" kind="success" />
          <MoneySum f={done.day} testid="cd-done-sum" />
          <div className="card p-3"><CountLine f={done.day} /></div>
          {Math.round(num(done.day.difference)) !== 0 ? <BiLabel text="cd.diffHint" size="sm" tone="text-muted" /> : null}
          <BiButton text="common.done" full onClick={onClose} />
        </div>
      ) : (
        <div className="flex flex-col gap-3" data-testid="cd-close-sheet">
          <span className="flex items-center gap-1"><BiLabel text="cd.closeHint" size="sm" tone="text-muted" /><Help term="cashDays.close" size="sm" /></span>
          <BiInput label="cd.date" type="date" value={day} max={isoDay(0)} onChange={(e) => { if (e.target.value) { setTyped({}); setNotes(''); setDay(e.target.value) } }} dir="ltr" data-testid="cd-close-date" />
          {!data ? <Pending error={error} retry={refetch} /> : (
            <>
              <MoneySum f={data.day} plain testid="cd-close-sum" />
              {rows.map((a) => {
                const k = known[a.id]
                const should = k ? num(k.expected) : 0
                const v = typed[a.id] ?? ''
                const d = Math.round(num(v || 0) - should)
                return (
                  <AmountRow
                    key={a.id} testid="cd-count" name={name(a)} kind={a.kind} value={v} onChange={(x) => setTyped({ ...typed, [a.id]: x })}
                    sub={<span>{pick('cd.byBooks')} <span className={`num ${should < 0 ? 'text-payable' : 'text-ink'}`} dir="ltr">{signed(should)}</span>{v !== '' ? <span className={`ms-2 font-bold ${d === 0 ? 'text-ok' : 'text-payable'}`}>{d === 0 ? pick('cd.same') : <>{pick(d < 0 ? 'cd.short' : 'cd.over')} <span className="num" dir="ltr">{rs(d)}</span></>}</span> : null}</span>}
                    action={v === '' && should >= 0 ? <button type="button" onClick={() => setTyped({ ...typed, [a.id]: String(should) })} className="tap min-h-9 font-bold text-get underline" data-testid="cd-same">{pick('cd.useSame')}</button> : null}
                  />
                )
              })}
              {owner ? <AddAccountLine onClick={() => setAdding(true)} /> : null}
              <TotalLine label="cd.totalCounted" value={sumOf(typed)} testid="cd-close-total" />
              <BiInput label="common.notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
              <span className={`text-muted ${small}`}>{pick('cd.closeNoMove')}</span>
              <ErrorText error={save.error} />
              <BiButton text="cd.closeSave" full loading={save.isPending} disabled={!filled.length} onClick={async () => setDone(await save.mutateAsync({ date: day, notes: notes.trim() || null, rows: filled.map(([account_id, v]) => ({ account_id, counted: Number(v) })) }))} data-testid="cd-close-save" />
            </>
          )}
          <AddAccountSheet open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void inv() }} />
        </div>
      )}
    </Sheet>
  )
}

interface OpeningRow { account_id: string; name: string; name_ur: string | null; kind: string; amount: string; as_of: string | null }
interface Opening { total: string; accounts: OpeningRow[]; history: { at: string; by: string | null; account_id: string; account: string; account_ur: string; before: string; after: string }[] }

/** The money there was on the first day, and every change of it: when, who, from what to what */
export function OpeningSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pick, ur } = useLang()
  const name = useName()
  const small = useSmall()
  const inv = useInvalidate()
  const owner = useAuth((s) => s.me?.user.role === 'owner')
  const { data, error, refetch } = useGet<Opening>(['cash-opening'], open ? '/api/v1/cash-days/opening' : null)
  const save = useDocMutation<Record<string, unknown>, Opening>('PUT', () => '/api/v1/cash-days/opening')
  const [typed, setTyped] = useState<Amounts>({})
  const [day, setDay] = useState('')
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    if (!data) return
    setTyped(Object.fromEntries(data.accounts.filter(byHand).map((a) => [a.account_id, num(a.amount) ? String(num(a.amount)) : ''])))
    setDay(data.accounts.map((a) => a.as_of).filter((d): d is string => !!d).sort()[0] ?? isoDay(0))
  }, [data])
  return (
    <Sheet open={open} onClose={onClose} title="cd.opening" wide>
      {!data ? <Pending error={error} retry={refetch} /> : (
        <div className="flex flex-col gap-3" data-testid="cd-opening-sheet">
          <span className="flex items-center gap-1"><BiLabel text="cd.openingHint" size="sm" tone="text-muted" /><Help term="cashDays.opening" size="sm" /></span>
          {owner ? <BiInput label="cd.openingDate" type="date" value={day} max={isoDay(0)} onChange={(e) => setDay(e.target.value)} dir="ltr" /> : null}
          {data.accounts.filter(byHand).map((a) => owner ? (
            <AmountRow key={a.account_id} testid="cd-opening-row" name={name(a)} kind={a.kind} value={typed[a.account_id] ?? ''} onChange={(v) => setTyped({ ...typed, [a.account_id]: v })} />
          ) : (
            <div key={a.account_id} className="flex items-center justify-between gap-2 rounded-2xl border border-line px-3 py-2.5"><span className="truncate font-bold" dir="auto">{name(a)}</span><span className="num text-lg" dir="ltr">{rs(a.amount)}</span></div>
          ))}
          {owner ? <AddAccountLine onClick={() => setAdding(true)} /> : null}
          <TotalLine label="cd.openingTotal" value={owner ? sumOf(typed) : num(data.total)} testid="cd-opening-total" />
          <ErrorText error={save.error} />
          {owner ? <BiButton text="common.save" full loading={save.isPending} onClick={() => save.mutate({ as_of: day || null, rows: Object.entries(typed).map(([account_id, v]) => ({ account_id, amount: Number(v || 0) })) })} data-testid="cd-opening-save" /> : null}
          <BiLabel text="cd.openingHistory" size="md" bold />
          {data.history.length ? (
            <div className="card divide-y divide-line p-0" data-testid="cd-opening-history">
              {data.history.map((h, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="flex min-w-0 flex-col"><span className="truncate font-bold text-ink" dir="auto">{ur ? h.account_ur : h.account}</span><span className={`text-muted ${small}`}><span dir="ltr">{fmtDate(h.at)}</span>{h.by ? ` · ${h.by}` : ''}</span></span>
                  <span className="shrink-0 text-end"><span className="num block text-base text-in" dir="ltr">{rs(h.after)}</span>{num(h.before) ? <span className={`text-muted ${small}`}>{pick('cd.before')} <span className="num" dir="ltr">{rs(h.before)}</span></span> : null}</span>
                </div>
              ))}
            </div>
          ) : <span className={`text-muted ${small}`}>{pick('cd.openingNone')}</span>}
          <AddAccountSheet open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void inv() }} />
        </div>
      )}
    </Sheet>
  )
}

interface Line { account_id: string; dir: 'in' | 'out'; text: string; amount: string }

/** A day of the shopkeeper's notebook, as it is written there. A record only. */
export function NotebookSheet({ open, date, onClose }: { open: boolean; date?: string; onClose: () => void }) {
  const { pick, ur, cls } = useLang()
  const both = useBoth()
  const name = useName()
  const small = useSmall()
  const inv = useInvalidate()
  const owner = useAuth((s) => s.me?.user.role === 'owner')
  const { data: accounts } = useCashAccounts()
  const [day, setDay] = useState(date ?? isoDay(-1))
  const [opening, setOpening] = useState<Amounts>({})
  const [closing, setClosing] = useState<Amounts>({})
  const [lines, setLines] = useState<Line[]>([])
  const [notes, setNotes] = useState('')
  const [adding, setAdding] = useState(false)
  const [saved, setSaved] = useState('')
  const { data, error, refetch } = useGet<DayFull>(['cash-day', day], open ? `/api/v1/cash-days/day/${day}` : null)
  const save = useDocMutation<Record<string, unknown>, DayFull>('PUT', () => `/api/v1/cash-days/notebook/${day}`)
  useEffect(() => { if (open) { setDay(date ?? isoDay(-1)); setSaved('') } }, [open, date])
  const rows = (accounts ?? []).filter(byHand)
  // the day as it was written, else last night's closing as this morning's opening
  useEffect(() => {
    if (!data || !open) return
    const noted = data.day.accounts.filter((a) => a.notebook)
    setOpening(Object.fromEntries((noted.length ? noted.map((a) => [a.account_id, a.opening]) : Object.entries(data.previous)).map(([k, v]) => [k, String(num(v))])))
    setClosing(Object.fromEntries(noted.map((a) => [a.account_id, String(num(a.counted))])))
    setNotes(noted.find((a) => a.notes)?.notes ?? '')
    const old: Line[] = data.lines.map((l) => ({ ...l, amount: String(num(l.amount)) }))
    // a day kept as two totals, without names: each total as one line
    for (const a of noted) for (const dir of ['in', 'out'] as const) {
      const v = num(dir === 'in' ? a.cash_in : a.cash_out)
      if (v && !old.some((l) => l.account_id === a.account_id && l.dir === dir)) old.push({ account_id: a.account_id, dir, text: '', amount: String(v) })
    }
    setLines(old)
  }, [data, open])
  const busy = data?.day.accounts.some((a) => !a.notebook && (num(a.cash_in) || num(a.cash_out) || a.close_id))
  const main = rows.find((a) => a.is_default)?.id ?? rows[0]?.id ?? ''
  const put = (i: number, x: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...x } : l)))
  const total = (dir: 'in' | 'out') => lines.filter((l) => l.dir === dir).reduce((s, l) => s + num(l.amount || 0), 0)
  const used = rows.filter((a) => opening[a.id] || closing[a.id] || lines.some((l) => l.account_id === a.id && num(l.amount) > 0))
  const should = sumOf(opening) + total('in') - total('out')
  const write = async () => {
    await save.mutateAsync({ notes: notes.trim() || null, rows: used.map((a) => ({ account_id: a.id, opening: Number(opening[a.id] || 0), closing: Number(closing[a.id] || 0) })), lines: lines.filter((l) => num(l.amount) > 0).map((l) => ({ account_id: l.account_id, dir: l.dir, text: l.text.trim(), amount: Number(l.amount) })) })
    setSaved(day)
  }
  const field = `h-11 min-w-0 rounded-xl border border-line bg-ground px-3 text-ink focus:border-emerald focus:outline-none ${ur ? cls('sm') : 'text-sm font-semibold'}`
  const side = (dir: 'in' | 'out') => {
    const tone = dir === 'in' ? 'text-in' : 'text-out'
    return (
      <div className="flex flex-col gap-1.5">
        <span className="flex items-center justify-between gap-2"><BiLabel text={dir === 'in' ? 'cd.noteIn' : 'cd.noteOut'} size="md" bold tone={tone} /><span className={`num text-lg ${tone}`} dir="ltr">{rs(total(dir))}</span></span>
        {lines.map((l, i) => l.dir !== dir ? null : (
          <div key={i} className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-line p-2" data-testid={`cd-note-${dir}`}>
            <input value={l.text} onChange={(e) => put(i, { text: e.target.value })} placeholder={pick(dir === 'in' ? 'cd.fromWhom' : 'cd.toWhom')} maxLength={120} dir="auto" className={`${field} w-full grow basis-44`} />
            {rows.length > 1 ? <select value={l.account_id} onChange={(e) => put(i, { account_id: e.target.value })} aria-label={pick('cashx.accounts')} className={`${field} w-24 grow`}>{rows.map((a) => <option key={a.id} value={a.id}>{name(a)}</option>)}</select> : null}
            <input type="number" inputMode="decimal" min={0} value={l.amount} onChange={(e) => put(i, { amount: e.target.value })} placeholder="0" aria-label={pick('cash.amount')} dir="ltr" className={`${field} num w-24 grow text-end`} />
            <button type="button" aria-label={pick('crud.delete')} onClick={() => setLines(lines.filter((_, j) => j !== i))} className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface"><Trash2 size={18} /></button>
          </div>
        ))}
        <button type="button" onClick={() => setLines([...lines, { account_id: main, dir, text: '', amount: '' }])} className={`tap inline-flex min-h-11 items-center gap-1.5 self-start rounded-xl border border-line bg-surface px-3 font-bold ${tone} ${small}`} data-testid={`cd-note-add-${dir}`}>{dir === 'in' ? <Plus size={16} /> : <Minus size={16} />}{pick(dir === 'in' ? 'cd.addIn' : 'cd.addOut')}</button>
      </div>
    )
  }
  return (
    <Sheet open={open} onClose={onClose} title="cd.notebook" wide>
      <div className="flex flex-col gap-3" data-testid="cd-notebook-sheet">
        <span className="flex items-center gap-1"><BiLabel text="cd.notebookHint" size="sm" tone="text-muted" /><Help term="cashDays.notebook" size="sm" /></span>
        {saved ? <BiAlert text={both('cd.notebookSaved', { day: fmtDate(saved) })} kind="success" /> : null}
        <BiInput label="cd.date" type="date" value={day} max={isoDay(0)} onChange={(e) => { if (e.target.value) { setDay(e.target.value); save.reset() } }} dir="ltr" data-testid="cd-notebook-date" />
        {!data ? <Pending error={error} retry={refetch} /> : busy ? <BiAlert text="cd.notebookBusy" kind="info" /> : (
          <>
            <BiLabel text="cd.morning" size="md" bold />
            {rows.map((a) => <AmountRow key={a.id} testid="cd-note-opening" name={name(a)} kind={a.kind} value={opening[a.id] ?? ''} onChange={(v) => setOpening({ ...opening, [a.id]: v })} />)}
            {owner ? <AddAccountLine onClick={() => setAdding(true)} /> : null}
            {side('in')}
            {side('out')}
            <BiLabel text="cd.night" size="md" bold />
            {rows.map((a) => <AmountRow key={a.id} testid="cd-note-closing" name={name(a)} kind={a.kind} value={closing[a.id] ?? ''} onChange={(v) => setClosing({ ...closing, [a.id]: v })} />)}
            <TotalLine label="cd.totalCounted" value={sumOf(closing)} testid="cd-note-total" />
            {used.length && Math.round(should - sumOf(closing)) !== 0 ? <BiAlert kind="info" text={both('cd.notebookDiff', { should: signed(should), n: rs(should - sumOf(closing)) })} /> : null}
            <BiInput label="common.notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
            <ErrorText error={save.error} />
            <div className="grid gap-2 sm:grid-cols-2">
              <BiButton text="common.save" full loading={save.isPending} disabled={!used.length} onClick={async () => { await write(); onClose() }} data-testid="cd-notebook-save" />
              <BiButton text="cd.saveNext" variant="secondary" full disabled={!used.length || save.isPending || day >= isoDay(0)} onClick={async () => { await write(); setDay(shiftDay(day, 1)) }} data-testid="cd-notebook-next" />
            </div>
          </>
        )}
        <AddAccountSheet open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); void inv('cash', 'accounts') }} />
      </div>
    </Sheet>
  )
}

interface Due { payment_id: string; no: string; date: string; party: string; account: string; amount: string; notes: string | null }
interface DueResult { count: number; total: string; accounts: { account_id: string; name: string; name_ur: string | null; before: string; after: string }[] }

/** Old udhaar that was written as money paid: tick it, the person still owes the same and the cash
 *  comes back. What will happen is the server's own run, taken back — never worked out here. */
export function OldDuesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pick } = useLang()
  const both = useBoth()
  const name = useName()
  const small = useSmall()
  const inv = useInvalidate()
  const { data } = useGet<{ total: string; rows: Due[] }>(['old-dues'], open ? '/api/v1/cash-days/old-dues' : null)
  const [on, setOn] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [pre, setPre] = useState<DueResult | null>(null)
  const [done, setDone] = useState<DueResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  useEffect(() => { if (open) { setOn(new Set()); setDone(null); setErr(null); setQ('') } }, [open])
  useEffect(() => {
    setPre(null)
    if (!on.size) return
    let live = true
    const wait = setTimeout(() => { api<DueResult>('POST', '/api/v1/cash-days/old-dues/preview', { payment_ids: [...on] }).then((r) => { if (live) setPre(r) }).catch((e) => { if (live) setErr(e) }) }, 400)
    return () => { live = false; clearTimeout(wait) }
  }, [on])
  const find = q.trim().toLowerCase().replace(/,/g, '')
  const rows = (data?.rows ?? []).filter((r) => !find || `${r.party} ${r.no} ${r.notes ?? ''} ${num(r.amount)}`.toLowerCase().includes(find))
  const all = rows.length > 0 && rows.every((r) => on.has(r.payment_id))
  const flip = (ids: string[], yes: boolean) => { const s = new Set(on); ids.forEach((i) => { if (yes) s.add(i); else s.delete(i) }); setErr(null); setOn(s) }
  const result = (r: DueResult) => r.accounts.map((a) => (
    <div key={a.account_id} className="flex flex-wrap items-center justify-between gap-2" data-testid="cd-due-after"><span className="font-bold" dir="auto">{name(a)}</span><span className="num text-base" dir="ltr"><span className={num(a.before) < 0 ? 'text-payable' : 'text-ink'}>{signed(a.before)}</span> → <span className={num(a.after) < 0 ? 'text-payable' : 'text-in'}>{signed(a.after)}</span></span></div>
  ))
  async function move() {
    setBusy(true); setErr(null)
    try { setDone(await post<DueResult>('/api/v1/cash-days/old-dues', { payment_ids: [...on] })); await inv() } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  return (
    <Sheet open={open} onClose={onClose} title="cd.oldDues" wide>
      {done ? (
        <div className="flex flex-col gap-3" data-testid="cd-dues-done">
          <BiAlert text={both('cd.duesDone', { n: done.count })} kind="success" />
          <div className="card flex flex-col gap-1.5 p-3">{result(done)}</div>
          <BiButton text="common.done" full onClick={onClose} />
        </div>
      ) : !data ? <Loading /> : (
        <div className="flex flex-col gap-3" data-testid="cd-dues-sheet">
          <span className="flex items-center gap-1"><BiLabel text="cd.oldDuesHint" size="sm" tone="text-muted" /><Help term="cashDays.oldDues" size="sm" /></span>
          {!data.rows.length ? <Empty text="cd.duesNone" /> : (
            <>
              <SearchBox value={q} onChange={setQ} placeholder="cd.duesSearch" />
              <label className={`flex min-h-11 items-center gap-3 px-1 font-bold text-ink ${small}`}><input type="checkbox" checked={all} onChange={() => flip(rows.map((r) => r.payment_id), !all)} className="h-5 w-5" data-testid="cd-dues-all" />{pick('cd.duesAll')} <span className="num text-muted">({rows.length})</span></label>
              <div className="card max-h-[45vh] divide-y divide-line overflow-y-auto p-0">
                {rows.map((r) => (
                  <label key={r.payment_id} className="flex items-center gap-3 px-3 py-2.5" data-testid="cd-due">
                    <input type="checkbox" checked={on.has(r.payment_id)} onChange={(e) => flip([r.payment_id], e.target.checked)} className="h-5 w-5 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-bold text-ink" dir="auto">{r.party}</span><span className={`truncate text-muted ${small}`}><span dir="ltr">{fmtDate(r.date)} · {r.no}</span> · {r.account}{r.notes ? ` · ${r.notes}` : ''}</span></span>
                    <span className="num shrink-0 text-base text-out" dir="ltr">{rs(r.amount)}</span>
                  </label>
                ))}
              </div>
              {on.size ? <div className="card flex flex-col gap-1.5 p-3" data-testid="cd-dues-preview"><span className="flex justify-between gap-2 font-bold"><span>{both('cd.duesPicked', { n: on.size }).en}</span><span className="num" dir="ltr">{pre ? rs(pre.total) : '…'}</span></span>{pre ? result(pre) : null}<span className={`text-muted ${small}`}>{pick('cd.duesSame')}</span></div> : null}
              <ErrorText error={err} />
              <BiButton text="cd.duesSave" full loading={busy} disabled={!pre} onClick={() => void move()} data-testid="cd-dues-save" />
            </>
          )}
        </div>
      )}
    </Sheet>
  )
}
