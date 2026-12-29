/** ADR-209: paid moved between this bill and another of the same person by "Adjust against bills"
 *  (what a return left on a bill). Each move is said in words on the bill; Undo puts both bills'
 *  paid back as it was (`/payments/moved/{id}/undo`) — no money moves either way. */

import { Undo2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { BiButton, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText } from '@/components/ui'
import { withCur } from '@/lib/format'
import { useDocMutation } from '@/lib/queries'

export interface BillMove { invoice_id: string; no: string; amount: string; at: string }
const n = (v: string) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })

export default function BillMoves({ id, moved_in, moved_out }: { id: string; moved_in?: BillMove[] | null; moved_out?: BillMove[] | null }) {
  const { pick } = useLang()
  const nav = useNavigate()
  const undo = useDocMutation<Record<string, never>, { total: string }>('POST', () => `/api/v1/payments/moved/${id}/undo`)
  const rows = [...(moved_in ?? []).map((m) => ({ m, k: 'sale.moved.in' })), ...(moved_out ?? []).map((m) => ({ m, k: 'sale.moved.out' }))]
  if (!rows.length) return null
  return (
    <div className="card flex flex-col gap-2" data-testid="bill-moves">
      {rows.map(({ m, k }, i) => (
        <span key={i} className="flex items-start gap-1 text-sm font-semibold">
          <button type="button" className="text-start" onClick={() => nav(`/sales/${m.invoice_id}`)} data-testid="bill-move">
            {pick(k).replace('{{amount}}', withCur(n(m.amount))).replace('{{no}}', m.no)}
          </button>
          {i === 0 ? <Help term="sale.moved" size="sm" /> : null}
        </span>
      ))}
      <ErrorText error={undo.error} />
      <BiButton text="sale.moved.undo" icon={<Undo2 size={20} />} size="md" variant="secondary" loading={undo.isPending} onClick={() => undo.mutate({})} data-testid="bill-move-undo" />
    </div>
  )
}
