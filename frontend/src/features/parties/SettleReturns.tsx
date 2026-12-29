/** ADR-209: what a return left on the person's khata (paid on the bill that came back, neither
 *  handed over nor kept as a cut) can pay their other open bills — shown right after the return.
 *  The figure is the server's (`settle.in.from_returns`); the button is the live "Adjust against
 *  bills" (`/payments/settle`), which moves the bills' paid and never the khata balance. */

import { Scale } from 'lucide-react'
import { useState } from 'react'
import { BiButton, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText } from '@/components/ui'
import { post } from '@/lib/api'
import { withCur } from '@/lib/format'
import { useGet, useInvalidate } from '@/lib/queries'

interface Side { amount: string; from_returns?: string }
const n = (v: string | number) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })

export default function SettleReturns({ partyId }: { partyId: string }) {
  const { pick } = useLang()
  const { data } = useGet<{ settle: { in: Side } }>(['party-lending', partyId], `/api/v1/payments/lending/${partyId}`)
  const inv = useInvalidate()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  const [done, setDone] = useState<string | null>(null)
  if (done) return <span className="text-center font-bold text-in" data-testid="return-settled">{done}</span>
  const amount = Number(data?.settle.in.from_returns ?? 0)
  if (!amount) return null

  async function settle() {
    setBusy(true)
    setErr(null)
    try {
      const r = await post<{ total: string }>(`/api/v1/payments/settle/${partyId}`, {})
      setDone(pick('lending.settled').replace('{{amount}}', withCur(n(r.total))))
      await inv()
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-khata px-4 py-3 text-khata-fg" data-testid="return-settle">
      <span className="flex items-center gap-1 [&_button]:text-current"><BiLabel text="lending.settleTitle" size="md" bold tone="text-current" /><Help term="lending.settleReturn" size="sm" /></span>
      <span className="text-sm font-semibold">{pick('lending.settleReturn').replace('{{amount}}', withCur(n(amount)))}</span>
      <ErrorText error={err} />
      <BiButton text="lending.settle" icon={<Scale size={20} />} variant="secondary" full loading={busy} onClick={settle} data-testid="return-settle-btn" />
    </div>
  )
}
