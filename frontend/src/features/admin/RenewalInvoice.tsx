/** The renewal invoice of one shop (owner 2026-12-20, ADR-197): what it pays to keep its package,
 *  for one month or a year. The page, the fee and the words are the server's
 *  (`plan/renewal_invoice.py`). */

import { FileText } from 'lucide-react'
import { useState } from 'react'
import { BiSegmented } from '@/components/Bilingual'
import ProviderDoc from './ProviderDoc'

export default function RenewalInvoice({ shopId }: { shopId: string }) {
  const [months, setMonths] = useState<'1' | '12'>('1')
  return (
    <ProviderDoc base={`/api/v1/admin/shops/${shopId}/renewal-invoice`} name="renewal" title="rinv.title" hint="rinv.hint" note="rinv.note" help="admin.renewalInvoice" icon={<FileText size={18} />} extra={`&months=${months}`} file="renewal-invoice">
      <BiSegmented<'1' | '12'> value={months} onChange={setMonths} options={[{ value: '1', text: 'rinv.m1' }, { value: '12', text: 'rinv.m12' }]} />
    </ProviderDoc>
  )
}
