/** Stock sheets (shopkeepers 2026-12-02, ADR-167): the sheets a shop prints of its stock, on one
 *  screen with its own tab. They sat at the foot of the stock summary, under every brand, and
 *  shopkeepers did not know they were there. Nothing new is made here: each card is the same
 *  server sheet as before — the tally sheet to count by hand, the stock item wise, the stock's
 *  worth, the full stock list and its price lists. */

import { Boxes, ClipboardList, Coins, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { BiLabel } from '@/components/Bilingual'
import DownloadButton from '@/components/DownloadButton'
import Help from '@/components/Help'
import { PageHeader } from '@/components/ui'
import { useCan } from '@/lib/auth'
import { useTrade } from '@/lib/modules'
import PriceListsButton from './PriceListsButton'
import { StockTabs } from './StockHub'
import TallySheetCard from './TallySheetCard'

function SheetCard({ icon: Icon, title, hint, children, testid }: { icon: LucideIcon; title: string; hint: string; children: ReactNode; testid: string }) {
  return (
    <section className="card flex flex-col gap-3" data-testid={testid}>
      <div className="flex items-center gap-3">
        <span className="well h-11 w-11 shrink-0 bg-stockt-soft text-stockt-icon"><Icon size={20} /></span>
        <span className="flex min-w-0 flex-1 flex-col"><BiLabel text={title} size="md" bold /><BiLabel text={hint} size="sm" tone="text-muted" /></span>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </section>
  )
}

export default function StockSheetsPage() {
  const cost = useCan('view_cost')
  const trade = useTrade()
  const all = '/api/v1/exports/stock?status=all'
  return (
    <div className="flex flex-col gap-3" data-testid="stock-sheets">
      <PageHeader title="sth.sheets.title" help={<Help term="stock.sheets" />} />
      <StockTabs />
      <BiLabel text="sth.sheets.hint" size="sm" tone="text-muted" />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {/* ADR-075: every phone on paper, to count the stock by hand */}
        {trade.devices ? <TallySheetCard /> : null}
        <SheetCard icon={Boxes} title="sth.sheets.list" hint="sth.sheets.listHint" testid="sheet-list">
          <DownloadButton path={all} name="stock" />
          {trade.devices ? <PriceListsButton path={all} /> : null}
        </SheetCard>
        {/* ADR-103: the stock in hand item wise — quantity, price of one, cost */}
        {cost ? (
          <SheetCard icon={ClipboardList} title="ledgerRep.stockTitle" hint="ledgerRep.stockHint" testid="sheet-items">
            <DownloadButton path="/api/v1/exports/stock-cost" name="stock-item-wise" />
          </SheetCard>
        ) : null}
        {cost ? (
          <SheetCard icon={Coins} title="sth.sheets.worth" hint="sth.sheets.worthHint" testid="sheet-worth">
            <DownloadButton path="/api/v1/exports/stock-summary" name="stock-worth" />
          </SheetCard>
        ) : null}
      </div>
    </div>
  )
}
