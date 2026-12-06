/** Super admin, one customer (owner 2026-12-06, ADR-171): its full backup as a file, clearing its
 *  entries, and — for a customer already in the bin — deleting it for ever. Every figure and every
 *  rule is the server's (`/admin/shops/{id}/data`); the server keeps its own full copy before it
 *  removes anything, and that copy can be downloaded here afterwards. */

import { DatabaseBackup, Download, Eraser, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText, fmtDate } from '@/components/ui'
import { withCur } from '@/lib/format'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { fetchFile, saveFile } from '@/lib/share'

interface ShopLite { id: string; name: string; deleted_at?: string | null }
interface DataOut { entries: Record<string, number>; entries_total: number; everything: Record<string, number>; everything_total: number; fee_payments: number; fee_paid: string; in_bin: boolean; can_clear: boolean; can_erase: boolean }
export interface WipeOut { id: string; kind: 'cleared' | 'erased'; name: string; shops: { name: string; city: string | null }[]; owner_name: string | null; owner_phone: string | null; reason: string; done_by_name: string | null; done_at: string; rows: Record<string, number>; total_rows: number; copy_bytes: number; files_moved: number }
type Ask = 'clear' | 'erase' | null

const n = (v: number) => v.toLocaleString('en-US')
/** words already made (a number put in): the same in whichever language is on */
const lit = (s: string) => ({ en: s, ur: s, roman: s })

/** the copy the server took before a clear / a removal */
export function WipeCopy({ id, small = false }: { id: string; small?: boolean }) {
  const { pick } = useLang()
  const [state, setState] = useState<'idle' | 'busy' | 'downloads' | 'documents'>('idle')
  const [error, setError] = useState<unknown>(null)
  const go = async () => {
    setState('busy'); setError(null)
    try { setState(await saveFile(await fetchFile(`/api/v1/admin/wipes/${id}/copy`, 'mobileshop-copy.zip'))) } catch (e) { setError(e); setState('idle') }
  }
  return (
    <span className="flex flex-col gap-1">
      <BiButton text="admin.data.copy" icon={<Download size={small ? 16 : 20} />} variant="secondary" full={!small} loading={state === 'busy'} onClick={go} data-testid={`wipe-copy-${id}`} />
      {state === 'downloads' || state === 'documents' ? <span className="text-xs font-semibold text-emerald-deep">{pick(state === 'downloads' ? 'admin.data.saved' : 'admin.data.savedDocs')}</span> : null}
      <ErrorText error={error} />
    </span>
  )
}

export default function ShopDataCard({ shop, onErased }: { shop: ShopLite; onErased: () => void }) {
  const { pick } = useLang()
  const inv = useInvalidate()
  const { data, refetch } = useGet<DataOut>(['admin-shop-data', shop.id, !!shop.deleted_at], `/api/v1/admin/shops/${shop.id}/data`)
  const [ask, setAsk] = useState<Ask>(null)
  const [f, setF] = useState({ confirm_name: '', reason: '', tick: false })
  const [saved, setSaved] = useState<'idle' | 'busy' | 'downloads' | 'documents'>('idle')
  const [dlError, setDlError] = useState<unknown>(null)
  const [done, setDone] = useState<WipeOut | null>(null)
  const clear = useDocMutation<{ confirm_name: string; reason: string }, WipeOut>('POST', () => `/api/v1/admin/shops/${shop.id}/clear`)
  const erase = useDocMutation<{ confirm_name: string; reason: string }, WipeOut>('POST', () => `/api/v1/admin/shops/${shop.id}/erase`)
  const m = ask === 'erase' ? erase : clear
  const same = f.confirm_name.trim().replace(/\s+/g, ' ').toLowerCase() === shop.name.trim().replace(/\s+/g, ' ').toLowerCase()
  const ready = same && f.reason.trim().length >= 3 && f.tick
  const going = ask === 'erase' ? data?.everything : data?.entries
  const total = ask === 'erase' ? data?.everything_total : data?.entries_total

  const backup = async () => {
    setSaved('busy'); setDlError(null)
    try { setSaved(await saveFile(await fetchFile(`/api/v1/admin/shops/${shop.id}/backup`, 'mobileshop-full-backup.zip'))) } catch (e) { setDlError(e); setSaved('idle') }
  }
  const close = () => { setAsk(null); setF({ confirm_name: '', reason: '', tick: false }); clear.reset(); erase.reset() }
  const run = async () => {
    const kind = ask
    const r = await m.mutateAsync({ confirm_name: f.confirm_name, reason: f.reason.trim() })
    setDone(r); close()
    inv('admin-shops', 'admin-wipes', 'admin-cities', 'prov-overview', 'prov-shops')
    if (kind === 'clear') void refetch()
  }

  if (done?.kind === 'erased') {
    return (
      <div className="flex flex-col gap-3 rounded-3xl border-2 border-line bg-surface p-4" data-testid="shop-erased">
        <BiAlert text={lit(pick('admin.data.done').replace('{{n}}', n(done.total_rows)))} kind="success" />
        <WipeCopy id={done.id} />
        <BiButton text="common.close" variant="secondary" full onClick={onErased} data-testid="erased-close" />
      </div>
    )
  }

  return (
    <div className="mt-2 flex flex-col gap-3 border-t border-line pt-4" data-testid="shop-data">
      <span className="flex items-center gap-1"><BiLabel text="admin.data.title" size="md" bold /><Help term="admin.data" size="sm" /></span>
      {data ? <span className="text-sm text-muted" data-testid="shop-data-holds">{pick('admin.data.holds').replace('{{e}}', n(data.entries_total)).replace('{{a}}', n(data.everything_total))}</span> : null}
      <BiButton text="admin.data.backup" icon={<DatabaseBackup size={20} />} variant="secondary" full loading={saved === 'busy'} onClick={backup} data-testid="shop-backup" />
      <BiLabel text="admin.data.backupHint" size="sm" tone="text-muted" />
      {saved === 'downloads' || saved === 'documents' ? <span className="text-sm font-semibold text-emerald-deep" data-testid="shop-backup-saved">{pick(saved === 'downloads' ? 'admin.data.saved' : 'admin.data.savedDocs')}</span> : null}
      <ErrorText error={dlError} />
      {done ? (
        <div className="flex flex-col gap-2 rounded-3xl border-2 border-line bg-surface p-4" data-testid="shop-cleared">
          <BiAlert text={lit(pick('admin.data.done').replace('{{n}}', n(done.total_rows)))} kind="success" />
          <WipeCopy id={done.id} />
        </div>
      ) : null}
      {data && !data.can_clear ? <BiLabel text="admin.data.ownShop" size="sm" tone="text-muted" /> : null}
      {data?.can_clear && !ask ? (
        <>
          <BiButton text="admin.data.clear" icon={<Eraser size={20} />} variant="secondary" className="text-payable" full disabled={!data.entries_total} onClick={() => setAsk('clear')} data-testid="shop-clear" />
          {data.can_erase
            ? <BiButton text="admin.data.erase" icon={<Trash2 size={20} />} variant="secondary" className="text-payable" full onClick={() => setAsk('erase')} data-testid="shop-erase" />
            : <BiLabel text="admin.data.binFirst" size="sm" tone="text-muted" />}
        </>
      ) : null}
      {ask && data ? (
        <div className="flex flex-col gap-3 rounded-3xl border-2 border-payable/40 bg-payable-tint p-4" data-testid="wipe-panel">
          <BiAlert text={ask === 'erase' ? 'admin.data.eraseWarn' : 'admin.data.clearWarn'} kind="error" />
          {ask === 'erase' && data.fee_payments > 0 ? <BiAlert text={lit(pick('admin.data.eraseFees').replace('{{n}}', n(data.fee_payments)).replace('{{rs}}', withCur(Number(data.fee_paid).toLocaleString('en-US'))))} kind="info" /> : null}
          <span className="text-sm font-bold" data-testid="wipe-total"><span className="num" dir="ltr">{n(total ?? 0)}</span> {pick('admin.data.rows')}</span>
          <details className="text-sm">
            <summary className="tap cursor-pointer font-semibold">{pick('admin.data.details')}</summary>
            <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1" dir="ltr">
              {Object.entries(going ?? {}).sort((a, b) => b[1] - a[1]).map(([t, c]) => <li key={t} className="flex justify-between gap-2"><span className="truncate">{t}</span><span className="num font-semibold">{n(c)}</span></li>)}
            </ul>
          </details>
          <BiInput label="admin.data.typeName" value={f.confirm_name} onChange={(e) => setF({ ...f, confirm_name: e.target.value })} placeholder={shop.name} autoComplete="off" data-testid="wipe-confirm-name" />
          <BiInput label="admin.data.reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} maxLength={200} data-testid="wipe-reason" />
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-5 w-5" checked={f.tick} onChange={(e) => setF({ ...f, tick: e.target.checked })} data-testid="wipe-tick" />
            {pick('admin.data.tick')}
          </label>
          <ErrorText error={m.error} />
          <div className="grid grid-cols-2 gap-2">
            <BiButton text="common.cancel" variant="secondary" full onClick={close} />
            <BiButton text={ask === 'erase' ? 'admin.data.confirmErase' : 'admin.data.confirmClear'} icon={ask === 'erase' ? <Trash2 size={20} /> : <Eraser size={20} />} variant="danger" full disabled={!ready} loading={m.isPending} onClick={run} data-testid="wipe-go" />
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** What was cleared or removed for ever, with the copy the server took first. */
export function DataWipes() {
  const { pick } = useLang()
  const { data } = useGet<WipeOut[]>(['admin-wipes'], '/api/v1/admin/wipes')
  if (!data?.length) return null
  return (
    <section className="flex flex-col gap-2" data-testid="data-wipes">
      <span className="flex items-center gap-1"><BiLabel text="admin.data.history" size="md" bold /><Help term="admin.data" size="sm" /></span>
      <BiLabel text="admin.data.historyHint" size="sm" tone="text-muted" />
      <div className="card divide-y divide-line p-0">
        {data.map((w) => (
          <div key={w.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3" data-testid="wipe-row">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-bold">{w.shops[0]?.name ?? w.name}{w.shops[0]?.city ? <span className="font-medium text-muted"> · {w.shops[0].city}</span> : null}</span>
              <span className="truncate text-xs text-muted" dir="ltr">{w.owner_name} · {w.owner_phone}</span>
              <span className="text-xs text-muted">{pick(w.kind === 'erased' ? 'admin.data.erased' : 'admin.data.cleared')} · <span className="num" dir="ltr">{fmtDate(w.done_at)}</span> · <span className="num" dir="ltr">{n(w.total_rows)}</span> {pick('admin.data.rows')}</span>
              <span className="text-sm">{w.reason}</span>
            </span>
            <WipeCopy id={w.id} small />
          </div>
        ))}
      </div>
    </section>
  )
}
