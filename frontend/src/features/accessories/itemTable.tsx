/** Counted items as a table (ADR-183): the same columns and buttons on the items' own screen and
 *  inside "All stock". Cost is there only when the server sent it. */

import i18next from 'i18next'
import { Barcode } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '@/components/Bilingual'
import { kindLabel } from '@/components/ItemKinds'
import LabelSheet from '@/components/LabelSheet'
import ListView, { amt, RowBtn, type Col } from '@/components/ListView'
import RowActions from '@/components/RowActions'
import { Chip } from '@/components/ui'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useInvalidate } from '@/lib/queries'
import { gradeLabel, type Item } from './types'

export default function ItemList({ rows, children, fixed }: { rows: Item[]; children?: ReactNode | ((rows: Item[]) => ReactNode); fixed?: boolean }) {
  const { pick, ur } = useLang()
  const nav = useNavigate()
  const inv = useInvalidate()
  const canDelete = useAuth((s) => s.me?.user.role === 'owner' || s.me?.user.role === 'manager')
  const [label, setLabel] = useState<string[]>([])
  const name = (a: Item) => (ur && a.name_ur ? a.name_ur : a.name)
  const cols: Col<Item>[] = [
    { key: 'name', label: 'lv.c.item', get: (a) => [name(a), a.variant].filter(Boolean).join(' · ') },
    { key: 'category', label: 'lv.c.kind', get: (a) => kindLabel(pick, a.category) },
    { key: 'brand', label: 'lv.c.brand', get: (a) => a.brand, auto: true },
    { key: 'sub', label: 'lv.c.subcategory', get: (a) => a.subcategory, auto: true },
    { key: 'qty', label: 'lv.c.pieces', get: (a) => a.qty, num: true, main: 0, cell: (a) => <span className={a.qty <= 0 ? 'text-payable' : ''}>{a.qty}</span> },
    { key: 'status', label: 'lv.c.status', get: (a) => (a.qty <= 0 ? pick('acc.outOfStock') : a.low_stock ? pick('acc.low') : pick('stock.status.in_stock')), cell: (a) => (a.qty <= 0 ? <Chip text="acc.outOfStock" tone="bad" /> : a.low_stock ? <Chip text="acc.low" tone="warn" /> : <Chip text="stock.status.in_stock" tone="ok" />) },
    { key: 'cost', label: 'lv.c.cost', get: (a) => amt(a.avg_cost), money: true, auto: true },
    { key: 'price', label: 'lv.c.price', get: (a) => amt(a.price), money: true },
    { key: 'fits', label: 'lv.c.fits', get: (a) => a.compatible, auto: true },
    { key: 'color', label: 'lv.c.colour', get: (a) => a.color, auto: true },
    { key: 'sku', label: 'lv.c.code', get: (a) => a.sku, ltr: true },
    { key: 'size', label: 'lv.c.size', get: (a) => a.size, off: true },
    { key: 'grade', label: 'lv.c.quality', get: (a) => (a.grade && a.grade !== 'unspecified' ? gradeLabel(pick, a.grade, (k) => i18next.exists(k)) : null), off: true },
    { key: 'barcode', label: 'lv.c.barcode', get: (a) => a.barcode, ltr: true, off: true },
    { key: 'shelf', label: 'lv.c.shelf', get: (a) => a.location, off: true },
    { key: 'wholesale', label: 'lv.c.wholesale', get: (a) => amt(a.wholesale_price), money: true, off: true },
    { key: 'value', label: 'lv.c.stockValue', get: (a) => amt(a.stock_value), money: true, auto: true, off: true },
  ]
  return (
    <>
      <ListView
        id="items"
        rows={rows}
        cols={cols}
        rowKey={(a) => a.id}
        onOpen={(a) => nav(`/accessories/${a.id}`)}
        fixed={fixed}
        actions={(a) => (
          <>
            <RowBtn Icon={Barcode} label="lv.sticker" onClick={() => setLabel([a.id])} testid="lv-sticker" />
            <RowActions editTo={`/accessories/${a.id}?edit=1`} warn="accessory" name={name(a)} canDelete={canDelete} onDelete={async () => { await api('DELETE', `/api/v1/accessories/${a.id}`); await inv('accessories', 'stock-items-peek', 'stock-status') }} />
          </>
        )}
      >
        {children}
      </ListView>
      <LabelSheet kind="items" ids={label} open={label.length > 0} onClose={() => setLabel([])} />
    </>
  )
}
