/** Cash & bank, day by day (shopkeepers 2026-12-17, ADR-188): the shapes of `/cash-days` and the
 *  small helpers its screens share. Every figure is the server's. */

import { Banknote, Landmark, Smartphone, Wallet, type LucideIcon } from 'lucide-react'
import type { ChipTone } from '@/lib/actions'
import { withCur } from '@/lib/format'

export interface Figures { opening: string; cash_in: string; cash_out: string; expected: string; counted: string | null; difference: string | null }
export interface AccountDay extends Figures { account_id: string; name: string; name_ur: string | null; kind: string; countable: boolean; notebook: boolean; changed: boolean; close_id: string | null; notes: string | null; closed_by: string | null; closed_at: string | null }
export type DayStatus = 'closed' | 'part' | 'open' | 'notebook'
export interface DayRow extends Figures { date: string; status: DayStatus; changed: boolean; accounts: AccountDay[] }
export interface AccountSpan { account_id: string; name: string; name_ur: string | null; kind: string; is_default: boolean; countable: boolean; opening: string; cash_in: string; cash_out: string; closing: string; last_count: string | null; last_count_date: string | null }
export interface Days { date_from: string; date_to: string; started: string; totals: Pick<Figures, 'opening' | 'cash_in' | 'cash_out' | 'expected'>; days_closed: number; days_open: number; came_in: Record<string, string>; went_out: Record<string, string>; accounts: AccountSpan[]; notebook: { days: number; cash_in: string; cash_out: string }; days: DayRow[] }
export interface Entry { entry_id: string; group_id: string; at: string; account_id: string; account: string; account_ur: string; document_type: string; document_id: string | null; text: string | null; reason: string; cash_in: string; cash_out: string; undone: boolean }
export interface NoteLine { account_id: string; dir: 'in' | 'out'; text: string; amount: string }
export interface DayFull { day: DayRow; came_in: Record<string, string>; went_out: Record<string, string>; entries: Entry[]; lines: NoteLine[]; previous: Record<string, string> }

export const num = (v: string | number | null | undefined) => Number(v ?? 0)
export const rs = (v: string | number | null | undefined) => withCur(Math.round(Math.abs(num(v))).toLocaleString('en-US'))
export const signed = (v: string | number | null | undefined) => `${Math.round(num(v)) < 0 ? '−' : ''}${rs(v)}`

export const KIND_ICON: Record<string, LucideIcon> = { cash: Banknote, bank: Landmark, easypaisa: Smartphone, jazzcash: Smartphone, cheque: Wallet, remittance: Wallet }
export const STATUS_TONE: Record<DayStatus, ChipTone> = { closed: 'ok', part: 'warn', open: 'warn', notebook: 'info' }

/** the page an entry came from */
export const docLink = (type: string, id: string | null) => (!id ? null : type === 'invoice' ? `/sales/${id}` : type === 'purchase' ? `/purchases/${id}` : type === 'repair' ? `/repairs/${id}` : type === 'expense' ? '/expenses' : null)

/** the day `by` days after `iso` */
export function shiftDay(iso: string, by: number): string {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + by)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

