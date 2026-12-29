/** API shapes (mirror backend schemas). Money arrives as strings ("1500.00"). */

export type UUID = string
export type Money = string

export type PartyKind = 'customer' | 'supplier' | 'shop' | 'technician' | 'staff'
export interface Party {
  id: UUID
  name: string
  name_ur: string | null
  phone: string | null
  alt_phone: string | null
  whatsapp: string | null
  cnic: string | null
  address: string | null
  city: string | null
  photo_path: string | null
  kinds: PartyKind[]
  /** ADR-202: the shop's own words for this person, beside the kinds (a label only) */
  tags?: string[]
  notes: string | null
  /** null: a dealer, for a login the owner closed dealers' balances for (ADR-146) */
  balance: Money | null
  is_active: boolean
  /** owner addendum 5: a dealer gets the wholesale price of items */
  wholesale?: boolean
  /** ADR-193: the most udhaar this person may owe; null = no limit */
  credit_limit?: Money | null
  created_at: string
}

export interface Brand {
  id: UUID
  name: string
  name_ur: string | null
  is_global: boolean
  model_count: number
}
/** laptop: owner 2026-11-18 (ADR-108), only for a shop with the `laptops` module */
export type DeviceCategory = 'phone' | 'tablet' | 'watch' | 'laptop'
export interface Model {
  id: UUID
  brand_id: UUID
  name: string
  name_ur: string | null
  reference_price: Money | null
  is_feature_phone: boolean
  is_global: boolean
}
export interface Storage {
  id: UUID
  name: string
  name_ur: string | null
  gigabytes: number
  is_global: boolean
}
export interface Colour {
  id: UUID
  name: string
  name_ur: string | null
  hex: string | null
  is_global: boolean
}

export type DeviceCondition = 'box_pack' | 'open_box' | 'used' | 'patched'
export type PtaStatus = 'pta_approved' | 'non_pta' | 'jv' | 'cpid' | 'unknown'
export type DeviceStatus = 'in_stock' | 'on_loan' | 'with_customer_for_approval' | 'sold' | 'in_repair' | 'faulty' | 'returned_to_supplier' | 'transferred' | 'used_for_parts'
export type VerificationStatus = 'not_required' | 'pending' | 'clear' | 'flagged'

export interface AccessoryItem {
  id?: UUID
  kind: 'box' | 'charger' | 'cable' | 'earphones' | 'airpods' | 'stylus' | 'keyboard' | 'strap' | 'other'
  label?: string | null
  came_with: boolean
  condition?: string | null
  pending_from: 'none' | 'vendor' | 'shop'
  expected_at?: string | null
  delivered_at?: string | null
  given_at_sale?: boolean | null
  promised_to_customer_at?: string | null
  notes?: string | null
}

export interface Device {
  barcode?: string | null
  barcode_type?: string | null
  manufacturer_code?: string | null
  id: UUID
  imei1: string
  imei2: string | null
  serial: string | null
  category?: DeviceCategory
  /** tablet / watch: takes a SIM */
  cellular?: boolean | null
  /** watch case size */
  size_mm?: number | null
  /** owner addendum 6: grade, RAM, who gives the warranty, spec sheet, lock checks */
  grade?: string | null
  ram_gb?: number | null
  warranty_by?: 'shop' | 'supplier' | 'brand' | null
  specs?: Record<string, string | number | boolean | string[]> | null
  lock_checks?: Record<string, 'cleared' | 'not_cleared' | 'na'> | null
  lock_checked_at?: string | null
  lock_ok?: boolean
  faults?: string[] | null
  /** ADR-085: bought locked (iCloud / Google FRP) */
  lock_type?: 'icloud' | 'google' | 'other' | null
  battery_health?: number | null
  region_code?: string | null
  battery_cycles?: number | null
  source_party_id?: string | null
  source_party_name?: string | null
  location?: string | null
  reserved_party_id?: string | null
  reserved_party_name?: string | null
  reserved_until?: string | null
  reserved_note?: string | null
  sim_type?: string | null
  sim_lock?: 'unlocked' | 'locked' | null
  sim_lock_carrier?: string | null
  brand_id: UUID
  brand_name: string
  model_id: UUID
  model_name: string
  storage_id: UUID | null
  storage_name: string | null
  colour_id: UUID | null
  colour_name: string | null
  condition: DeviceCondition
  pta_status: PtaStatus
  pta_tax_paid?: boolean | null
  sim_time_months: number | null
  warranty_months: number
  warranty_start: string | null
  patch_details: string | null
  notes: string | null
  photos: string[]
  status: DeviceStatus
  current_party_id: UUID | null
  current_party_name: string | null
  verification_status: VerificationStatus
  cost_price: Money | null
  asking_price: Money | null
  cycle_no: number
  first_seen_at: string
  last_event_at: string
  event_count: number
  imei_luhn_ok: boolean
}
export interface DeviceDetail extends Device {
  accessories: AccessoryItem[]
  recent_events: DeviceEvent[]
}
export interface DeviceEvent {
  id: UUID
  seq: number
  type: string
  status_after: DeviceStatus
  party_id: UUID | null
  party_name: string | null
  amount: Money | null
  document_type: string | null
  document_id: UUID | null
  data: Record<string, unknown> | null
  user_name: string | null
  at: string
}
export interface ImeiLookup {
  found: boolean
  device: Device | null
  seen_before: boolean
  times_bought: number
  luhn_ok: boolean
}

export interface Verification {
  id: UUID
  device_id: UUID
  cycle_no: number
  seller_party_id: UUID | null
  cnic_no: string | null
  cnic_front_path: string | null
  cnic_back_path: string | null
  seller_photo_path: string | null
  thumb_path?: string | null
  device_photos: string[]
  egadget_result: 'clear' | 'flagged' | 'not_checked'
  egadget_ref: string | null
  egadget_screenshot_path: string | null
  pta_checked: boolean
  pta_result: PtaStatus | null
  declaration_signed: boolean
  declaration_path: string | null
  physical_notes: string | null
  result: 'pending' | 'clear' | 'flagged'
  missing: string[]
  override_reason: string | null
}

export interface CashAccount {
  id: UUID
  kind: 'cash' | 'bank' | 'easypaisa' | 'jazzcash' | 'cheque' | 'remittance'
  name: string
  name_ur: string | null
  is_default: boolean
  /** the account / wallet number, when the shop wrote one */
  account_no?: string | null
  opening_balance?: Money
  balance: Money
}

export interface StatementRow {
  entry_id: UUID
  group_id: UUID
  at: string
  document_type: string
  document_id: UUID | null
  memo: string | null
  debit: Money
  credit: Money
  balance: Money
  reversed: boolean
  /** ADR-210: what the line was, in facts (bill, paid, returned, cut…); the words are `pkh.say.*` */
  say?: { what: string; item: string | null; ref: string | null } | null
}
export interface Statement {
  party_id: UUID
  opening_balance: Money
  closing_balance: Money
  rows: StatementRow[]
}

export interface PurchaseLine {
  id: UUID
  line_no: number
  kind: 'device' | 'misc'
  device_id: UUID | null
  accessory_id?: UUID | null
  imei1: string | null
  device_label: string | null
  description: string | null
  qty: number
  unit_cost: Money
  discount_share: Money
  net_cost: Money
  returned_at: string | null
  pack_unit?: string | null
  pack_qty?: number | null
  extra_cost_share?: Money
  batch_ref?: string | null
}
export interface Purchase {
  id: UUID
  no: string
  exchange_id?: UUID | null
  pay_parts?: { account_id: UUID; amount: Money; name: string; name_ur: string | null; kind: string }[]
  created_by_name: string | null
  kind: 'supplier' | 'walk_in' | 'shop' | 'trade_in'
  party_id: UUID
  party_name: string | null
  date: string
  purchased_at: string | null
  subtotal: Money
  discount: Money
  total: Money
  paid: Money
  returned_total: Money
  balance_due: Money
  status: 'posted' | 'voided'
  created_at: string
  lines: PurchaseLine[]
}

export interface InvoiceLine {
  id: UUID
  line_no: number
  kind: 'device' | 'misc'
  device_id: UUID | null
  imei1: string | null
  device_label: string | null
  description: string | null
  qty: number
  unit_price: Money
  discount_share: Money
  tax_share: Money
  line_total: Money
  cost: Money | null
  profit: Money | null
  warranty_days: number
  accessories_given: string[]
  accessories_pending: { kind: string; label?: string | null; promised_at?: string | null }[]
  returned_at: string | null
}
export interface PaymentDetail {
  method: 'online' | 'cheque' | 'remittance'
  amount: Money
  bank: string | null
  reference: string | null
  cheque_date: string | null
  sender_name: string | null
  country: string | null
  currency: string | null
  foreign_amount: Money | null
  rate: Money | null
  service: string | null
}
export interface Invoice {
  id: UUID
  no: string
  exchange_id?: UUID | null
  payment?: PaymentDetail | null
  pay_parts?: { account_id: UUID; amount: Money; name: string; name_ur: string | null; kind: string }[]
  created_by_name: string | null
  party_id: UUID | null
  party_name: string | null
  party_balance_after: Money | null
  date: string
  subtotal: Money
  discount: Money
  tax_rate: Money
  tax_inclusive: boolean
  tax_amount: Money
  total: Money
  paid: Money
  returned_total: Money
  /** ADR-209: paid moved here from a returned bill / from here to another bill */
  moved_in?: { invoice_id: UUID; no: string; amount: Money; at: string }[] | null
  moved_out?: { invoice_id: UUID; no: string; amount: Money; at: string }[] | null
  balance_due: Money
  cost_total: Money | null
  profit: Money | null
  status: 'open' | 'partially_paid' | 'paid' | 'returned' | 'void'
  loan_id: UUID | null
  created_at: string
  lines: InvoiceLine[]
}

export interface Payment {
  id: UUID
  no: string
  party_id: UUID
  party_name: string | null
  party_balance_after: Money | null
  direction: 'in' | 'out'
  purpose?: 'bill' | 'lending'
  amount: Money
  method: string
  reference: string | null
  payment?: { bank?: string | null } | null
  date: string
  allocations: { document_type: string; document_id: UUID; document_no: string | null; amount: Money }[]
  unallocated: Money
  status: string
  created_at: string
}

export interface Loan {
  id: UUID
  device_id: UUID
  imei1: string | null
  device_label: string | null
  party_id: UUID
  party_name: string | null
  out_at: string
  expected_back_at: string | null
  overdue: boolean
  status: 'out' | 'returned' | 'sold' | 'cancelled'
  settled_at: string | null
  invoice_id: UUID | null
  notes: string | null
}

export interface ReturnDoc {
  id: UUID
  status?: string | null
  no: string
  kind: 'sale' | 'purchase'
  document_no: string
  party_name: string | null
  party_balance_after: Money | null
  date: string
  amount: Money
  settlement: 'refund' | 'credit' | 'income'
  refund_amount: Money
  kept_amount: Money
  created_at: string
}

export interface NotificationSettings {
  owner_whatsapp: string | null
  owner_email: string | null
  owner_on_sale_whatsapp: boolean
  owner_on_sale_email: boolean
  owner_on_purchase_whatsapp: boolean
  owner_on_purchase_email: boolean
  customer_on_sale_whatsapp: boolean
  customer_on_sale_email: boolean
  seller_on_purchase_whatsapp: boolean
  seller_on_purchase_email: boolean
  customer_on_payment_whatsapp: boolean
  owner_daily_report_whatsapp: boolean
  owner_daily_report_email: boolean
  daily_report_time: string
  customer_reminder_whatsapp: boolean
  reminder_after_days: number
  reminder_time: string
  language: 'en' | 'ur' | null
}
export interface Message {
  id: UUID
  channel: 'whatsapp' | 'email'
  audience: 'owner' | 'customer'
  recipient: string
  lang: string
  subject: string | null
  body: string
  link: string | null
  event_type: string
  status: string
  error?: string | null
  created_at: string
}

// ---- counter reports (GET /reports/day, /reports/stock-summary) --------------------------------
export type PaidHow = 'cash' | 'bank' | 'easypaisa' | 'jazzcash' | 'udhaar' | 'part'
export interface DayItem {
  invoice_id: UUID
  invoice_no: string
  name: string
  kind: 'device' | 'misc'
  qty: number
  amount: Money
  party_name: string | null
  how: PaidHow
  sold_by: string | null
  returned: boolean
}
export interface DayReport {
  date: string
  sales_count: number
  phones_sold: number
  sales_total: Money
  received: Record<'cash' | 'bank' | 'easypaisa' | 'jazzcash', Money>
  udhaar_given: Money
  udhaar_received: Money
  money_in: Money
  money_out: Money
  cash_net: Money
  came_in: Record<'sales' | 'udhaar_back' | 'repairs' | 'other', Money>
  went_out: Record<'stock' | 'returns' | 'expenses' | 'paid_out' | 'other', Money>
  returns_refunded: Money
  returns_kept: Money
  expenses: Money
  profit: Money | null
  items: DayItem[]
}
export interface StockGroup {
  name: string
  count: number
  value: Money
}
export interface StockSummary {
  basis: 'cost' | 'asking'
  count: number
  value: Money
  brands: (StockGroup & { brand_id: UUID; models: (StockGroup & { model_id: UUID })[] })[]
  /** ADR-131: per type of device, and the accessories by their kind (an older server sends neither) */
  kinds?: { key: string; count: number; value: Money; brands: number; models: number }[]
  items?: { items: number; pieces: number; value: Money; low: number; out: number; kinds: { key: string; items: number; pieces: number; value: Money }[] }
}
