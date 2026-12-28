/** The page of a software-fee payment, to print as an A4 page or an 80 mm slip (owner
 *  2026-12-02): the receipt of an approved one, the unpaid invoice of one waiting, a cancelled one
 *  marked so (ADR-205), in the reader's language. The page is the server's (`plan/receipt.py`); `admin` opens it from the provider's
 *  side, for any shop's approved payment — also one he recorded himself. */

import { Printer } from 'lucide-react'
import { useLang } from './Bilingual'
import { openPrintable } from '@/lib/files'

export default function FeeReceipt({ id, no, admin = false }: { id: string; no?: string | null; admin?: boolean }) {
  const { pick, ur, roman } = useLang()
  const base = admin ? `/api/v1/admin/fee-payments/${id}/receipt` : `/api/v1/plan/receipts/${id}`
  const open = (format: 'a4' | 'thermal') => void openPrintable(`${base}?format=${format}&lang=${ur ? 'ur' : roman ? 'roman' : 'en'}`)
  const btn = 'tap flex h-8 items-center gap-1 rounded-full border border-line bg-surface px-2.5 text-xs font-bold text-ink'
  return (
    <span className="flex flex-wrap items-center gap-1.5" data-testid="fee-receipt">
      <span className="flex items-center gap-1 text-xs font-bold text-muted"><Printer size={14} />{no ? <span className="num" dir="ltr">{no}</span> : pick('fees.receipt')}</span>
      <button type="button" onClick={() => open('a4')} className={btn} data-testid="fee-receipt-a4"><span dir="ltr">A4</span></button>
      <button type="button" onClick={() => open('thermal')} className={btn} data-testid="fee-receipt-80"><span dir="ltr">80 mm</span></button>
    </span>
  )
}
