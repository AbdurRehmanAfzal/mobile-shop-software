/** One day of cash and bank (ADR-188): the sum of the day, every account, what the money came in and
 *  went out for, and each entry with its bill. A day is counted, counted again, opened again, and a
 *  notebook day corrected or deleted from here. */

import { ChevronLeft, ChevronRight, ClipboardCheck, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BiButton, BiLabel, useLang } from '@/components/Bilingual'
import DownloadButton from '@/components/DownloadButton'
import ListView, { type Col } from '@/components/ListView'
import RemoveSheet from '@/components/RemoveSheet'
import { Chip, Empty, Pending, Sheet, fmtDate } from '@/components/ui'
import { post } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { isoDay } from '@/lib/format'
import { useGet, useInvalidate } from '@/lib/queries'
import EntryActions from './EntryFix'
import { docLink, num, rs, shiftDay, type DayFull } from './lib'
import { AccountDays, CountLine, MoneySum, Reasons, StatusChip, useSmall } from './parts'

export default function DayDetail({ date, onDay, onClose, onCount, onNotebook }: { date: string | null; onDay: (d: string) => void; onClose: () => void; onCount: (d: string) => void; onNotebook: (d: string) => void }) {
  const { pick, ur } = useLang()
  const small = useSmall()
  const nav = useNavigate()
  const inv = useInvalidate()
  const role = useAuth((s) => s.me?.user.role)
  const can = role === 'owner' || role === 'manager'
  const { data, error, refetch } = useGet<DayFull>(['cash-day', date], date ? `/api/v1/cash-days/day/${date}` : null)
  const [undo, setUndo] = useState<'reopen' | 'notebook' | null>(null)
  if (!date) return null
  const d = data?.day
  const noted = !!d?.accounts.some((a) => a.notebook)
  const counted = !!d?.accounts.some((a) => a.close_id)
  const who = d?.accounts.find((a) => a.closed_by)?.closed_by
  const note = d?.accounts.find((a) => a.notes)?.notes
  type Entry = DayFull['entries'][number]
  const inOf = (e: Entry) => num(e.cash_in) !== 0
  const whyOf = (e: Entry) => pick(`counter.${inOf(e) ? 'in' : 'out'}Why.${e.reason}`)
  const valOf = (e: Entry) => num(inOf(e) ? e.cash_in : e.cash_out)
  const cols: Col<Entry>[] = [
    { key: 'what', label: 'lv.c.what', get: (e) => e.text || whyOf(e) },
    { key: 'why', label: 'lv.c.why', get: whyOf },
    { key: 'account', label: 'lv.c.account', get: (e) => (ur ? e.account_ur : e.account) },
    { key: 'amount', label: 'lv.c.amount', get: (e) => (inOf(e) ? valOf(e) : -valOf(e)), money: true, main: 0, cell: (e) => { const inn = inOf(e), v = valOf(e); return <span className={`num ${inn ? 'text-in' : 'text-out'}`}>{inn === v >= 0 ? '+' : '−'}{rs(v)}</span> } },
    { key: 'status', label: 'lv.c.status', get: (e) => (e.undone ? pick('cd.deleted') : null), auto: true },
  ]
  const arrow = 'tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface disabled:opacity-40'
  return (
    <Sheet open onClose={onClose} title="cd.day" wide>
      <div className="flex flex-col gap-3" data-testid="cd-day">
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label={pick('cd.prevDay')} onClick={() => onDay(shiftDay(date, -1))} className={arrow}><ChevronLeft size={20} className="rtl:rotate-180" /></button>
          <span className="flex flex-col items-center gap-1"><span className="num text-xl text-ink" dir="ltr" data-testid="cd-day-date">{fmtDate(date)}</span>{d ? <StatusChip d={d} /> : null}</span>
          <button type="button" aria-label={pick('cd.nextDay')} disabled={date >= isoDay(0)} onClick={() => onDay(shiftDay(date, 1))} className={arrow}><ChevronRight size={20} className="rtl:rotate-180" /></button>
        </div>
        {!d || !data ? <Pending error={error} retry={refetch} /> : (
          <>
            <MoneySum f={d} testid="cd-day-sum" />
            {d.counted !== null ? (
              <div className="card flex flex-col gap-1 p-3">
                <CountLine f={d} />
                {who ? <span className={`text-muted ${small}`}>{pick(noted ? 'cd.writtenBy' : 'cd.closedBy')} {who}</span> : null}
                {note ? <span className={`text-muted ${small}`} dir="auto">{note}</span> : null}
                {d.changed ? <BiLabel text="cd.changedHint" size="sm" tone="text-warn" /> : null}
              </div>
            ) : null}
            {can ? (
              <div className="flex flex-wrap items-center gap-2">
                {noted && !counted ? (
                  <>
                    <BiButton text="cd.editNotebook" size="md" variant="secondary" icon={<Pencil size={18} />} onClick={() => onNotebook(date)} data-testid="cd-day-edit" />
                    <BiButton text="crud.delete" size="md" variant="secondary" icon={<Trash2 size={18} />} onClick={() => setUndo('notebook')} data-testid="cd-day-delete" />
                  </>
                ) : (
                  <>
                    <BiButton text={counted ? 'dayc.recount' : 'cd.close'} size="md" variant={counted ? 'secondary' : 'primary'} icon={<ClipboardCheck size={18} />} onClick={() => onCount(date)} data-testid="cd-day-count" />
                    {counted ? <BiButton text="dayc.reopen" size="md" variant="secondary" icon={<RotateCcw size={18} />} onClick={() => setUndo('reopen')} data-testid="cd-day-reopen" /> : null}
                  </>
                )}
                <DownloadButton path={`/api/v1/exports/cash-days?date_from=${date}&date_to=${date}`} name={`cash-${date}`} compact />
              </div>
            ) : null}
            {d.accounts.length ? <AccountDays rows={d.accounts} /> : <Empty text="cd.noDay" />}
            <Reasons came={data.came_in} went={data.went_out} />
            {data.lines.length ? (
              <>
                <BiLabel text="cd.fromNotebook" size="md" bold />
                <div className="card divide-y divide-line p-0" data-testid="cd-day-lines">
                  {data.lines.map((l, i) => <div key={i} className="flex items-center justify-between gap-3 px-3 py-2.5"><span className="min-w-0 truncate font-semibold text-ink" dir="auto">{l.text || pick(l.dir === 'in' ? 'cd.cameIn' : 'cd.wentOut')}</span><span className={`num shrink-0 ${l.dir === 'in' ? 'text-in' : 'text-out'}`} dir="ltr">{l.dir === 'in' ? '+' : '−'}{rs(l.amount)}</span></div>)}
                </div>
              </>
            ) : null}
            {data.entries.length ? (
              <>
                <BiLabel text="cd.entries" size="md" bold />
                <ListView id="cash-day-entries" rows={data.entries} cols={cols} rowKey={(e) => e.entry_id} onOpen={(e) => { const l = docLink(e.document_type, e.document_id); if (l) nav(l) }} canOpen={(e) => !!docLink(e.document_type, e.document_id)} dim={(e) => !!e.undone} actions={(e) => <EntryActions type={e.document_type} id={e.document_id} groupId={e.group_id} name={e.text} undone={e.undone} onDone={() => void refetch()} />}>
                {(list) => (
                <div className="card divide-y divide-line p-0" data-testid="cd-day-entries">
                  {list.map((e) => {
                    const link = docLink(e.document_type, e.document_id)
                    const inn = num(e.cash_in) !== 0
                    const v = num(inn ? e.cash_in : e.cash_out)
                    const why = pick(`counter.${inn ? 'in' : 'out'}Why.${e.reason}`)
                    return (
                      <div key={e.entry_id} className={`flex items-center gap-2 px-3 py-2.5 ${e.undone ? 'opacity-55' : ''}`} data-testid="cd-entry">
                      <button type="button" disabled={!link} onClick={() => link && nav(link)} className="tap flex min-w-0 flex-1 items-center gap-3 text-start disabled:cursor-default">
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5"><span className={`line-clamp-2 text-sm font-semibold text-ink [overflow-wrap:anywhere] ${e.undone ? 'line-through' : ''}`} dir="auto">{e.text || why}</span><span className={`flex flex-wrap items-center gap-x-1.5 text-muted ${small}`}>{why} · <span dir="auto">{ur ? e.account_ur : e.account}</span>{e.undone ? <Chip tone="muted" text="cd.deleted" /> : null}</span></span>
                        <span className={`num shrink-0 text-base ${inn ? 'text-in' : 'text-out'}`} dir="ltr">{inn === v >= 0 ? '+' : '−'}{rs(v)}</span>
                      </button>
                      {/* ADR-191: the entry is corrected or deleted from its own line */}
                      <EntryActions type={e.document_type} id={e.document_id} groupId={e.group_id} name={e.text} undone={e.undone} onDone={() => void refetch()} />
                      </div>
                    )
                  })}
                </div>
                )}
                </ListView>
              </>
            ) : null}
          </>
        )}
        <RemoveSheet
          open={undo !== null}
          onClose={() => setUndo(null)}
          title={undo === 'reopen' ? 'dayc.reopen' : 'crud.delete'}
          hint={undo === 'reopen' ? 'cd.reopenHint' : 'cd.notebookDelHint'}
          reason
          name={<span className="num" dir="ltr">{fmtDate(date)}</span>}
          onConfirm={async (reason) => {
            await post(undo === 'reopen' ? `/api/v1/cash-days/day/${date}/reopen` : `/api/v1/cash-days/notebook/${date}/delete`, { reason })
            await inv()
          }}
        />
      </div>
    </Sheet>
  )
}
