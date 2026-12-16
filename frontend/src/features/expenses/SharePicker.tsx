/** Whose expense is it (ADR-169), and — when two or more partners share it — how much of it is
 *  each one's (ADR-173): rent 50,000, of which 30,000 is A's and 20,000 is B's. Only a note on the
 *  expense: the whole amount is still paid from the shop's cash account, and the server refuses
 *  parts that do not add up to the amount. */

import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'

export interface PartnerLite { id: string; name: string; share_pct?: string | null }
/** `mode` one = `partnerId` ('' = nobody); many = `parts` (partner id → the amount typed) */
export interface Whose { mode: 'one' | 'many'; partnerId: string; parts: Record<string, string> }
export const NOBODY: Whose = { mode: 'one', partnerId: '', parts: {} }

const num = (s: string | undefined) => Number(s || 0)
const paisa = (n: number) => Math.round(n * 100)

/** what is sent with the expense */
export function whoseBody(w: Whose): { partner_id: string | null; shares: { partner_id: string; amount: number }[] | null } {
  if (w.mode === 'one') return { partner_id: w.partnerId || null, shares: null }
  return { partner_id: null, shares: Object.entries(w.parts).filter(([, v]) => num(v) > 0).map(([partner_id, v]) => ({ partner_id, amount: num(v) })) }
}

/** paisa still to divide (0 = adds up; below 0 = too much) */
export function leftOf(w: Whose, amount: string): number {
  return paisa(num(amount)) - Object.values(w.parts).reduce((a, v) => a + paisa(num(v)), 0)
}

export function whoseOk(w: Whose, amount: string): boolean {
  if (w.mode === 'one') return true
  return Object.values(w.parts).filter((v) => num(v) > 0).length >= 2 && leftOf(w, amount) === 0
}

/** `amount` shared in the given weights, to the paisa; the last one takes what rounding left */
function divide(amount: string, ids: string[], weight: (id: string) => number): Record<string, string> {
  const total = paisa(num(amount))
  const sum = ids.reduce((a, id) => a + weight(id), 0)
  if (!total || !sum) return {}
  let given = 0
  const out: Record<string, string> = {}
  ids.forEach((id, i) => {
    const part = i === ids.length - 1 ? total - given : Math.floor((total * weight(id)) / sum)
    given += part
    out[id] = String(part / 100)
  })
  return out
}

export default function SharePicker({ partners, value, onChange, amount, drawing }: { partners: PartnerLite[]; value: Whose; onChange: (w: Whose) => void; amount: string; drawing: boolean }) {
  const { pick, ur, cls } = useLang()
  const chip = (on: boolean) => `tap rounded-full border px-3 py-1.5 text-sm font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`
  const ids = partners.map((p) => p.id)
  const haveShares = partners.every((p) => Number(p.share_pct ?? 0) > 0)
  const left = leftOf(value, amount)
  const many = value.mode === 'many'

  return (
    <div className="flex flex-col gap-2" data-testid="exp-partner">
      <span className="flex items-center gap-1"><BiLabel text={drawing ? 'ptn.whoTook' : 'ptn.whose'} size="md" tone="text-muted" />{partners.length > 1 ? <Help term="expense.split" size="sm" /> : null}</span>
      <div className="pills flex flex-wrap gap-1.5">
        {[{ id: '', name: pick('ptn.nobody') }, ...partners].map((p) => (
          <button key={p.id || 'none'} type="button" aria-pressed={!many && value.partnerId === p.id} onClick={() => onChange({ mode: 'one', partnerId: p.id, parts: {} })} className={chip(!many && value.partnerId === p.id)}>{p.name}</button>
        ))}
        {partners.length > 1 ? (
          <button type="button" aria-pressed={many} onClick={() => onChange({ mode: 'many', partnerId: '', parts: divide(amount, ids, () => 1) })} className={chip(many)} data-testid="exp-split">{pick('exst.split.many')}</button>
        ) : null}
      </div>
      {many ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-ground p-3" data-testid="exp-split-box">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => onChange({ ...value, parts: divide(amount, ids, () => 1) })} className="tap rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold" data-testid="exp-split-equal">{pick('exst.split.equal')}</button>
            {haveShares ? <button type="button" onClick={() => onChange({ ...value, parts: divide(amount, ids, (id) => Number(partners.find((p) => p.id === id)?.share_pct ?? 0)) })} className="tap rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold" data-testid="exp-split-share">{pick('exst.split.byShare')}</button> : null}
          </div>
          {partners.map((p) => (
            <label key={p.id} className="flex items-center gap-2">
              <span className={`min-w-0 flex-1 truncate font-semibold ${ur ? cls('sm') : 'text-sm'}`} dir="auto">{p.name}</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                dir="ltr"
                value={value.parts[p.id] ?? ''}
                onChange={(e) => onChange({ ...value, parts: { ...value.parts, [p.id]: e.target.value } })}
                className="num h-11 w-36 rounded-xl border border-line bg-surface px-3 text-end font-bold"
                aria-label={p.name}
                data-testid={`exp-part-${p.name}`}
              />
            </label>
          ))}
          <span className={`font-bold ${left === 0 && num(amount) > 0 ? 'text-emerald-deep' : 'text-payable'} ${ur ? cls('sm') : 'text-sm'}`} data-testid="exp-split-left">
            {!num(amount) ? pick('exst.split.needAmount') : left === 0 ? pick('exst.split.ok') : <>{pick(left > 0 ? 'exst.split.left' : 'exst.split.over')} <span className="num" dir="ltr">{(Math.abs(left) / 100).toLocaleString('en-US')}</span></>}
          </span>
          <BiLabel text="exst.split.hint" size="sm" tone="text-muted" />
        </div>
      ) : null}
    </div>
  )
}
