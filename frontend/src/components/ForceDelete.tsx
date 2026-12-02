/** Delete with everything that stands in the way (owner 2026-12-02, ADR-165). The ordinary delete
 *  refuses when later entries hang on a bill and lists them; for demo or wrong entries that is a
 *  lot to undo by hand. The owner may ask for all of it at once. The server lists what it would
 *  undo — by doing it and rolling it back — then does it in one go, each entry by its own delete:
 *  reversed in the ledger and kept as Deleted, nothing erased. The app only shows the server's
 *  list, asks for a reason and a tick, and sends the word. */

import { AlertTriangle, Check, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BiButton, BiInput, BiLabel, useLang } from './Bilingual'
import DownloadButton from './DownloadButton'
import Help from './Help'
import { ErrorText, Loading, Sheet, fmtDate } from './ui'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { withCur } from '@/lib/format'
import { useInvalidate } from '@/lib/queries'

export type ForceKind = 'sale' | 'purchase' | 'party'
interface Step { kind: string; no: string; party_name: string | null; amount: string | null; date: string | null }
interface Blocker { code: string; ref?: string | null; amount?: string | null; message_en?: string; message_ur?: string }
interface Out { ok: boolean; steps: Step[]; blockers: Blocker[] }

export default function ForceDelete({ kind, id, name, onDone, variant = 'button' }: { kind: ForceKind; id: string; name?: string; onDone?: () => void; variant?: 'button' | 'icon' }) {
  const { pick, ur, cls } = useLang()
  const owner = useAuth((s) => s.me?.user.role === 'owner')
  const inv = useInvalidate()
  const [open, setOpen] = useState(false)
  const [pv, setPv] = useState<Out | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [reason, setReason] = useState('')
  const [read, setRead] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Out | null>(null)
  const small = ur ? cls('sm') : 'text-sm font-semibold'

  useEffect(() => {
    if (!open) return
    setPv(null); setErr(null); setReason(''); setRead(false); setDone(null)
    let stale = false
    api<Out>('POST', `/api/v1/delete-check/force/${kind}/${id}/preview`).then((r) => { if (!stale) setPv(r) }).catch((e) => { if (!stale) setErr(e) })
    return () => { stale = true }
  }, [open, kind, id])

  if (!owner) return null
  const rs = (v: string | null) => (v == null ? '' : withCur(Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })))
  const line = (s: Step, i: number) => (
    <div key={i} className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2" data-testid="fdel-step">
      <span className="num w-5 shrink-0 text-xs text-muted" dir="ltr">{i + 1}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`truncate ${small}`}>{pick(`fdel.k.${s.kind}`)} <span className="num" dir="ltr">{s.kind === 'party' ? '' : s.no}</span></span>
        <span className="truncate text-xs text-muted">{s.kind === 'party' ? s.no : s.party_name}{s.date ? <span dir="ltr"> · {fmtDate(s.date)}</span> : null}</span>
      </span>
      {s.amount ? <span className="num shrink-0 text-sm" dir="ltr">{rs(s.amount)}</span> : null}
    </div>
  )
  const why = (b: Blocker) => {
    const raw = pick(`fdel.c.${b.code}`)
    if (raw !== `fdel.c.${b.code}`) return raw.replace('{{ref}}', b.ref ?? '').replace('{{amount}}', rs(b.amount ?? null))
    return (ur ? b.message_ur : b.message_en) || pick('fdel.c.other')
  }

  async function go() {
    setBusy(true); setErr(null)
    try {
      const r = await api<Out>('POST', `/api/v1/delete-check/force/${kind}/${id}`, { reason: reason.trim() })
      if (r.ok) {
        setDone(r)
        await inv('sales', 'sale', 'purchases', 'purchase', 'devices', 'device', 'parties', 'party', 'invoices', 'dashboard', 'day', 'payments', 'stock-status', 'returns', 'lending', 'accounts', 'statement', 'party-khata')
      } else setPv(r)
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }

  return (
    <>
      {variant === 'icon' ? (
        <button type="button" aria-label={pick('fdel.button')} onClick={() => setOpen(true)} className="tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-payable/40 bg-surface text-payable" data-testid="fdel-open"><Trash2 size={16} /></button>
      ) : (
        <span className="flex items-center gap-1">
          <span className="min-w-0 flex-1"><BiButton text={kind === 'party' ? 'fdel.buttonParty' : 'fdel.button'} icon={<Trash2 size={20} />} variant="danger" size="md" full onClick={() => setOpen(true)} data-testid="fdel-open" /></span>
          <Help term="fdel" size="sm" />
        </span>
      )}
      <Sheet open={open} onClose={() => { setOpen(false); if (done) onDone?.() }} title={kind === 'party' ? 'fdel.buttonParty' : 'fdel.button'}>
        {done ? (
          <div className="flex flex-col gap-3" data-testid="fdel-done">
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-tint px-4 py-3 text-emerald-deep"><Check size={20} /><BiLabel text="fdel.done" size="md" bold tone="text-current" /></div>
            <div className="flex flex-col gap-1.5">{done.steps.map(line)}</div>
            <BiLabel text="fdel.kept" size="sm" tone="text-muted" />
            <BiButton text="common.done" full onClick={() => { setOpen(false); onDone?.() }} data-testid="fdel-close" />
          </div>
        ) : (
          <div className="flex flex-col gap-3" data-testid="fdel-sheet">
            {name ? <span className="text-base font-extrabold">{name}</span> : null}
            <div className="flex items-start gap-2 rounded-2xl border border-payable/40 bg-payable-tint px-3 py-2.5 text-payable" role="alert"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><span className={small}>{pick('fdel.warn')}</span></div>
            <ErrorText error={err} />
            {!pv && !err ? <Loading /> : null}
            {pv ? (
              <>
                {pv.steps.length ? <BiLabel text={pv.ok ? 'fdel.list' : 'fdel.listSoFar'} size="sm" bold tone="text-muted" /> : null}
                <div className="flex max-h-[38vh] flex-col gap-1.5 overflow-y-auto" data-testid="fdel-steps">{pv.steps.map(line)}</div>
                {!pv.ok ? (
                  <div className="flex flex-col gap-1.5 rounded-2xl border border-gold/50 bg-gold/15 p-3" data-testid="fdel-blocked">
                    <BiLabel text="fdel.blocked" size="md" bold tone="text-gold-text" />
                    {pv.blockers.map((b, i) => <span key={i} className={`text-ink ${small}`}>{why(b)}</span>)}
                    <BiLabel text="fdel.nothing" size="sm" tone="text-muted" />
                  </div>
                ) : (
                  <>
                    {kind === 'party' ? (
                      <div className="flex items-center justify-between gap-2 rounded-2xl bg-ground px-3 py-2">
                        <BiLabel text="fdel.backup" size="sm" tone="text-ink" />
                        <DownloadButton path={`/api/v1/parties/${id}/khata-report?sections=ledger`} name={`khata-${(name ?? 'person').replace(/\s+/g, '-')}`} formats={['pdf', 'xlsx']} compact />
                      </div>
                    ) : null}
                    <BiInput label="common.reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} data-testid="fdel-reason" />
                    <label className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5">
                      <input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} className="h-6 w-6 accent-[rgb(var(--ink))]" data-testid="fdel-read" />
                      <span className={small}>{pick('fdel.read').replace('{{n}}', String(pv.steps.length))}</span>
                    </label>
                    <BiButton text="fdel.confirm" icon={<Trash2 size={20} />} variant="danger" full loading={busy} disabled={!read || reason.trim().length < 3} onClick={() => void go()} data-testid="fdel-confirm" />
                  </>
                )}
              </>
            ) : null}
          </div>
        )}
      </Sheet>
    </>
  )
}
