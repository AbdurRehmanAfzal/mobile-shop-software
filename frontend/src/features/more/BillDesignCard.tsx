/** Settings → Bill design (shopkeepers 2026-11-29, ADR-150): the look of the sale bill, chosen
 *  apart for the A4 page and the 80 mm slip. "Classic" is the bill as it always was. The server
 *  draws every design (`sales/designs.py`); this card only sends the choice and shows the server's
 *  own page of the shop's last bill as the preview. */

import { useQueryClient } from '@tanstack/react-query'
import { Check, Eye, LayoutTemplate } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText, Loading, Sheet } from '@/components/ui'
import { patch } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { withDocLang } from '@/lib/docLang'
import { BASE, authHeaders } from '@/lib/files'
import { useGet } from '@/lib/queries'

type CardT = (p: { icon: ReactNode; tone: string; title: string; hint?: string; help?: string; children: ReactNode }) => JSX.Element
type Paper = 'a4' | '80'
const DESIGNS: Record<Paper, string[]> = {
  a4: ['classic', 'navy', 'minimal', 'tax', 'bilingual', 'inspection'],
  '80': ['classic', 'sharp', 'barcode', 'compact', 'bilingual', 'warranty'],
}

export default function BillDesignCard({ Card, current }: { Card: CardT; current: Record<string, unknown> | null }) {
  const { pick, ur, cls } = useLang()
  const qc = useQueryClient()
  const shopKey = useAuth((s) => s.activeShopId)
  const [paper, setPaper] = useState<Paper>('a4')
  const [chosen, setChosen] = useState<Record<Paper, string>>({ a4: 'classic', '80': 'classic' })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [seeing, setSeeing] = useState<string | null>(null)
  const [html, setHtml] = useState<string | null>(null)
  const { data: last } = useGet<{ id: string }[]>(['last-sale'], '/api/v1/sales?limit=1')
  const bill = last?.[0]?.id
  useEffect(() => {
    const v = (k: string, p: Paper) => (DESIGNS[p].includes(String(current?.[k])) ? String(current?.[k]) : 'classic')
    setChosen({ a4: v('design_a4', 'a4'), '80': v('design_80', '80') })
  }, [current])
  // the preview: the server's own page of the shop's last bill in that design
  useEffect(() => {
    if (!seeing || !bill) return
    let live = true
    setHtml(null)
    fetch(`${BASE}${withDocLang(`/api/v1/sales/${bill}/receipt?format=${paper === 'a4' ? 'a4' : 'thermal'}&design=${seeing}`)}`, { headers: authHeaders() })
      .then((r) => r.text())
      .then((h) => { if (live) setHtml(h) })
      .catch(() => { if (live) setHtml('') })
    return () => { live = false }
  }, [seeing, bill, paper])

  const choose = async (d: string) => {
    setBusy(d)
    setError(null)
    try {
      await patch('/api/v1/shops/current', { print_prefs: { [paper === 'a4' ? 'design_a4' : 'design_80']: d } })
      setChosen({ ...chosen, [paper]: d })
      void qc.invalidateQueries({ queryKey: [shopKey, 'shop-full'] })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }
  const small = ur ? cls('sm') : 'text-xs font-semibold'
  return (
    <Card icon={<LayoutTemplate size={20} />} tone="bg-sell text-sell-fg" title="bdesign.title" hint="bdesign.hint" help="bdesign.card">
      <div className="flex flex-col gap-3" data-testid="bill-designs">
        <BiSegmented<Paper> value={paper} onChange={setPaper} options={[{ value: 'a4', text: 'bdesign.a4Tab' }, { value: '80', text: 'bdesign.slip' }]} />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {DESIGNS[paper].map((d) => {
            const on = chosen[paper] === d
            return (
              <div key={d} className={`flex items-stretch gap-1.5 rounded-2xl border-2 p-1.5 ${on ? 'border-ink bg-ground' : 'border-line bg-surface'}`} data-testid={`bdesign-${paper}-${d}`} data-on={on}>
                <button type="button" disabled={busy !== null} aria-pressed={on} onClick={() => void choose(d)} className="tap flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 text-start">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-ink bg-ink text-ground' : 'border-line'}`}>{on ? <Check size={14} /> : null}</span>
                  <span className="flex min-w-0 flex-col">
                    <BiLabel text={`bdesign.${paper}.${d}.t`} size="md" bold />
                    <span className={`text-muted ${small}`}>{pick(`bdesign.${paper}.${d}.d`)}</span>
                  </span>
                </button>
                {bill ? (
                  <button type="button" aria-label={pick('bdesign.preview')} onClick={() => setSeeing(d)} className="tap flex min-w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-line bg-surface px-2 text-ink" data-testid={`bdesign-see-${paper}-${d}`}>
                    <Eye size={18} /><span className={ur ? cls('sm') : 'text-[11px] font-bold'}>{pick('bdesign.preview')}</span>
                  </button>
                ) : null}
              </div>
            )
          })}
        </div>
        {!bill ? <BiLabel text="bdesign.noBill" size="sm" tone="text-muted" /> : null}
        <span className="flex items-center gap-1"><BiLabel text="bdesign.note" size="sm" tone="text-muted" /><Help term="bdesign.card" size="sm" /></span>
        <BiLabel text="bdesign.payToo" size="sm" tone="text-muted" />
        <ErrorText error={error} />
      </div>
      <Sheet open={seeing !== null} onClose={() => setSeeing(null)} title={seeing ? `bdesign.${paper}.${seeing}.t` : ''}>
        {/* dir=ltr below: the scaled page is placed from the left; in Urdu it slid out of its box and the preview was empty (found 2026-11-30) */}
        {html === null ? <Loading /> : (
          <div className="flex justify-center overflow-auto rounded-2xl bg-line/40 p-2" dir="ltr" data-testid="bdesign-preview">
            {paper === 'a4' ? (
              <div className="h-[470px] w-[336px] overflow-hidden">
                <iframe title={pick('bdesign.preview')} srcDoc={html} sandbox="" className="h-[1123px] w-[800px] origin-top-left scale-[0.42] border-0 bg-white" data-testid="bdesign-frame" />
              </div>
            ) : (
              <iframe title={pick('bdesign.preview')} srcDoc={html} sandbox="" className="h-[560px] w-[304px] max-w-full border-0 bg-white" data-testid="bdesign-frame" />
            )}
          </div>
        )}
      </Sheet>
    </Card>
  )
}
