/** People as a table (ADR-183): the same columns on Udhaar khata and on People. */

import { ArrowDown, ArrowUp } from 'lucide-react'
import { useLang } from '@/components/Bilingual'
import { RowBtn, type Col } from '@/components/ListView'
import RowActions from '@/components/RowActions'
import WaShare from '@/components/WaShare'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useInvalidate } from '@/lib/queries'
import type { Party } from '@/lib/types'

const bal = (p: Party) => (p.balance == null ? null : Number(p.balance))

export function usePartyCols(): Col<Party>[] {
  const { pick, ur } = useLang()
  return [
    { key: 'name', label: 'lv.c.name', get: (p) => (ur && p.name_ur ? p.name_ur : p.name) },
    { key: 'phone', label: 'lv.c.phone', get: (p) => p.phone, ltr: true },
    { key: 'kind', label: 'lv.c.kind', get: (p) => p.kinds.map((k) => pick(`party.${k}`)).join(', ') },
    { key: 'city', label: 'lv.c.city', get: (p) => p.city },
    { key: 'get', label: 'lv.c.toGet', get: (p) => { const b = bal(p); return b !== null && b > 0 ? b : null }, money: 'get' },
    { key: 'give', label: 'lv.c.toGive', get: (p) => { const b = bal(p); return b !== null && b < 0 ? -b : null }, money: 'give' },
    { key: 'cnic', label: 'lv.c.cnic', get: (p) => p.cnic, ltr: true, off: true },
    { key: 'address', label: 'lv.c.address', get: (p) => p.address, off: true },
    { key: 'notes', label: 'lv.c.note', get: (p) => p.notes, off: true },
    { key: 'since', label: 'lv.c.added', get: (p) => p.created_at, date: true, off: true },
  ]
}

/** money received / paid (when the screen has it), the WhatsApp reminder, edit and delete */
export function PartyActs({ p, onPay }: { p: Party; onPay?: (p: Party, way: 'in' | 'out') => void }) {
  const inv = useInvalidate()
  const canDelete = useAuth((s) => s.me?.user.role === 'owner' || s.me?.user.role === 'manager')
  const b = bal(p) ?? 0
  return (
    <>
      {onPay ? <RowBtn Icon={ArrowDown} label="counter.gotMoney" onClick={() => onPay(p, 'in')} solid={b > 0} tone="text-emerald-deep" testid="lv-got" /> : null}
      {onPay ? <RowBtn Icon={ArrowUp} label="counter.gaveMoney" onClick={() => onPay(p, 'out')} tone="text-payable" testid="lv-gave" /> : null}
      {b !== 0 ? <WaShare kind="party" id={p.id} look="row" /> : null}
      <RowActions editTo={`/parties/${p.id}?edit=1`} warn="party" name={p.name} canDelete={canDelete} onDelete={async () => { await api('DELETE', `/api/v1/parties/${p.id}`); await inv('parties', 'party') }} />
    </>
  )
}
