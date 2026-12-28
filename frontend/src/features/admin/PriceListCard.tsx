/** The price list (owner 2026-12-28, ADR-204): what the provider sends a shopkeeper who asks for
 *  prices — the server's page and words (`admin/pricelist.py`) from the provider's own website
 *  prices. Here it is only shaped for one shopkeeper: which packages and parts, for whom, a note,
 *  and a monthly price offered to him. Nothing typed here is stored or charged. */

import { ListChecks } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BiInput, BiLabel, useLang } from '@/components/Bilingual'
import ProviderDoc from './ProviderDoc'
import { SITE } from './AppLinkCard'

const PLANS = ['basic', 'pro', 'chain'] as const
const PARTS = ['features', 'setup', 'years', 'modules', 'addons', 'trial'] as const
type Plan = (typeof PLANS)[number]
type Part = (typeof PARTS)[number]

function Toggle({ on, text, onClick, testid }: { on: boolean; text: string; onClick: () => void; testid: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`tap min-h-11 rounded-full border px-3 text-sm font-bold ${on ? 'border-emerald bg-emerald-tint text-emerald-deep' : 'border-line bg-surface text-muted'}`} data-testid={testid}>
      {text}
    </button>
  )
}

export default function PriceListCard() {
  const { pick } = useLang()
  const [plans, setPlans] = useState<Plan[]>([...PLANS])
  const [parts, setParts] = useState<Part[]>([...PARTS])
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [offer, setOffer] = useState<Record<Plan, string>>({ basic: '', pro: '', chain: '' })
  const flip = <T,>(list: T[], x: T, set: (v: T[]) => void, keepOne = false) => {
    const next = list.includes(x) ? list.filter((y) => y !== x) : [...list, x]
    if (keepOne && !next.length) return
    set(next)
  }
  const query = useMemo(() => {
    const q = new URLSearchParams({ plans: plans.join(','), parts: parts.join(','), site: SITE })
    if (to.trim()) q.set('to', to.trim())
    if (note.trim()) q.set('note', note.trim())
    for (const p of plans) if (offer[p] !== '' && Number(offer[p]) >= 0) q.set(p, String(Math.round(Number(offer[p]))))
    return `&${q.toString()}`
  }, [plans, parts, to, note, offer])
  // typing a name or a price asks the server once the typing stops
  const [extra, setExtra] = useState(query)
  useEffect(() => { const t = setTimeout(() => setExtra(query), 450); return () => clearTimeout(t) }, [query])
  return (
    <ProviderDoc base="/api/v1/admin/price-list" name="price-list" title="prlist.title" hint="prlist.hint" note="prlist.note" help="admin.priceList" icon={<ListChecks size={18} />} extra={extra} file="price-list">
      <BiLabel text="prlist.packs" size="sm" tone="text-muted" />
      <div className="pills flex flex-wrap gap-2">
        {PLANS.map((p) => <Toggle key={p} on={plans.includes(p)} text={p.charAt(0).toUpperCase() + p.slice(1)} onClick={() => flip(plans, p, setPlans, true)} testid={`plist-plan-${p}`} />)}
      </div>
      <BiLabel text="prlist.parts" size="sm" tone="text-muted" />
      <div className="pills flex flex-wrap gap-2">
        {PARTS.map((p) => <Toggle key={p} on={parts.includes(p)} text={pick(`prlist.part.${p}`)} onClick={() => flip(parts, p, setParts)} testid={`plist-part-${p}`} />)}
      </div>
      <BiInput label="prlist.to" value={to} onChange={(e) => setTo(e.target.value)} maxLength={80} placeholder={pick('prlist.toPh')} data-testid="plist-to" />
      <BiInput label="prlist.noteLabel" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={pick('prlist.notePh')} data-testid="plist-note" />
      <BiLabel text="prlist.offer" size="sm" tone="text-muted" />
      <div className="grid grid-cols-3 gap-2">
        {plans.map((p) => (
          <BiInput key={p} label={{ en: p.charAt(0).toUpperCase() + p.slice(1), ur: p.charAt(0).toUpperCase() + p.slice(1), roman: p.charAt(0).toUpperCase() + p.slice(1) }} type="number" inputMode="numeric" min={0} value={offer[p]} onChange={(e) => setOffer({ ...offer, [p]: e.target.value })} className="num" data-testid={`plist-offer-${p}`} />
        ))}
      </div>
    </ProviderDoc>
  )
}
