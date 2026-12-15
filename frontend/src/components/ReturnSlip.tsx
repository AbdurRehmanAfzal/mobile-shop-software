/** The slip of a return, to hand to the buyer who brought goods back or the seller they went back
 *  to (owner 2026-12-02, ADR-161): 80 mm or A4. The page is the server's (`returns/slip.py`), in
 *  the shop's language; the app only opens it. `big`: two full buttons, for a "done" screen. */

import { FileText, Printer } from 'lucide-react'
import { BiButton, useLang } from './Bilingual'
import WaShare from './WaShare'
import { openPrintable } from '@/lib/files'

export default function ReturnSlip({ id, big = false }: { id: string; big?: boolean }) {
  const { pick, ur, cls } = useLang()
  const open = (format: 'thermal' | 'a4') => void openPrintable(`/api/v1/returns/${id}/receipt?format=${format}`)
  if (big) {
    return (
      <div className="grid grid-cols-2 gap-2" data-testid="return-slip">
        <BiButton text="ret.slip.thermal" icon={<Printer size={20} />} full variant="secondary" onClick={() => open('thermal')} data-testid="return-slip-80" />
        <BiButton text="ret.slip.a4" icon={<FileText size={20} />} full variant="secondary" onClick={() => open('a4')} data-testid="return-slip-a4" />
        <WaShare kind="return" id={id} className="col-span-2" />
      </div>
    )
  }
  const btn = 'tap flex h-8 items-center gap-1 rounded-full border border-line bg-surface px-2.5 text-xs font-bold text-ink'
  return (
    <span className="flex flex-wrap items-center gap-1.5" data-testid="return-slip">
      <span className={`flex items-center gap-1 text-muted ${ur ? cls('sm') : 'text-xs font-bold'}`}><Printer size={14} />{pick('ret.slip.t')}</span>
      <button type="button" onClick={() => open('thermal')} className={btn} data-testid="return-slip-80"><span dir="ltr">80 mm</span></button>
      <button type="button" onClick={() => open('a4')} className={btn} data-testid="return-slip-a4"><span dir="ltr">A4</span></button>
      <WaShare kind="return" id={id} look="row" />
    </span>
  )
}
