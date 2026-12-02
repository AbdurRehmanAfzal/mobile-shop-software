/** "A phone or an item instead of money" (shopkeepers 2026-12-02, ADR-164). A buyer hands over his
 *  old phone for part of the bill; the shop pays a dealer with a phone; someone settles his khata
 *  with goods. No new kind of entry: goods taken are stock bought from that person with nothing
 *  paid, goods given are a sale to him on udhaar — both land on his khata, where they meet the
 *  bill, and the difference stays there or is paid in cash. One old phone for one phone goes
 *  through the exchange, which does both in one bill. This panel only says so and opens the
 *  right form on that person. */

import { ArrowLeftRight, ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { BiButton, BiLabel, useLang } from './Bilingual'
import Help from './Help'
import type { Party } from '@/lib/types'

export type GoodsDir = 'take' | 'give'

export default function GoodsInstead({ dir, where, party, exchangeTo, onGo }: {
  /** take: the other person gives goods to the shop; give: the shop gives goods to him */
  dir: GoodsDir
  where: 'sale' | 'purchase' | 'khata'
  party: Party | null
  /** a sale of one phone: the exchange form, filled */
  exchangeTo?: string | null
  /** the form sets itself up (udhaar) and goes; without it the panel opens the other form itself */
  onGo?: () => void
}) {
  const nav = useNavigate()
  const { pick, ur, cls } = useLang()
  const small = ur ? cls('sm') : 'text-sm font-semibold'
  const name = party?.name ?? ''
  const go = () => {
    if (onGo) return onGo()
    if (!party) return
    nav(dir === 'take' ? `/purchase/new?party=${party.id}&onkhata=1` : `/sale/new?party=${party.id}&onkhata=1`)
  }
  return (
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-ink bg-surface p-3" data-testid="goods-instead">
      <span className="flex items-center gap-1"><BiLabel text={`gpay.${dir}.title`} size="md" bold /><Help term="gpay" size="sm" /></span>
      <span className={`text-ink ${small}`}>{pick(`gpay.${dir}.${where}`)}</span>
      {exchangeTo ? (
        <>
          <BiButton text="gpay.take.exchange" icon={<ArrowLeftRight size={20} />} full onClick={() => nav(exchangeTo)} data-testid="goods-exchange" />
          <BiLabel text="gpay.take.exchangeHint" size="sm" tone="text-muted" />
        </>
      ) : null}
      {party ? (
        <BiButton text={{ en: pick(`gpay.${dir}.go`).replace('{{name}}', name), ur: pick(`gpay.${dir}.go`).replace('{{name}}', name), roman: pick(`gpay.${dir}.go`).replace('{{name}}', name) }} icon={<ArrowRight size={20} className="rtl:rotate-180" />} full variant={exchangeTo ? 'secondary' : 'primary'} onClick={go} data-testid="goods-go" />
      ) : <BiLabel text="gpay.needParty" size="sm" tone="text-payable" />}
    </div>
  )
}
