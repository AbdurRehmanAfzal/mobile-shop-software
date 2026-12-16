/** Control room (owner 2026-12-06, ADR-172): the backup of the whole software — every shop. The
 *  server's nightly job makes the files; this card shows when the last one was made, warns when
 *  none is newer than a day, downloads a file and takes a database backup now. Every figure and
 *  the "too old" verdict are the server's (`/admin/backups`). ADR-182: only the newest database and
 *  photos files stand open; the older nights wait behind one button, a line for each night. */

import { DatabaseBackup, Download, HardDriveDownload } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { BiAlert, BiButton, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText, fmtDateTime } from '@/components/ui'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { fetchFile, saveFile } from '@/lib/share'

interface BackupFile { name: string; kind: 'db' | 'uploads'; source: 'nightly' | 'manual'; size: number; at: string }
interface BackupsOut { files: BackupFile[]; last_db_at: string | null; hours_since: number | null; stale: boolean; nightly_seen: boolean; nightly_last_at: string | null; can_make: boolean }

/** the files one run made together: `db-20261216-0230.dump` and `uploads-20261216-0230.tgz` */
const runOf = (name: string) => name.replace(/^(db|uploads)-/, '').replace(/\..*$/, '')

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

export default function BackupsCard() {
  const { pick } = useLang()
  const inv = useInvalidate()
  const { data } = useGet<BackupsOut>(['admin-backups'], '/api/v1/admin/backups')
  const make = useDocMutation<Record<string, never>, BackupsOut>('POST', () => '/api/v1/admin/backups')
  const [all, setAll] = useState(false)
  const [busyName, setBusyName] = useState<string | null>(null)
  const [saved, setSaved] = useState<{ name: string; where: 'downloads' | 'documents' } | null>(null)
  const [error, setError] = useState<unknown>(null)
  if (!data) return null

  const download = async (name: string) => {
    setBusyName(name); setError(null)
    try { setSaved({ name, where: await saveFile(await fetchFile(`/api/v1/admin/backups/${encodeURIComponent(name)}`, name)) }) } catch (e) { setError(e) }
    setBusyName(null)
  }
  const now = async () => {
    setError(null)
    const r = await make.mutateAsync({})
    inv('admin-backups')
    if (r.files[0]) await download(r.files[0].name)
  }
  const newest = (['db', 'uploads'] as const).map((k) => data.files.find((f) => f.kind === k)).filter((f): f is BackupFile => !!f)
  const older = new Map<string, BackupFile[]>()
  for (const f of data.files) if (!newest.includes(f)) older.set(runOf(f.name), [...(older.get(runOf(f.name)) ?? []), f])
  const savedNote = (f: BackupFile): ReactNode => saved?.name === f.name ? <span className="text-xs font-semibold text-emerald-deep" data-testid="backup-saved">{pick(saved.where === 'downloads' ? 'admin.data.saved' : 'admin.data.savedDocs')}</span> : null

  return (
    <section className="card flex flex-col gap-3" data-testid="backups-card">
      <span className="flex items-center gap-2">
        <span className="well h-11 w-11 shrink-0 bg-emerald-tint text-emerald-deep"><HardDriveDownload size={20} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1"><BiLabel text="admin.backups.title" size="md" bold /><Help term="admin.backups" size="sm" /></span>
          <BiLabel text="admin.backups.hint" size="sm" tone="text-muted" />
        </span>
      </span>
      {data.last_db_at ? (
        <span className="text-sm" data-testid="backups-last">{pick('admin.backups.last')} <span className="num font-bold" dir="ltr">{fmtDateTime(data.last_db_at)}</span> · <span className="num" dir="ltr">{data.hours_since}</span> {pick('admin.backups.hoursAgo')}</span>
      ) : null}
      {data.stale ? <span data-testid="backups-stale"><BiAlert text={data.last_db_at ? 'admin.backups.stale' : 'admin.backups.none'} kind="error" /></span> : null}
      {!data.nightly_seen ? <BiLabel text="admin.backups.noNightly" size="sm" tone="text-muted" /> : null}
      {data.can_make
        ? <BiButton text="admin.backups.now" icon={<DatabaseBackup size={20} />} full loading={make.isPending} onClick={now} data-testid="backup-now" />
        : <BiLabel text="admin.backups.cannot" size="sm" tone="text-muted" />}
      <ErrorText error={make.error ?? error} />
      {newest.length ? (
        <div className="divide-y divide-line rounded-2xl border border-line">
          {newest.map((f) => (
            <div key={f.name} className="flex items-center gap-3 px-3 py-2" data-testid="backup-row">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-bold">{pick(f.kind === 'db' ? 'admin.backups.db' : 'admin.backups.files')} · {pick(f.source === 'nightly' ? 'admin.backups.nightly' : 'admin.backups.manual')}</span>
                <span className="num text-xs text-muted" dir="ltr">{fmtDateTime(f.at)} · {size(f.size)}</span>
                {savedNote(f)}
              </span>
              <BiButton text="admin.backups.download" icon={<Download size={16} />} variant="secondary" size="sm" loading={busyName === f.name} disabled={!!busyName} onClick={() => download(f.name)} data-testid="backup-download" />
            </div>
          ))}
        </div>
      ) : null}
      {older.size ? <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="tap min-h-11 self-start text-sm font-bold text-emerald-deep underline" data-testid="backups-older">{pick(all ? 'admin.backups.hideOlder' : 'admin.backups.older').replace('{{n}}', String(older.size))}</button> : null}
      {all && older.size ? (
        <div className="divide-y divide-line rounded-2xl border border-line">
          {[...older].map(([run, files]) => (
            <div key={run} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2" data-testid="backup-night">
              <span className="flex min-w-[130px] flex-1 flex-col">
                <span className="num self-start text-sm font-bold" dir="ltr">{fmtDateTime(files[0].at)}</span>
                <span className="text-xs text-muted">{pick(files[0].source === 'nightly' ? 'admin.backups.nightly' : 'admin.backups.manual')}</span>
                {files.map((f) => <span key={f.name}>{savedNote(f)}</span>)}
              </span>
              {files.map((f) => (
                <button key={f.name} type="button" disabled={!!busyName} onClick={() => download(f.name)} data-testid="backup-download" className="tap flex min-h-11 items-center gap-1.5 rounded-2xl border border-line bg-surface px-3 text-sm font-semibold disabled:opacity-50">
                  <Download size={16} /> {pick(f.kind === 'db' ? 'admin.backups.dbShort' : 'admin.backups.photos')} <span className="num text-xs text-muted" dir="ltr">{size(f.size)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {data.nightly_seen ? <BiLabel text="admin.backups.keep" size="sm" tone="text-muted" /> : null}
      <BiLabel text="admin.backups.safe" size="sm" tone="text-muted" />
    </section>
  )
}
