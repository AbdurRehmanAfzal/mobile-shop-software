/** The receipt of a payment or a len-den entry, at any time after it was made (shopkeepers
 *  2026-12-18, ADR-190): 80 mm slip or A4 page. The page is the server's
 *  (`units.service.payment_receipt_html`) in the look the shop chose for its bills; the app only
 *  opens it. `big`: two full buttons, for a "done" screen. Otherwise one small button that asks
 *  which paper — so a row of a list stays as narrow as it was. */

import { FileText, Printer } from 'lucide-react'
import { useState } from 'react'
import { BiButton, useLang } from './Bilingual'
import { Sheet } from './ui'
import WaShare from './WaShare'
import { openPrintable } from '@/lib/files'

export default function PayReceipt({ id, big = false, label = false, className }: { id: string; big?: boolean; /** the words beside the icon */ label?: boolean; className?: string }) {
  const { pick } = useLang()
  const [open, setOpen] = useState(false)
  const print = (format: 'thermal' | 'a4') => { setOpen(false); void openPrintable(`/api/v1/payments/${id}/receipt?format=${format}`) }
  const both = (
    <div className="grid grid-cols-2 gap-2" data-testid="pay-receipt">
      <BiButton text="dl.styles.thermal" icon={<Printer size={20} />} full variant="secondary" onClick={() => print('thermal')} data-testid="pay-receipt-80" />
      <BiButton text="dl.styles.a4" icon={<FileText size={20} />} full variant="secondary" onClick={() => print('a4')} data-testid="pay-receipt-a4" />
    </div>
  )
  if (big) return both
  return (
    <>
      <button type="button" aria-label={pick('unit.printReceipt')} title={pick('unit.printReceipt')} onClick={(e) => { e.stopPropagation(); setOpen(true) }} className={className ?? 'tap inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-ink'} data-testid="pay-receipt-open">
        <Printer size={14} />{label ? pick('unit.printReceipt') : null}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="unit.printReceipt">
        <div className="flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
          {both}
          <WaShare kind="payment" id={id} />
        </div>
      </Sheet>
    </>
  )
}
