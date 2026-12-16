/** Which of the four stages a repair is in: taken in, being fixed, ready, given back. */

import { Laptop, Smartphone, Tablet, Watch, type LucideIcon } from 'lucide-react'
import { useLang } from '@/components/Bilingual'

/** the picture of the kind of unit */
export const TYPE_ICON: Record<string, LucideIcon> = { phone: Smartphone, tablet: Tablet, watch: Watch, laptop: Laptop }

export const STAGES = ['take', 'fix', 'ready', 'given'] as const
/** which of the four stages a backend status belongs to */
export const stageOf = (s: string) =>
  s === 'received' || s === 'diagnosed' ? 0 : s === 'in_progress' || s === 'waiting_parts' ? 1 : s === 'repaired' || s === 'unclaimed' ? 2 : 3

export function StageChip({ status, overdue }: { status: string; overdue?: boolean }) {
  const { pick, ur, cls } = useLang()
  const st = stageOf(status)
  const tone = st === 2 ? 'bg-sell text-sell-fg' : st === 3 ? 'bg-ground text-muted border border-line' : overdue ? 'bg-expense text-expense-fg' : 'bg-repair text-repair-fg'
  return <span className={`rounded-full px-2.5 py-0.5 font-bold ${tone} ${ur ? cls('sm') : 'text-xs'}`}>{status === 'cancelled' ? pick('sale.status.void') : status === 'returned_unrepaired' ? pick('counter.cantFix') : pick(`counter.rStage.${STAGES[st]}`)}</span>
}
