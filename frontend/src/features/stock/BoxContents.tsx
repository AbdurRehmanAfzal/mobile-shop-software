/** What came in a phone's box, corrected on its page (ADR-208). Until now it was asked only on the
 *  purchase line and a mistake needed the bill to be written again. The same picker as the purchase
 *  (`AccessoryPicker`), the server's `PUT /devices/{id}/accessories`; no money moves. What the picker
 *  does not ask (a hand-typed item, given at the sale, its condition) is kept as it was. */

import { Box } from 'lucide-react'
import { useState } from 'react'
import { BiButton } from '@/components/Bilingual'
import { AccessoryPicker, type AccKind, type AccValue } from '@/components/AccessoryPicker'
import { ErrorText, Sheet } from '@/components/ui'
import { useDocMutation, useInvalidate } from '@/lib/queries'
import type { AccessoryItem, DeviceCategory } from '@/lib/types'

export default function BoxContentsSheet({ open, onClose, deviceId, category, items }: { open: boolean; onClose: () => void; deviceId: string; category: DeviceCategory; items: AccessoryItem[] }) {
  return (
    <Sheet open={open} onClose={onClose} title="dview.boxTitle">
      {open ? <Form key={deviceId} deviceId={deviceId} category={category} items={items} onDone={onClose} /> : null}
    </Sheet>
  )
}

function Form({ deviceId, category, items, onDone }: { deviceId: string; category: DeviceCategory; items: AccessoryItem[]; onDone: () => void }) {
  const inv = useInvalidate()
  const [v, setV] = useState<AccValue>(() => Object.fromEntries(items.filter((a) => a.kind !== 'other').map((a) => [a.kind, { state: a.came_with ? 'now' : a.pending_from !== 'none' ? 'later' : 'no', date: a.expected_at ?? '' }])))
  const save = useDocMutation<AccessoryItem[], AccessoryItem[]>('PUT', () => `/api/v1/devices/${deviceId}/accessories`)
  const body = (): AccessoryItem[] => {
    const old = (k: string) => items.find((a) => a.kind === k)
    const picked = Object.entries(v).flatMap(([kind, x]): AccessoryItem[] => {
      if (!x || x.state === 'no') return []
      const was = old(kind)
      const keep = { label: was?.label ?? null, condition: was?.condition ?? null, given_at_sale: was?.given_at_sale ?? null, delivered_at: was?.delivered_at ?? null }
      return x.state === 'now'
        ? [{ ...keep, kind: kind as AccKind, came_with: true, pending_from: 'none' }]
        : [{ ...keep, kind: kind as AccKind, came_with: false, pending_from: was?.pending_from === 'shop' ? 'shop' : 'vendor', expected_at: x.date || null }]
    })
    // a hand-typed item ("other") is not in the picker: it stays
    return [...picked, ...items.filter((a) => a.kind === 'other').map(({ id: _id, ...a }) => a)]
  }
  return (
    <div className="flex flex-col gap-3" data-testid="box-sheet">
      <AccessoryPicker mode="buy" category={category} value={v} onChange={setV} />
      <ErrorText error={save.error} />
      <BiButton text="common.save" icon={<Box size={18} />} full loading={save.isPending} onClick={async () => { await save.mutateAsync(body()); inv('device', 'devices', 'history'); onDone() }} data-testid="box-save" />
    </div>
  )
}
