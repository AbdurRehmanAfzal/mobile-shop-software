import { useState, type FormEvent } from 'react'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import CnicScanButton from '@/components/CnicScanButton'
import { cnicNote } from '@/lib/cnicOcr'
import { CnicInput, PhoneInput } from '@/components/FieldInputs'
import Help from '@/components/Help'
import { ErrorText } from '@/components/ui'
import { Plus, X } from 'lucide-react'
import { useCreateParty, useGet, usePartyTags, useUpdateParty } from '@/lib/queries'
import { ApiError } from '@/lib/api'
import type { Party, PartyKind } from '@/lib/types'

const KINDS: PartyKind[] = ['customer', 'supplier', 'shop', 'technician', 'staff']

export default function PartyForm({ party, defaultKinds = ['customer'], onDone }: { party?: Party; defaultKinds?: PartyKind[]; onDone: (p: Party) => void }) {
  const { pick } = useLang()
  const create = useCreateParty()
  const update = useUpdateParty()
  const [f, setF] = useState({
    name: party?.name ?? '',
    phone: party?.phone ?? '',
    cnic: party?.cnic ?? '',
    city: party?.city ?? '',
    address: party?.address ?? '',
    notes: party?.notes ?? '',
    kinds: (party?.kinds ?? defaultKinds) as PartyKind[],
    tags: party?.tags ?? [],
    wholesale: party?.wholesale ?? false,
    limit: party?.credit_limit != null ? String(Number(party.credit_limit)) : '',
  })
  // owner 2026-11-06: name, phone and type first; the rest only when "more details" is ticked
  // (open by itself when an existing person already has any of it)
  const [extra, setExtra] = useState(!!(party?.cnic || party?.city || party?.address || party?.notes || party?.wholesale || party?.credit_limit != null))
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const toggle = (k: PartyKind) => setF({ ...f, kinds: f.kinds.includes(k) ? f.kinds.filter((x) => x !== k) : [...f.kinds, k] })
  // ADR-202: the shop's own types - the ones already used are offered, a new one is typed once
  const { data: shopTags } = usePartyTags()
  const [typing, setTyping] = useState(false)
  const [newTag, setNewTag] = useState('')
  const sameTag = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const toggleTag = (t: string) => setF((x) => ({ ...x, tags: x.tags.some((y) => sameTag(y, t)) ? x.tags.filter((y) => !sameTag(y, t)) : [...x.tags, t] }))
  const offered = [...(shopTags ?? []).map((x) => x.tag), ...f.tags.filter((t) => !(shopTags ?? []).some((x) => sameTag(x.tag, t)))]
  function addTag() {
    const t = newTag.split(/\s+/).filter(Boolean).join(' ').slice(0, 40)
    if (t && !f.tags.some((y) => sameTag(y, t))) setF((x) => ({ ...x, tags: [...x.tags, t] }))
    setNewTag(''); setTyping(false)
  }
  const busy = create.isPending || update.isPending
  const error = create.error ?? update.error
  // owner 2026-11-13: "already saved" showed no one — show the person with that number to pick
  const taken = !party && error instanceof ApiError && error.code === 'party_phone_exists'
  const digits = f.phone.replace(/\D/g, '').slice(-10)
  const { data: same } = useGet<Party[]>(['parties', 'same-phone', digits], taken && digits.length >= 7 ? `/api/v1/parties?q=${digits}` : null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const { limit, ...rest } = f
    const body = {
      ...rest,
      // ADR-193: empty = no limit (an existing limit is taken off)
      ...(limit !== '' || party?.credit_limit != null ? { credit_limit: limit === '' ? null : String(Number(limit)) } : {}),
      // one name and one phone: WhatsApp messages go to the phone number
      name_ur: null,
      whatsapp: null,
      // owner 2026-11-10: the number is optional
      phone: f.phone || null,
      cnic: f.cnic || null,
      city: f.city || null,
      address: f.address || null,
      notes: f.notes || null,
    }
    const res = party ? await update.mutateAsync({ id: party.id, ...body }) : await create.mutateAsync(body)
    onDone(res)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <BiInput label="party.name" help={<Help term="common.name" size="sm" />} value={f.name} onChange={set('name')} required minLength={2} />
      <PhoneInput label="party.phoneOpt" value={f.phone} onChange={(phone) => setF({ ...f, phone })} />
      <div>
        <span className="flex items-center gap-1"><BiLabel text="party.kinds" size="md" tone="text-muted" /><Help term="party.kinds" size="sm" /></span>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {KINDS.map((k) => {
            const on = f.kinds.includes(k)
            return (
              <button key={k} type="button" aria-pressed={on} onClick={() => toggle(k)} className={`tap min-h-12 rounded-2xl border text-sm font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`}>
                {pick(`party.${k}`)}
              </button>
            )
          })}
        </div>
        {/* ADR-202: the shop's own words ("Committee", "Rider"); a label beside the type above */}
        <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="own-types">
          {offered.map((t) => {
            const on = f.tags.some((y) => sameTag(y, t))
            return (
              <button key={t} type="button" aria-pressed={on} onClick={() => toggleTag(t)} className={`tap min-h-11 rounded-2xl border px-3 text-sm font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`} data-testid="own-type-chip">{t}</button>
            )
          })}
          {typing ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <input autoFocus value={newTag} maxLength={40} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }} placeholder={pick('party.ownTypeHint')} className="min-h-11 w-44 min-w-0 rounded-2xl border border-line bg-surface px-3 text-sm" data-testid="own-type-input" />
              <button type="button" onClick={addTag} disabled={!newTag.trim()} className="tap min-h-11 rounded-2xl bg-add-fill px-3 text-sm font-bold text-white disabled:opacity-50" data-testid="own-type-add">{pick('common.add')}</button>
              <button type="button" aria-label={pick('common.cancel')} onClick={() => { setNewTag(''); setTyping(false) }} className="tap flex min-h-11 min-w-11 items-center justify-center rounded-2xl border border-line bg-surface"><X size={16} /></button>
            </span>
          ) : f.tags.length < 10 ? (
            <button type="button" onClick={() => setTyping(true)} className="tap inline-flex min-h-11 items-center gap-1 rounded-2xl border border-dashed border-line bg-surface px-3 text-sm font-bold text-ink" data-testid="own-type-new"><Plus size={16} />{pick('party.ownType')}</button>
          ) : null}
          <Help term="party.ownType" size="sm" />
        </div>
        {f.kinds.length === 0 && f.tags.length ? <div className="mt-1.5"><BiLabel text="party.ownTypeKind" size="sm" tone="text-muted" /></div> : null}
      </div>
      <div className="flex items-center gap-1">
        <label className="tap flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface px-4" data-testid="party-more">
          <input type="checkbox" checked={extra} onChange={(e) => setExtra(e.target.checked)} className="h-6 w-6 shrink-0 accent-[rgb(var(--emerald))]" />
          <span className="flex min-w-0 flex-1 flex-col"><BiLabel text="party.moreDetails" size="md" bold /><BiLabel text="party.moreDetailsHint" size="sm" tone="text-muted" /></span>
        </label>
        <Help term="party.moreDetails" size="sm" />
      </div>
      {extra ? (
        <div className="flex flex-col gap-3 rounded-3xl border border-line bg-ground p-3">
          {/* owner 2026-10-28: a photo of the CNIC fills the name and number; the rest goes to notes */}
          {/* CnicScanButton, PhoneInput and CnicInput carry their own "?" (docs/33) */}
          <CnicScanButton onRead={(d) => setF((x) => ({ ...x, name: x.name || d.name || '', cnic: d.cnic ?? x.cnic, notes: [x.notes, cnicNote(d, pick)].filter(Boolean).join(' · ') }))} />
          <CnicInput label="party.cnic" help={<Help term="common.cnic" size="sm" />} value={f.cnic} onChange={(cnic) => setF({ ...f, cnic })} />
          <BiInput label="party.city" help={<Help term="party.city" size="sm" />} value={f.city} onChange={set('city')} />
          <BiInput label="party.address" help={<Help term="common.address" size="sm" />} value={f.address} onChange={set('address')} />
          <BiInput label="common.notes" help={<Help term="common.notes" size="sm" />} value={f.notes} onChange={set('notes')} />
          <BiInput label="party.creditLimit" help={<Help term="party.creditLimit" size="sm" />} type="number" inputMode="numeric" min={0} value={f.limit} onChange={set('limit')} className="num" data-testid="party-limit" />
          {/* owner addendum 5: a dealer / wholesale customer is sold items at the wholesale price */}
          <div className="flex items-center gap-1">
          <button type="button" role="switch" aria-checked={f.wholesale} onClick={() => setF({ ...f, wholesale: !f.wholesale })} className="tap flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2 text-start" data-testid="party-wholesale">
            <span className="flex min-w-0 flex-1 flex-col"><BiLabel text="party.wholesale" size="md" bold /><BiLabel text="party.wholesaleHint" size="sm" tone="text-muted" /></span>
            <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${f.wholesale ? 'bg-emerald' : 'bg-line'}`}><span className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${f.wholesale ? 'translate-x-5 rtl:-translate-x-5' : ''}`} /></span>
          </button>
          <Help term="party.wholesale" size="sm" />
          </div>
        </div>
      ) : null}
      <ErrorText error={error} />
      {taken && same?.length ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-gold-tint p-3" data-testid="party-exists">
          <BiLabel text="party.alreadySaved" size="sm" bold />
          {same.slice(0, 3).map((x) => (
            <button key={x.id} type="button" onClick={() => onDone(x)} className="tap flex min-h-12 items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 text-start" data-testid="party-exists-use">
              <span className="min-w-0"><span className="block truncate font-bold">{x.name}</span><span className="block text-xs text-muted" dir="ltr">{x.phone}</span></span>
              <span className="shrink-0 rounded-full bg-emerald px-3 py-1 text-sm font-bold text-white">{pick('party.useThis')}</span>
            </button>
          ))}
        </div>
      ) : null}
      <BiButton type="submit" text="common.save" full loading={busy} disabled={f.kinds.length === 0} />
    </form>
  )
}
