/** Warranties about to end (shopkeepers 2026-12-19, ADR-195): the phones and items sold whose
 *  warranty ends in the next days — to tell the customer in time — and the shop's own stock whose
 *  supplier's warranty runs out. The lists are the server's (`/reports/warranty-ending`); the app
 *  only picks how many days ahead and opens the bill or the phone. */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import ListView, { type Col } from '@/components/ListView'
import WarrantyChip from '@/components/WarrantyChip'
import { Empty, List, Loading, PageHeader, Row, Section, fmtDate } from '@/components/ui'
import { useGet } from '@/lib/queries'

interface Sold { invoice_id: string; invoice_no: string; device_id: string | null; item: string; imei: string | null; customer: string | null; phone: string | null; until: string; days_left: number }
interface Held { device_id: string; item: string; imei: string | null; by: string | null; until: string; days_left: number }
interface Ending { days: number; stock_days: number; sold: Sold[]; stock: Held[] }
const DAYS = [7, 15, 30]

export default function WarrantyEndingPage() {
  const { pick, ur, cls } = useLang()
  const nav = useNavigate()
  const [days, setDays] = useState(7)
  const { data, isLoading } = useGet<Ending>(['warranty-ending', days], `/api/v1/reports/warranty-ending?days=${days}`)
  const left = (n: number) => (n === 0 ? pick('wend.today') : pick('wend.daysLeft').replace('{{n}}', String(n)))
  const sold: Col<Sold>[] = [
    { key: 'item', label: 'lv.c.item', get: (r) => r.item },
    { key: 'imei', label: 'lv.c.imei', get: (r) => r.imei, ltr: true, auto: true },
    { key: 'customer', label: 'lv.c.customer', get: (r) => r.customer ?? pick('ov.walkIn') },
    { key: 'phone', label: 'lv.c.phone', get: (r) => r.phone, ltr: true, auto: true },
    { key: 'bill', label: 'lv.c.bill', get: (r) => r.invoice_no, ltr: true },
    { key: 'until', label: 'wend.until', get: (r) => r.until, date: true, main: 0 },
    { key: 'left', label: 'wend.left', get: (r) => r.days_left, cell: (r) => left(r.days_left), num: true },
  ]
  const held: Col<Held>[] = [
    { key: 'item', label: 'lv.c.item', get: (r) => r.item },
    { key: 'imei', label: 'lv.c.imei', get: (r) => r.imei, ltr: true, auto: true },
    { key: 'by', label: 'wend.by', get: (r) => r.by, auto: true },
    { key: 'until', label: 'wend.until', get: (r) => r.until, date: true, main: 0 },
    { key: 'left', label: 'wend.left', get: (r) => r.days_left, cell: (r) => left(r.days_left), num: true },
  ]
  return (
    <div className="flex flex-col gap-3" data-testid="warranty-ending">
      <PageHeader title="wend.title" help={<Help term="wend.page" />} />
      <BiLabel text="wend.hint" size="sm" tone="text-muted" />
      <div className="pills flex flex-wrap gap-1.5" role="group" data-testid="wend-days">
        {DAYS.map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`tap min-h-11 rounded-2xl px-3.5 font-bold ${days === d ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`}>{pick('wend.next').replace('{{n}}', String(d))}</button>)}
      </div>
      {isLoading || !data ? <Loading /> : (
        <>
          <Section title="wend.sold">
            {!data.sold.length ? <Empty text="wend.noneSold" /> : (
              <ListView id="warranty-sold" rows={data.sold} cols={sold} rowKey={(r) => `${r.invoice_id}-${r.device_id ?? r.item}`} onOpen={(r) => nav(`/sales/${r.invoice_id}`)}>
                {(sorted) => (
                <List>
                  {sorted.map((r) => (
                    <Row key={`${r.invoice_id}-${r.device_id ?? r.item}`} title={r.item} sub={<span className="flex flex-col"><span>{r.customer ?? pick('ov.walkIn')}{r.phone ? <span dir="ltr"> · {r.phone}</span> : null}</span><span dir="ltr" className="text-start">{[r.imei, r.invoice_no].filter(Boolean).join(' · ')}</span></span>} right={<span className="flex flex-col items-end gap-1"><WarrantyChip until={r.until} /><span className="text-xs text-muted" dir="ltr">{fmtDate(r.until)}</span></span>} onClick={() => nav(`/sales/${r.invoice_id}`)} />
                  ))}
                </List>
                )}
              </ListView>
            )}
          </Section>
          {data.stock.length ? (
            <Section title="wend.stock">
              <BiLabel text={pick('wend.stockHint').replace('{{n}}', String(data.stock_days))} size="sm" tone="text-muted" />
              <ListView id="warranty-stock" rows={data.stock} cols={held} rowKey={(r) => r.device_id} onOpen={(r) => nav(`/stock/${r.device_id}`)} bare>
                {(sorted) => (
                <List>
                  {sorted.map((r) => (
                    <Row key={r.device_id} title={r.item} sub={<span dir="ltr">{[r.imei, r.by].filter(Boolean).join(' · ')}</span>} right={<span className="flex flex-col items-end gap-1"><WarrantyChip until={r.until} /><span className="text-xs text-muted" dir="ltr">{fmtDate(r.until)}</span></span>} onClick={() => nav(`/stock/${r.device_id}`)} />
                  ))}
                </List>
                )}
              </ListView>
            </Section>
          ) : null}
        </>
      )}
    </div>
  )
}
