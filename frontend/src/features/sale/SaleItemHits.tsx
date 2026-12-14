/** The sale's own search also finds accessories (shopkeepers 2026-12-14, ADR-176): a shopkeeper
 *  types the item's name where he types an IMEI. The list is the server's (`/accessories`, the
 *  sellable ones); a tap adds the item to the bill exactly as the "Accessory / watch" picker does. */

import { Watch } from 'lucide-react'
import { BiLabel, useLang } from '@/components/Bilingual'
import { kindLabel } from '@/components/ItemKinds'
import type { StockItem } from '@/components/StockItemPicker'
import { List, MoneyText, Row } from '@/components/ui'

export default function SaleItemHits({ items, heading, onPick }: { items: StockItem[]; heading: boolean; onPick: (it: StockItem) => void }) {
  const { pick, ur } = useLang()
  if (!items.length) return null
  return (
    <div className="flex flex-col gap-2" data-testid="sale-item-hits">
      {heading ? <BiLabel text="stock.accessories" size="sm" tone="text-muted" /> : null}
      <List>
        {items.map((i) => {
          const out = i.qty <= 0
          return (
            <Row
              key={i.id}
              icon={i.category === 'watch' ? <Watch size={20} /> : undefined}
              title={<span className="flex flex-wrap items-center gap-1.5">{ur && i.name_ur ? i.name_ur : i.name}{i.variant ? <span className="rounded-md bg-ground px-1.5 py-0.5 text-[11px] font-bold text-ink">{i.variant}</span> : null}</span>}
              sub={
                <span className="flex flex-wrap items-center gap-1.5">
                  <span>{kindLabel(pick, i.category)}{i.brand ? ` · ${i.brand}` : ''}{i.color && i.color !== i.variant ? ` · ${i.color}` : ''}{i.compatible ? ` · ${i.compatible}` : ''}</span>·
                  <span className={out ? 'font-bold text-payable' : ''}>{out ? pick('items.out') : `${pick('items.inStock')} ${i.qty}`}</span>
                </span>
              }
              right={<MoneyText value={i.price} tone="ink" />}
              onClick={out ? undefined : () => onPick(i)}
            />
          )
        })}
      </List>
    </div>
  )
}
