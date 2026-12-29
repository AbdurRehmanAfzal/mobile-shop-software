/** Counted items: the stock list with filters (owner addendum 5, docs/24 §C), low stock, the
 *  pending-accessories tracker, "New item" (ItemForm) and the way into each item's page. */

import i18next from 'i18next'
import { BarChart3, Plus, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BiButton, BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { kindLabel } from '@/components/ItemKinds'
import ListView, { type Col } from '@/components/ListView'
import { BtnText, Chip, Empty, fmtDate, List, Loading, MoneyText, PageHeader, Row, SearchBox, Sheet } from '@/components/ui'
import RowActions from '@/components/RowActions'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { useScan } from '@/lib/scanner'
import ItemForm from './ItemForm'
import ItemList from './itemTable'
import { KindTabs } from '@/features/stock/StockCards'
import { useTrade } from '@/lib/modules'
import { gradeLabel, type Item, type ItemOptions } from './types'

// each tab means something different: the "?" beside the tabs explains the open one (docs/33)
const TABS = [
  { value: 'stock' as const, text: 'acc.qty', help: 'items.tabs.stock' },
  { value: 'low' as const, text: 'acc.low', help: 'items.tabs.low' },
  { value: 'pending' as const, text: 'acc.pending', help: 'items.tabs.pending' },
]

interface Pending { item_id: string; device_label: string; imei1: string; kind: string; pending_from: 'vendor' | 'shop'; expected_at: string | null; promised_to_customer_at: string | null; party_name: string | null; party_phone: string | null; overdue: boolean }

export default function AccessoriesPage() {
  const { pick, ur, cls } = useLang()
  const trade = useTrade() // ADR-123: for a shop without phones this screen is "Stock"
  const nav = useNavigate()
  const canCost = useAuth((s) => s.me?.user.role === 'owner' || s.me?.user.role === 'manager')
  const [params] = useSearchParams()
  // the home screen's stock alert opens the low-stock tab straight away
  const [tab, setTab] = useState<'stock' | 'low' | 'pending'>(params.get('tab') === 'low' ? 'low' : 'stock')
  const [q, setQ] = useState(params.get('q') ?? '')
  const [filters, setFilters] = useState(false)
  const [brand, setBrand] = useState('')
  const [grade, setGrade] = useState('')
  const [sub, setSub] = useState('')
  const [out, setOut] = useState(params.get('out') === '1')
  // the stock screen's Spare parts / Other tabs open this list with that category (ADR-059)
  const [category, setCategory] = useState(params.get('category') ?? '')
  const qs = new URLSearchParams()
  if (tab === 'low') qs.set('low_only', 'true')
  if (q.trim()) qs.set('q', q.trim())
  if (brand) qs.set('brand', brand)
  if (grade) qs.set('grade', grade)
  if (sub) qs.set('subcategory', sub)
  if (out) qs.set('out_only', 'true')
  if (category) qs.set('category', category)
  const { data, isLoading } = useGet<Item[]>(['accessories', tab, qs.toString()], tab === 'pending' ? null : `/api/v1/accessories?${qs}`)
  const { data: opts } = useGet<ItemOptions>(['item-options'], '/api/v1/accessories/options')
  const { data: pending } = useGet<Pending[]>(['acc-pending'], tab === 'pending' ? '/api/v1/accessories/pending' : null)
  const [adding, setAdding] = useState(false)
  const deliver = useDocMutation<{ id: string }, unknown>('POST', (i) => `/api/v1/accessories/pending/${i.id}/deliver`, () => ({}))
  const inv = useInvalidate()
  const exists = (k: string) => i18next.exists(k)
  // a scanned code on this screen: filter the list by it
  useScan((code) => setQ(code))
  const chip = (on: boolean) => `tap h-9 shrink-0 rounded-full border-2 px-3 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-[12px]'}`
  const active = !!brand || !!grade || !!sub || out
  // the sub-categories of the kind being looked at (all of them while no kind is picked)
  const subs = [...new Set((opts?.subcategories ?? []).filter((x) => !category || x.category === category).map((x) => x.name))]
  // the pending tab as a table: the same "mark delivered" button as its card
  const deliverBtn = (p: Pending) => <BiButton text="acc.markDelivered" size="sm" variant="secondary" onClick={() => deliver.mutate({ id: p.item_id })} />
  const pendCols: Col<Pending>[] = [
    { key: 'item', label: 'lv.c.item', get: (p) => `${pick(`stock.acc.${p.kind}`)} · ${p.device_label}` },
    { key: 'status', label: 'lv.c.status', get: (p) => pick(p.pending_from === 'vendor' ? 'acc.fromVendor' : 'acc.toCustomer'), cell: (p) => <span className="inline-flex flex-wrap gap-1"><Chip text={p.pending_from === 'vendor' ? 'acc.fromVendor' : 'acc.toCustomer'} tone={p.pending_from === 'vendor' ? 'warn' : 'bad'} />{p.overdue ? <Chip text="repair.overdue" tone="bad" /> : null}</span> },
    { key: 'promised', label: 'lv.c.promised', get: (p) => p.promised_to_customer_at ?? p.expected_at, date: true },
    { key: 'person', label: 'lv.c.person', get: (p) => p.party_name },
    { key: 'phone', label: 'lv.c.phone', get: (p) => p.party_phone, ltr: true },
    { key: 'imei', label: 'lv.c.imei', get: (p) => p.imei1, ltr: true, off: true },
  ]

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title={trade.devices ? 'acc.title' : 'goods.stockTitle'} help={<Help term="items.page" />} right={<button type="button" aria-label={pick('acc.new')} onClick={() => setAdding(true)} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1 bg-add-fill text-white"><Plus size={20} /><BtnText k={'acc.new'} /></button>} />
      {/* ADR-121: from the items to the phones, tablets, watches and laptops, and back */}
      <KindTabs value="items" onChange={(k) => nav(k ? `/stock?category=${k}` : '/stock')} />
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1"><BiSegmented value={tab} onChange={setTab} options={TABS} /></div>
        <Help term={TABS.find((x) => x.value === tab)!.help} size="sm" />
      </div>
      {tab !== 'pending' ? (
        <>
          <div className="flex items-center gap-1"><div className="min-w-0 flex-1"><SearchBox value={q} onChange={setQ} placeholder="items.search" scan /></div><Help term="common.search" size="sm" /></div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" aria-pressed={filters} onClick={() => setFilters(!filters)} className={`${chip(filters || active)} inline-flex items-center gap-1`}><SlidersHorizontal size={14} /> {pick('acc.filters')}</button>
            <Help term="items.filters" size="sm" />
            {canCost ? <button type="button" onClick={() => nav('/accessories/reports')} className={`${chip(false)} inline-flex items-center gap-1`} data-testid="item-reports"><BarChart3 size={14} /> {pick('acc.reports')}</button> : null}
            {canCost ? <Help term="items.reportsLink" size="sm" /> : null}
            {brand ? <span className={chip(true)}>{brand}</span> : null}
            {grade ? <span className={chip(true)}>{gradeLabel(pick, grade, exists)}</span> : null}
            {sub ? <button type="button" onClick={() => setSub('')} className={chip(true)} data-testid="acc-sub">{sub} ×</button> : null}
            {out ? <span className={chip(true)}>{pick('acc.outOfStock')}</span> : null}
            {category ? <button type="button" onClick={() => setCategory('')} className={chip(true)} data-testid="acc-category">{kindLabel(pick, category)} ×</button> : null}
          </div>
          {filters ? (
            <div className="card flex flex-col gap-2" data-testid="item-filters">
              <span className="flex items-center gap-1"><BiLabel text="acc.brand" size="sm" tone="text-muted" bold /><Help term="items.brand" size="sm" /></span>
              <div className="pills flex flex-wrap gap-1.5">
                <button type="button" aria-pressed={!brand} onClick={() => setBrand('')} className={chip(!brand)}>{pick('acc.allBrands')}</button>
                {(opts?.brands ?? []).map((b) => <button key={b} type="button" aria-pressed={brand === b} onClick={() => setBrand(brand === b ? '' : b)} className={chip(brand === b)}>{b}</button>)}
              </div>
              {subs.length ? (
                <>
                  <span className="flex items-center gap-1"><BiLabel text="acc.subcategory" size="sm" tone="text-muted" bold /><Help term="items.subcategory" size="sm" /></span>
                  <div className="pills flex flex-wrap gap-1.5" data-testid="item-filter-subs">
                    <button type="button" aria-pressed={!sub} onClick={() => setSub('')} className={chip(!sub)}>{pick('acc.allSubs')}</button>
                    {subs.map((x) => <button key={x} type="button" aria-pressed={sub === x} onClick={() => setSub(sub === x ? '' : x)} className={chip(sub === x)}>{x}</button>)}
                  </div>
                </>
              ) : null}
              <span className="flex items-center gap-1"><BiLabel text="acc.grade" size="sm" tone="text-muted" bold /><Help term="items.grade" size="sm" /></span>
              <div className="pills flex flex-wrap gap-1.5">
                <button type="button" aria-pressed={!grade} onClick={() => setGrade('')} className={chip(!grade)}>{pick('acc.allGrades')}</button>
                {(opts?.grades ?? []).filter((g) => g !== 'unspecified').map((g) => <button key={g} type="button" aria-pressed={grade === g} onClick={() => setGrade(grade === g ? '' : g)} className={chip(grade === g)}>{gradeLabel(pick, g, exists)}</button>)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" aria-pressed={out} onClick={() => setOut(!out)} className={chip(out)}>{pick('acc.outOfStock')}</button>
                <Help term="items.outOfStock" size="sm" />
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      {tab === 'pending' ? (
        !pending?.length ? <Empty text="acc.none" /> : (
          <ListView id="acc-pending" rows={pending} cols={pendCols} rowKey={(p) => p.item_id} actions={deliverBtn}>
          {(rows) => (
          <List>
            {rows.map((p) => (
              <div key={p.item_id} className="flex items-center gap-3 px-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{pick(`stock.acc.${p.kind}`)} · {p.device_label}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <Chip text={p.pending_from === 'vendor' ? 'acc.fromVendor' : 'acc.toCustomer'} tone={p.pending_from === 'vendor' ? 'warn' : 'bad'} />
                    {p.party_name ? <span>{p.party_name} <span dir="ltr">{p.party_phone}</span></span> : null}
                    <span dir="ltr">{fmtDate(p.promised_to_customer_at ?? p.expected_at)}</span>
                    {p.overdue ? <Chip text="repair.overdue" tone="bad" /> : null}
                  </div>
                </div>
                {deliverBtn(p)}
              </div>
            ))}
          </List>
          )}
          </ListView>
        )
      ) : isLoading ? <Loading /> : !data?.length ? <Empty text="acc.none" /> : (
        <ItemList rows={data}>
        {(sorted) => (
        <List>
          {sorted.map((a) => (
            <div key={a.id} className="flex items-center">
            <div className="min-w-0 flex-1">
            <Row
              title={<span className="flex flex-wrap items-center gap-1.5">{ur && a.name_ur ? a.name_ur : a.name}{a.variant ? <span className="rounded-md bg-emerald-tint px-1.5 py-0.5 text-[11px] font-bold text-emerald-deep" data-testid="item-variant">{a.variant}</span> : null}{a.grade && a.grade !== 'unspecified' ? <span className="rounded-md bg-ground px-1.5 py-0.5 text-[11px] font-bold text-muted">{gradeLabel(pick, a.grade, exists)}</span> : null}</span>}
              sub={<span className="flex flex-wrap items-center gap-1.5"><span dir="ltr">{a.sku}</span> · {kindLabel(pick, a.category)}{a.brand ? ` · ${a.brand}` : ''}{a.color && a.color !== a.variant ? ` · ${a.color}` : ''}{a.compatible ? ` · ${a.compatible}` : ''}{a.location ? <span className="rounded-md border border-line px-1 text-[11px]">{a.location}</span> : null} {a.low_stock ? <Chip text={a.qty <= 0 ? 'acc.outOfStock' : 'acc.low'} tone="bad" /> : null}</span>}
              right={<div className="flex flex-col items-end"><span className={`num text-lg ${a.qty < 0 ? 'text-payable' : ''}`} dir="ltr">{a.qty}</span><MoneyText value={a.price} tone="muted" size="sm" /></div>}
              onClick={() => nav(`/accessories/${a.id}`)}
            />
            </div>
            {/* ADR-090: edit / delete from the row */}
            <RowActions editTo={`/accessories/${a.id}?edit=1`} warn="accessory" name={ur && a.name_ur ? a.name_ur : a.name} canDelete={canCost} onDelete={async () => { await api('DELETE', `/api/v1/accessories/${a.id}`); await inv('accessories') }} />
            </div>
          ))}
        </List>
        )}
        </ItemList>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="acc.new" wide>
        {adding ? <ItemForm onDone={async (it, all) => { setAdding(false); await inv('accessories', 'item-options'); if (all && all.length > 1) setQ(it.name); else nav(`/accessories/${it.id}`) }} /> : null}
      </Sheet>
    </div>
  )
}
