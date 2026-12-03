/** Small "+ New" chip that opens an inline box to add a missing brand / model / storage / colour. */

import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { BiButton, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { BtnText, ErrorText } from '@/components/ui'

export default function QuickAdd({
  label,
  placeholder,
  initial = '',
  valid = (v: string) => v.trim().length > 0,
  onAdd,
}: {
  label: string
  placeholder: string
  initial?: string
  valid?: (v: string) => boolean
  onAdd: (value: string) => Promise<unknown>
}) {
  const { pick } = useLang()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => { setValue(initial); setError(null); setOpen(true) }}
        className="tap inline-flex items-center gap-1 rounded-full border border-dashed border-emerald px-3 py-1.5 text-sm font-bold text-emerald-deep"
      >
        <Plus size={15} />
        {pick(label)}
      </button>
    )
  }
  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onAdd(value.trim())
      setOpen(false)
      setValue('')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div data-testid="quick-add" className="flex w-full flex-col gap-2 rounded-2xl border border-emerald/40 bg-emerald-tint/40 p-2">
      {/* shopkeepers 2026-12-03: in a half-width column the buttons left the box no room and the
          typed name could not be seen — the box has its own line, the buttons one line under it */}
      <input
        autoFocus
        aria-label={pick(label)}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (valid(value)) void save() } }}
        placeholder={pick(placeholder)}
        data-testid="quick-add-input"
        className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 font-semibold"
      />
      <div className="flex items-stretch gap-2">
        <span className="flex shrink-0 items-center"><Help term="catalogue.quickAdd" size="sm" /></span>
        <button type="button" aria-label={pick('common.cancel')} onClick={() => setOpen(false)} className="tap flex min-h-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-line bg-surface px-2">
          <X size={16} />
        <BtnText k={'common.cancel'} /></button>
        <BiButton text="common.save" size="sm" loading={busy} disabled={!valid(value)} onClick={save} className="min-h-12 min-w-0 flex-1 !px-2" data-testid="quick-add-save" />
      </div>
      <ErrorText error={error} />
    </div>
  )
}
