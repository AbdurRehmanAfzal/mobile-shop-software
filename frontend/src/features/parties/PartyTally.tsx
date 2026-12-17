/** One dealer's or customer's phones on paper (shopkeepers 2026-12-17, ADR-186): which phones — in the
 *  shop, sold, returned, sold to them — and which facts of each. `StateChips` and `FactEyes` are also
 *  the full ledger report's. `TallyWindow` is that person's own stock tally sheet: the server's page
 *  (`/exports/parties/{id}/stock-tally`), previewed here, printed, saved as PDF or Excel, or sent.
 *  The server leaves out what is hidden, so print, PDF and Excel follow. */

import { ClipboardCheck, Download, Eye, EyeOff, FileSpreadsheet, MessageCircle, Printer, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BiAlert, BiLabel, useLang } from '@/components/Bilingual'
import { withDocLang } from '@/lib/docLang'
import { BASE, authHeaders, downloadFile, openPrintable } from '@/lib/files'
import { printPagePdf, saveFile } from '@/lib/share'
import { openWa } from '@/lib/wa'
import type { Party } from '@/lib/types'
import type { KhataFile, KhataUnit } from './PartyKhataFull'

export type UnitState = KhataUnit['state']
const STATES: UnitState[] = ['in_shop', 'sold', 'returned', 'sold_to', 'other']
/** the facts of a phone, as the server prints them (`units/phonecols.py`) */
export const FACTS = ['ids', 'storage', 'ram', 'colour', 'condition', 'pta', 'simlock', 'battery', 'region', 'code', 'shelf', 'bill', 'state', 'days'] as const

export const countStates = (kh: KhataFile | undefined) => STATES.map((s) => [s, (kh?.units ?? []).filter((u) => u.state === s).length] as const)

/** which phones: all, or one or more states; a state this person has no phone in is not offered */
export function StateChips({ kh, value, onChange, testid }: { kh: KhataFile | undefined; value: UnitState[]; onChange: (v: UnitState[]) => void; testid: string }) {
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-xs font-bold'
  const counts = countStates(kh).filter(([s, n]) => n > 0 || value.includes(s))
  const chip = (key: string, on: boolean, label: string, n: number, tap: () => void) => (
    <button key={key} type="button" aria-pressed={on} onClick={tap} className={`tap inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 font-bold ${on ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'}`} data-testid={`${testid}-${key}`}>
      <span className={small}>{label}</span><span className="num text-xs opacity-75" dir="ltr">{n}</span>
    </button>
  )
  return (
    <div className="flex flex-col gap-1">
      <span className={`text-muted ${small}`}>{pick('pkh.which')}</span>
      <div className="pills flex flex-wrap gap-1.5" data-testid={testid}>
        {chip('all', !value.length, pick('pkh.allPhones'), kh?.units.length ?? 0, () => onChange([]))}
        {counts.map(([s, n]) => chip(s, value.includes(s), pick(s === 'returned' ? 'pkh.col.returned' : `pkh.st.${s}`), n, () => onChange(value.includes(s) ? value.filter((x) => x !== s) : [...value, s])))}
      </div>
    </div>
  )
}

/** one table's columns, each with its eye */
export function FactEyes({ title, keys, hidden, prefix = '', onToggle, testid }: { title?: string; keys: readonly string[]; hidden: string[]; prefix?: string; onToggle: (key: string) => void; testid: string }) {
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-xs font-bold'
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {title ? <span className={`text-ink max-sm:w-full sm:min-w-28 ${small}`}>{pick(title)}</span> : null}
      {keys.map((c) => {
        const off = hidden.includes(`${prefix}${c}`)
        return (
          <button key={c} type="button" aria-pressed={!off} onClick={() => onToggle(`${prefix}${c}`)} className={`tap inline-flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 ${small} ${off ? 'border-line bg-ground text-muted line-through' : 'border-ink/25 bg-surface text-ink'}`} data-testid={`${testid}-${c}`}>
            {off ? <EyeOff size={14} /> : <Eye size={14} />}{pick(`pkh.col.${c}`)}
          </button>
        )
      })}
    </div>
  )
}

const KEY = 'mobileshop.tallyHide'
// what a count does not need at first; one tap brings it back
const START = ['region', 'paid', 'left', 'balance']
const saved = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : START } catch { return START } }

export function TallyWindow({ party, kh, canCost, onClose }: { party: Party; kh: KhataFile | undefined; canCost: boolean; onClose: () => void }) {
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-xs font-bold'
  // what is in the shop, as on the shop's own sheet; a customer has only phones sold to them
  const [states, setStates] = useState<UnitState[]>(() => { const has = (s: UnitState) => kh?.units.some((u) => u.state === s); return has('in_shop') ? ['in_shop'] : has('sold_to') ? ['sold_to'] : [] })
  const [hidden, setHidden] = useState<string[]>(saved)
  const keep = (n: string[]) => { setHidden(n); try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* not kept */ } }
  const [html, setHtml] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [onClose])
  const qs = new URLSearchParams()
  if (states.length) qs.set('state', states.join(','))
  if (hidden.length) qs.set('hide', hidden.join(','))
  const path = `/api/v1/exports/parties/${party.id}/stock-tally?${qs}`
  const page = `${path}&format=pdf`
  useEffect(() => {
    let live = true
    const x = setTimeout(() => {
      fetch(`${BASE}${withDocLang(page)}`, { headers: authHeaders() })
        .then(async (r) => { if (!r.ok) throw new Error(pick('common.error')); return r.text() })
        .then((h) => { if (live) { setHtml(h); setErr('') } })
        .catch((e) => { if (live) setErr(e instanceof Error ? e.message : String(e)) })
    }, 200)
    return () => { live = false; clearTimeout(x) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])
  const run = (p: Promise<unknown>) => { setErr(''); p.catch((e) => setErr(e instanceof Error ? e.message : String(e))) }
  const btn = 'tap inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 font-bold text-ink'
  const name = `stock-tally-${party.name}`
  const keys = ['found', ...FACTS, ...(canCost ? ['cost'] : []), 'asking', 'soldFor', 'paid', 'left', 'balance', 'note']
  return createPortal(
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-ink/60 p-2 backdrop-blur-sm sm:p-5" data-testid="ptl">
      <div className="w-full max-w-5xl overflow-hidden rounded-3xl bg-ground shadow-hero">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <span className="flex min-w-0 items-center gap-2"><ClipboardCheck size={18} className="shrink-0 text-emerald" /><BiLabel text="tally.title" size="md" bold /><span className="truncate text-muted" dir="auto">{ur ? party.name_ur || party.name : party.name}</span></span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => openWa({ path, name, formats: ['pdf', 'xlsx', 'csv'] })} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-wa-fill px-3 font-bold text-white" data-testid="ptl-wa"><MessageCircle size={16} /><span className={small}>{pick('pkh.shareWa')}</span></button>
            <button type="button" disabled={busy} onClick={() => { setBusy(true); run(printPagePdf(page, name).then(saveFile).finally(() => setBusy(false))) }} className={`${btn} disabled:opacity-60`} data-testid="ptl-pdf"><Download size={16} /><span className={small}>PDF</span></button>
            <button type="button" onClick={() => run(downloadFile(withDocLang(`${path}&format=xlsx`), `${name}.xlsx`))} className={btn} data-testid="ptl-xlsx"><FileSpreadsheet size={16} /><span className={small}>Excel</span></button>
            <button type="button" onClick={() => run(openPrintable(withDocLang(page)))} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-paper-fill px-3 font-bold text-white" data-testid="ptl-print"><Printer size={16} /><span className={small}>{pick('pkh.printA4')}</span></button>
            <button type="button" onClick={onClose} aria-label={pick('common.close')} className={btn} data-testid="ptl-close"><X size={16} /></button>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 border-b border-line px-4 py-3">
          <StateChips kh={kh} value={states} onChange={setStates} testid="ptl-state" />
          <span className="flex items-center justify-between gap-2"><span className={`text-muted ${small}`}>{pick('pkh.colsHint')}</span><button type="button" onClick={() => keep(START)} className={`tap shrink-0 text-muted underline ${small}`}>{pick('pkh.reset')}</button></span>
          <FactEyes keys={keys} hidden={hidden} onToggle={(k) => keep(hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k])} testid="ptl-col" />
          {err ? <BiAlert text={{ en: err, ur: err }} /> : null}
        </div>
        <div className="bg-surface p-3 sm:p-5">{html ? <iframe title={pick('tally.title')} srcDoc={html} sandbox="" className="h-[70vh] w-full rounded-2xl border border-line bg-white" data-testid="ptl-frame" /> : <div className="flex h-40 items-center justify-center text-muted">…</div>}</div>
      </div>
    </div>,
    document.body,
  )
}
