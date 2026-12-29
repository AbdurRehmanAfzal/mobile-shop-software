/** The days that were closed (ADR-177): until now a day could be closed and then neither seen
 *  again nor put right. Here are the last closes with what was expected and what was counted; the
 *  owner / manager counts one again or opens the day again. A close posts no money, so neither
 *  moves the books; the figures are the server's (`/expenses/day-close`). */

import { Pencil, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import ListView, { amt, type Col } from '@/components/ListView'
import RemoveSheet from '@/components/RemoveSheet'
import { ErrorText, MoneyText, Sheet, fmtDate } from '@/components/ui'
import { post } from '@/lib/api'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'

interface Close { id: string; date: string; expected: string; counted: string; difference: string; notes: string | null }

export default function DayCloses({ canChange }: { canChange: boolean }) {
  const { pick, ur, cls } = useLang()
  const inv = useInvalidate()
  const { data } = useGet<Close[]>(['day-closes'], '/api/v1/expenses/day-close')
  const [edit, setEdit] = useState<Close | null>(null)
  const [counted, setCounted] = useState('')
  const [notes, setNotes] = useState('')
  const [reopen, setReopen] = useState<Close | null>(null)
  const recount = useDocMutation<{ id: string; counted: number; notes: string | null }, Close>('PATCH', (i) => `/api/v1/expenses/day-close/${i.id}`, ({ id: _id, ...body }) => body)
  if (!data?.length) return null
  const small = ur ? cls('sm') : 'text-xs'
  const cols: Col<Close>[] = [
    { key: 'date', label: 'lv.c.date', get: (c) => c.date, date: true },
    { key: 'expected', label: 'expense.expected', get: (c) => amt(c.expected), money: true },
    { key: 'counted', label: 'expense.counted', get: (c) => amt(c.counted), money: true },
    { key: 'difference', label: 'expense.difference', get: (c) => amt(c.difference), money: 'signed' },
    { key: 'note', label: 'lv.c.note', get: (c) => c.notes },
  ]
  // a close's buttons, the same on a card and in the table
  const actions = (c: Close) => (
    <>
      <button type="button" onClick={() => { recount.reset(); setCounted(String(Number(c.counted))); setNotes(c.notes ?? ''); setEdit(c) }} className="tap inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-bold" data-testid="day-recount"><Pencil size={16} />{pick('dayc.recount')}</button>
      <button type="button" onClick={() => setReopen(c)} className="tap inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-bold text-payable" data-testid="day-reopen"><RotateCcw size={16} />{pick('dayc.reopen')}</button>
    </>
  )

  return (
    <section className="flex flex-col gap-2" data-testid="day-closes">
      <BiLabel text="dayc.title" size="md" bold />
      <ListView id="day-closes" rows={data} cols={cols} rowKey={(c) => c.id} actions={canChange ? actions : undefined}>
      {(rows) => (
      <div className="divide-y divide-line rounded-2xl border border-line">
        {rows.map((c) => (
          <div key={c.id} className="flex flex-col gap-2 px-3 py-2.5" data-testid="day-close-row">
            <div className="flex items-center justify-between gap-2">
              <span className="num font-bold" dir="ltr">{fmtDate(c.date)}</span>
              <span className={`font-bold ${Number(c.difference) === 0 ? 'text-in' : 'text-payable'} ${small}`}>{pick('expense.difference')}: <MoneyText value={c.difference} tone="ink" size="sm" signed /></span>
            </div>
            <div className={`flex flex-wrap gap-x-4 gap-y-1 text-muted ${small}`}>
              <span>{pick('expense.expected')}: <span className="num font-bold text-ink" dir="ltr">{Number(c.expected).toLocaleString('en-US')}</span></span>
              <span>{pick('expense.counted')}: <span className="num font-bold text-ink" dir="ltr">{Number(c.counted).toLocaleString('en-US')}</span></span>
              {c.notes ? <span dir="auto">{c.notes}</span> : null}
            </div>
            {canChange ? <div className="flex flex-wrap gap-2">{actions(c)}</div> : null}
          </div>
        ))}
      </div>
      )}
      </ListView>

      <Sheet open={edit !== null} onClose={() => setEdit(null)} title="dayc.recount">
        {edit ? (
          <div className="flex flex-col gap-3">
            <BiLabel text="dayc.recountHint" size="sm" tone="text-muted" />
            <BiInput label="expense.counted" type="number" inputMode="decimal" min={0} value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus data-testid="day-recount-amount" />
            <BiInput label="common.notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
            <ErrorText error={recount.error} />
            <BiButton text="common.save" full loading={recount.isPending} disabled={counted === ''} onClick={async () => { await recount.mutateAsync({ id: edit.id, counted: Number(counted), notes: notes.trim() || null }); setEdit(null); await inv() }} data-testid="day-recount-save" />
          </div>
        ) : null}
      </Sheet>

      <RemoveSheet
        open={reopen !== null}
        onClose={() => setReopen(null)}
        title="dayc.reopen"
        reason
        name={reopen ? <span className="num" dir="ltr">{fmtDate(reopen.date)}</span> : ''}
        onConfirm={async (why) => {
          await post(`/api/v1/expenses/day-close/${reopen!.id}/reopen`, { reason: why })
          await inv()
        }}
      />
    </section>
  )
}
