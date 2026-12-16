/** Repair money (ADR-181): who may see it, and taking or giving it with the live payment form. */

import { ErrorText, Loading, Sheet } from '@/components/ui'
import PaymentForm, { type Allocation } from '@/features/payments/PaymentForm'
import { useAuth, useCan, useLocked } from '@/lib/auth'
import { useGet, useInvalidate } from '@/lib/queries'
import type { Party } from '@/lib/types'

/** what has to be read again after repair money moved */
const AFTER = ['repairs', 'repair', 'repair-labs', 'repair-lab', 'parties', 'party', 'balances', 'dashboard', 'payments', 'accounts'] as const

/** may this login see the len-den of repairs, and its statistics? The PIN lock shows the tab masked. */
export function useRepairRights() {
  const role = useAuth((s) => s.me?.user.role)
  const ledger = useCan('view_ledger'), ledgerLocked = useLocked('view_ledger')
  const reports = useCan('reports_all'), reportsLocked = useLocked('reports_all')
  const counter = role !== 'technician'
  return { role, manager: role === 'owner' || role === 'manager', money: counter && ledger, moneyLocked: counter && ledgerLocked, stats: reports, statsLocked: reportsLocked }
}

export interface Pay { partyId: string; direction: 'in' | 'out'; amount: number; allocation?: Allocation }

/** the live payment form with the person and the repair filled in */
export function PaySheet({ what, onClose }: { what: Pay | null; onClose: () => void }) {
  const inv = useInvalidate()
  const { data: party, error } = useGet<Party>(['party', what?.partyId], what ? `/api/v1/parties/${what.partyId}` : null)
  return (
    <Sheet open={!!what} onClose={onClose} title={what?.direction === 'out' ? 'rhub.payLab' : 'rhub.take'}>
      {error ? <ErrorText error={error} /> : !what || !party ? <Loading /> : (
        <PaymentForm key={`${what.partyId}-${what.allocation?.document_id ?? ''}`} party={party} direction={what.direction} allocation={what.allocation} amount={what.amount || undefined} noAllocation={!what.allocation} onDone={() => { onClose(); void inv(...AFTER) }} />
      )}
    </Sheet>
  )
}
