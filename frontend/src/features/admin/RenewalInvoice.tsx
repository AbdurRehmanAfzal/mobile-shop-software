/** The renewal invoice of one shop (owner 2026-12-20, ADR-197): what it pays to keep its package,
 *  for one month up to a year. ADR-201: the whole bill, only the fee of earlier periods still
 *  unpaid, or only the coming period. The page, the fee, the dates, the warning and the words are
 *  the server's (`plan/renewal_invoice.py`). */

import { FileText } from 'lucide-react'
import { useState } from 'react'
import { BiSegmented } from '@/components/Bilingual'
import ProviderDoc from './ProviderDoc'

type Months = '1' | '3' | '6' | '12'
type Part = 'all' | 'pending' | 'current'

export default function RenewalInvoice({ shopId }: { shopId: string }) {
  const [months, setMonths] = useState<Months>('1')
  const [part, setPart] = useState<Part>('all')
  return (
    <ProviderDoc base={`/api/v1/admin/shops/${shopId}/renewal-invoice`} name="renewal" title="rinv.title" hint="rinv.hint" note="rinv.note" help="admin.renewalInvoice" icon={<FileText size={18} />} extra={`&months=${months}&part=${part}`} file="renewal-invoice">
      <div data-testid="renewal-part"><BiSegmented<Part> value={part} onChange={setPart} options={[{ value: 'all', text: 'rinv.all' }, { value: 'pending', text: 'rinv.pending' }, { value: 'current', text: 'rinv.current' }]} /></div>
      {part !== 'pending' ? <div data-testid="renewal-months"><BiSegmented<Months> value={months} onChange={setMonths} options={[{ value: '1', text: 'rinv.m1' }, { value: '3', text: 'rinv.m3' }, { value: '6', text: 'rinv.m6' }, { value: '12', text: 'rinv.m12' }]} /></div> : null}
    </ProviderDoc>
  )
}
