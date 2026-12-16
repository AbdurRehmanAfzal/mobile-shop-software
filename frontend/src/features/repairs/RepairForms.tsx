/** Small pieces of the repair form (ADR-181): picking the shop's own unit, the kind of unit, and
 *  correcting what was written about a repair. */

import { X } from 'lucide-react'
import { useState } from 'react'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import { ImeiInput } from '@/components/FieldInputs'
import Help from '@/components/Help'
import { BtnText, Empty, ErrorText, List, Loading, Row, SearchBox, Sheet } from '@/components/ui'
import { useTrade } from '@/lib/modules'
import { useDevices, useDocMutation, useGet } from '@/lib/queries'
import { useScan } from '@/lib/scanner'
import { TYPE_ICON } from './StageChip'

export interface OwnUnit { id: string; brand_name: string; model_name: string; imei1: string | null; serial?: string | null; barcode?: string | null; category?: string }

/** the shop's units that can go for repair: in stock or faulty */
export function OwnUnitPicker({ onPick }: { onPick: (d: OwnUnit) => void }) {
  const [q, setQ] = useState('')
  useScan((code) => setQ(code))
  const { data, isLoading } = useDevices({ statuses: 'in_stock,faulty', q: q.trim() || undefined, limit: 30 })
  const rows = (data ?? []) as unknown as OwnUnit[]
  return (
    <div className="flex flex-col gap-2" data-testid="repair-own-picker">
      <span className="flex items-center gap-1"><BiLabel text="rhub.whichUnit" size="md" bold /><Help term="repair.ownUnit" size="sm" /></span>
      <SearchBox value={q} onChange={setQ} placeholder="rhub.unitSearch" scan />
      {isLoading ? <Loading /> : !rows.length ? <Empty text="rhub.noUnit" /> : (
        <List>
          {rows.map((d) => {
            const Icon = TYPE_ICON[d.category ?? 'phone'] ?? TYPE_ICON.phone
            return <Row key={d.id} icon={<Icon size={20} />} iconTone="bg-repair text-repair-fg" title={`${d.brand_name} ${d.model_name}`} sub={<span dir="ltr">{d.imei1 ?? d.serial ?? d.barcode}</span>} onClick={() => onPick(d)} />
          })}
        </List>
      )}
    </div>
  )
}

export function OwnUnitCard({ d, onClear }: { d: OwnUnit | undefined; onClear?: () => void }) {
  return (
    <div className="card flex items-center gap-3" data-testid="repair-own-phone">
      <span className="flex min-w-0 flex-1 flex-col">
        <BiLabel text="repair.ownStock" size="sm" tone="text-muted" />
        <span className="truncate text-[15px] font-extrabold">{d ? `${d.brand_name} ${d.model_name}` : '…'}</span>
        {d ? <span className="text-xs text-muted" dir="ltr">{d.imei1 ?? d.serial ?? d.barcode}</span> : null}
      </span>
      {onClear ? <button type="button" aria-label="clear" onClick={onClear} className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-line bg-surface px-2"><X size={16} /><BtnText k="counter.change" /></button> : null}
    </div>
  )
}

const KINDS = ['phone', 'laptop', 'tablet', 'watch', 'other'] as const
/** what a customer's unit is; a shop that trades no laptops still repairs one */
export function KindChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { pick, ur, cls } = useLang()
  return (
    <div className="pills flex flex-wrap gap-1.5" data-testid="repair-kind">
      {KINDS.map((k) => {
        const Icon = TYPE_ICON[k]
        return <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(value === k ? '' : k)} className={`tap inline-flex min-h-11 items-center gap-1.5 rounded-2xl border-2 px-3.5 font-bold ${value === k ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`}>{Icon ? <Icon size={18} /> : null}{pick(`rhub.type.${k}`)}</button>
      })}
    </div>
  )
}

export interface Editable { id: string; device_id: string | null; device_desc: string; imei: string | null; device_type: string | null; fault_codes: string[]; fault_text: string | null; estimate: string; promised_at: string | null; technician_id: string | null; notes: string | null }

/** ADR-177 / ADR-181: what was written about an open repair is corrected; no money moves here */
export function EditRepair({ j, open, onClose }: { j: Editable; open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title="rhub.edit">{open ? <EditBody j={j} onClose={onClose} /> : null}</Sheet>
}

function EditBody({ j, onClose }: { j: Editable; onClose: () => void }) {
  const { pick, ur, cls } = useLang()
  const trade = useTrade()
  const { data: faults } = useGet<{ code: string; en: string; ur: string }[]>(['faults'], '/api/v1/repairs/fault-codes')
  const { data: techs } = useGet<{ id: string; name: string }[]>(['repair-techs'], '/api/v1/repairs/technicians')
  const [f, setF] = useState({ desc: j.device_desc, imei: j.imei ?? '', type: j.device_type ?? '', codes: j.fault_codes, text: j.fault_text ?? '', estimate: Number(j.estimate) ? String(Number(j.estimate)) : '', promised: j.promised_at ?? '', tech: j.technician_id ?? '', notes: j.notes ?? '' })
  const m = useDocMutation<Record<string, unknown>, unknown>('PATCH', () => `/api/v1/repairs/${j.id}`)
  const own = !!j.device_id
  return (
    <div className="flex flex-col gap-3" data-testid="repair-edit">
      {own ? <BiLabel text="rhub.editOwn" size="sm" tone="text-muted" /> : (
        <>
          <KindChips value={f.type} onChange={(type) => setF({ ...f, type })} />
          <BiInput label="rhub.unitName" help={<Help term="repair.device" size="sm" />} value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} />
          {f.type === 'phone' || (!f.type && trade.mobiles) ? <ImeiInput label="repair.imei" help={<Help term="imei" size="sm" />} value={f.imei} onChange={(imei) => setF({ ...f, imei })} /> : <BiInput label="rhub.serial" help={<Help term="repair.serial" size="sm" />} value={f.imei} maxLength={20} onChange={(e) => setF({ ...f, imei: e.target.value })} dir="ltr" />}
        </>
      )}
      <span className="flex items-center gap-1"><BiLabel text="counter.whatProblem" size="md" bold /><Help term="repair.faults" size="sm" /></span>
      <div className="pills flex flex-wrap gap-1.5">
        {faults?.map((x) => { const on = f.codes.includes(x.code); return <button key={x.code} type="button" aria-pressed={on} onClick={() => setF({ ...f, codes: on ? f.codes.filter((c) => c !== x.code) : [...f.codes, x.code] })} className={`tap rounded-full border px-3 py-2 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`}>{ur ? x.ur : x.en}</button> })}
      </div>
      <BiInput label="counter.otherProblem" help={<Help term="repair.faultText" size="sm" />} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
      <label className="flex flex-col gap-1">
        <span className="flex items-center gap-1"><BiLabel text="rwho.tech" size="sm" bold /><Help term="rwho.choice" size="sm" /></span>
        <select value={f.tech} onChange={(e) => setF({ ...f, tech: e.target.value })} className="min-h-12 rounded-2xl border border-line bg-surface px-3 font-semibold" data-testid="repair-edit-tech">
          <option value="">{pick('rwho.anyTech')}</option>
          {techs?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <BiInput label="counter.estimateCost" help={<Help term="repair.estimate" size="sm" />} type="number" inputMode="numeric" min={0} value={f.estimate} onChange={(e) => setF({ ...f, estimate: e.target.value })} />
        <BiInput label="counter.whenReady" help={<Help term="repair.promised" size="sm" />} type="date" value={f.promised} onChange={(e) => setF({ ...f, promised: e.target.value })} dir="ltr" />
      </div>
      <BiInput label="common.notes" help={<Help term="common.notes" size="sm" />} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      <ErrorText error={m.error} />
      <BiButton text="common.save" full loading={m.isPending} disabled={!own && !f.desc.trim()} onClick={async () => {
        await m.mutateAsync({ ...(own ? {} : { device_desc: f.desc.trim(), imei: f.imei.trim() || null, device_type: f.type || null }), fault_codes: f.codes, fault_text: f.text || null, estimate: Number(f.estimate || 0), promised_at: f.promised || null, technician_id: f.tech || null, notes: f.notes || null })
        onClose()
      }} />
    </div>
  )
}
