/** The renewal invoice of one shop (owner 2026-12-20, ADR-197): what it pays to keep its package,
 *  to print as an A4 page or an 80 mm slip, to share as a PDF, and its WhatsApp message. The page,
 *  the fee and the words are the server's (`plan/renewal_invoice.py`); here only the language and
 *  the months are chosen. It starts in the shop's own language. */

import { FileText, MessageCircle, Printer, Share2 } from 'lucide-react'
import { useState } from 'react'
import { BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import { DocStatus, useDocFile } from '@/components/DocShare'
import Help from '@/components/Help'
import { ErrorText } from '@/components/ui'
import { openPrintable } from '@/lib/files'
import { useGet } from '@/lib/queries'
import { printPagePdf } from '@/lib/share'

type Lang = 'en' | 'ur' | 'roman'
interface Msg { text: string; phone: string | null; no: string; lang: Lang }
const same = (s: string) => ({ en: s, ur: s, roman: s })

export default function RenewalInvoice({ shopId }: { shopId: string }) {
  const { pick } = useLang()
  const [lang, setLang] = useState<Lang | null>(null)
  const [months, setMonths] = useState<'1' | '12'>('1')
  const base = `/api/v1/admin/shops/${shopId}/renewal-invoice`
  const { data: msg, error } = useGet<Msg>(['renewal-msg', shopId, lang ?? 'own', months], `${base}/message?months=${months}${lang ? `&lang=${lang}` : ''}`)
  const eff = lang ?? msg?.lang ?? null
  const page = (format: 'a4' | 'thermal') => `${base}?format=${format}&months=${months}&lang=${eff ?? 'en'}`
  const s = useDocFile(pick('rinv.title'), msg?.text)
  const btn = 'tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-sm font-bold text-ink disabled:opacity-60'
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3" data-testid="renewal-invoice">
      <span className="flex items-center gap-1"><FileText size={18} className="text-emerald-deep" /><BiLabel text="rinv.title" size="md" bold /><Help term="admin.renewalInvoice" size="sm" /></span>
      <BiLabel text="rinv.hint" size="sm" tone="text-muted" />
      {msg ? <span className="num text-xs font-bold text-muted" dir="ltr" data-testid="renewal-no">{msg.no}</span> : null}
      <BiSegmented<'1' | '12'> value={months} onChange={setMonths} options={[{ value: '1', text: 'rinv.m1' }, { value: '12', text: 'rinv.m12' }]} />
      {eff ? <BiSegmented<Lang> value={eff} onChange={setLang} options={[{ value: 'en', text: same('English') }, { value: 'ur', text: same('اردو') }, { value: 'roman', text: same('Roman Urdu') }]} /> : null}
      <ErrorText error={error} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!eff} onClick={() => void openPrintable(page('a4'))} className={btn} data-testid="renewal-a4"><Printer size={18} /> <span dir="ltr">A4</span></button>
        <button type="button" disabled={!eff} onClick={() => void openPrintable(page('thermal'))} className={btn} data-testid="renewal-80"><Printer size={18} /> <span dir="ltr">80 mm</span></button>
        <button type="button" disabled={!eff || !!s.busy} onClick={() => s.run('sh', 'share', () => printPagePdf(page('a4'), `${msg?.no ?? 'renewal-invoice'}.pdf`))} className={`${btn} border-emerald text-emerald-deep`} data-testid="renewal-pdf">
          <Share2 size={18} /> {pick(s.busy ? 'docShare.making' : 'docShare.sharePdf')}
        </button>
        {msg ? (
          <a href={`https://wa.me/${msg.phone ?? ''}?text=${encodeURIComponent(msg.text)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-wa-fill px-3 text-sm font-bold text-white" data-testid="renewal-wa">
            <MessageCircle size={18} /> {pick('rinv.wa')}
          </a>
        ) : null}
      </div>
      <DocStatus s={s} />
      <BiLabel text="rinv.note" size="sm" tone="text-muted" />
    </div>
  )
}
