/** A model's spec sheet, seen and corrected by the shop (ADR-208). The add-device form fills itself
 *  from it; until now the sheet only learned from what was typed on a purchase and a wrong value
 *  could not be put right. The server's `GET / PUT / DELETE /devices/model-specs/{id}`: saving
 *  writes the shop's own sheet over the built-in one, "back to built-in" removes the shop's own.
 *  No phone already bought changes. */

import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { BiButton, BiInput, BiLabel, BiSegmented } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText, Loading, Sheet } from '@/components/ui'
import { api } from '@/lib/api'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { useTrade } from '@/lib/modules'
import type { DeviceCategory } from '@/lib/types'
import { SpecsEditor, type Specs } from '@/features/stock/DeviceSpecs'

interface Sheet_ { model_id: string; model_number: string | null; ram_gb: number | null; specs: Specs; learned: boolean }

export default function ModelSpecsSheet({ model, onClose }: { model: { id: string; name: string } | null; onClose: () => void }) {
  return (
    <Sheet open={!!model} onClose={onClose} title="catalogue.specsTitle">
      {model ? <Form key={model.id} id={model.id} name={model.name} onDone={onClose} /> : null}
    </Sheet>
  )
}

function Form({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const trade = useTrade()
  const { data, isLoading } = useGet<Sheet_>(['model-specs', id], `/api/v1/devices/model-specs/${id}`)
  if (isLoading || !data) return <Loading />
  return <Fields id={id} name={name} sheet={data} laptops={trade.laptops} onDone={onDone} />
}

function Fields({ id, name, sheet, laptops, onDone }: { id: string; name: string; sheet: Sheet_; laptops: boolean; onDone: () => void }) {
  const [cat, setCat] = useState<DeviceCategory>(sheet.specs?.cpu || sheet.specs?.gpu ? 'laptop' : 'phone')
  const [f, setF] = useState({ model_number: sheet.model_number ?? '', ram_gb: sheet.ram_gb ? String(sheet.ram_gb) : '', specs: sheet.specs ?? {} })
  const save = useDocMutation<Record<string, unknown>, Sheet_>('PUT', () => `/api/v1/devices/model-specs/${id}`)
  const inv = useInvalidate()
  const [resetting, setResetting] = useState(false)
  const [resetErr, setResetErr] = useState<unknown>(null)
  const kinds: { value: DeviceCategory; text: string }[] = [
    { value: 'phone', text: 'catalogue.cat.phone' },
    { value: 'tablet', text: 'catalogue.cat.tablet' },
    { value: 'watch', text: 'catalogue.cat.watch' },
    ...(laptops ? [{ value: 'laptop' as DeviceCategory, text: 'catalogue.cat.laptop' }] : []),
  ]
  return (
    <div className="flex flex-col gap-3" data-testid="model-specs">
      <span className="flex items-center gap-1"><BiLabel text={{ en: name, ur: name, roman: name }} size="md" bold /><Help term="catalogue.specs" size="sm" /></span>
      <BiLabel text="catalogue.specsHint" size="sm" tone="text-muted" />
      <BiSegmented<DeviceCategory> value={cat} onChange={setCat} options={kinds} />
      <div className="grid grid-cols-2 gap-2">
        <BiInput label="devx.modelNumber" value={f.model_number} onChange={(e) => setF({ ...f, model_number: e.target.value })} maxLength={40} dir="ltr" data-testid="ms-number" />
        <BiInput label="devx.ram" type="number" inputMode="numeric" min={1} max={64} value={f.ram_gb} onChange={(e) => setF({ ...f, ram_gb: e.target.value })} className="num" data-testid="ms-ram" />
      </div>
      <SpecsEditor category={cat} value={f.specs} onChange={(v) => setF({ ...f, specs: v })} />
      <ErrorText error={save.error ?? resetErr} />
      <BiButton text="common.save" full loading={save.isPending} onClick={async () => { await save.mutateAsync({ model_number: f.model_number || null, ram_gb: f.ram_gb ? Number(f.ram_gb) : null, specs: f.specs }); await inv('model-specs'); onDone() }} data-testid="ms-save" />
      {sheet.learned ? <BiButton text="catalogue.specsReset" icon={<RotateCcw size={18} />} variant="secondary" full loading={resetting} onClick={async () => { setResetting(true); setResetErr(null); try { await api('DELETE', `/api/v1/devices/model-specs/${id}`); await inv('model-specs'); onDone() } catch (e) { setResetErr(e) } finally { setResetting(false) } }} data-testid="ms-reset" /> : null}
    </div>
  )
}
