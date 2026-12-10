/** Old stock has no bill (ADR-168), so a search among bills finds nothing for it — and a
 *  shopkeeper who types its IMEI there thinks the phone is gone (shopkeepers 2026-12-10, ADR-174).
 *  Wherever bills are searched, the units entered as old stock that match the same words are shown
 *  apart, each opening its own page. The matches are the server's (`/devices/opening-stock/entries`);
 *  nothing here is counted into the bills' figures. */

import { Boxes, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BiLabel, useLang } from '@/components/Bilingual'
import { useGet } from '@/lib/queries'

interface Row { device_id: string; name: string; imei1: string | null; serial: string | null; barcode: string | null; state: 'held' | 'sold' | 'left' | 'removed' }

export default function OldStockHits({ q }: { q: string }) {
  const { pick, ur, cls } = useLang()
  const words = q.trim()
  const { data } = useGet<{ rows: Row[] }>(['old-stock-hits', words], words.length >= 3 ? `/api/v1/devices/opening-stock/entries?q=${encodeURIComponent(words)}` : null)
  const rows = (data?.rows ?? []).filter((r) => r.state !== 'removed').slice(0, 8)
  if (!rows.length) return null
  return (
    <section className="card flex flex-col gap-2" data-testid="old-stock-hits">
      <span className="flex items-center gap-2"><span className="well h-9 w-9 shrink-0 bg-emerald-tint text-emerald-deep"><Boxes size={18} /></span><BiLabel text="ostk.hits.title" size="md" bold /></span>
      <BiLabel text="ostk.hits.hint" size="sm" tone="text-muted" />
      <div className="divide-y divide-line">
        {rows.map((r) => (
          <Link key={r.device_id} to={`/stock/${r.device_id}`} className="tap flex min-h-12 items-center gap-2 py-2" data-testid="old-stock-hit">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`truncate font-bold ${ur ? cls('sm') : 'text-sm'}`} dir="auto">{r.name}</span>
              <span className="num truncate text-xs text-muted" dir="ltr">{r.imei1 ?? r.serial ?? r.barcode ?? ''}</span>
            </span>
            <span className={`shrink-0 rounded-full bg-ground px-2 py-0.5 font-bold text-muted ${ur ? cls('sm') : 'text-xs'}`}>{pick(`ostk.state.${r.state}`)}</span>
            <ChevronRight size={18} className="shrink-0 text-muted rtl:rotate-180" />
          </Link>
        ))}
      </div>
    </section>
  )
}
