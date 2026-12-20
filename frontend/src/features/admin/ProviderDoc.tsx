/** A paper the provider sends one shop: print it as an A4 page or an 80 mm slip, share its PDF, or
 *  open WhatsApp with its words (ADR-197 / ADR-198). The page and the words are the server's; here
 *  only the language is chosen (it starts in the shop's own) and what `extra` adds to the address. */

import { MessageCircle, Printer, Share2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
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

export default function ProviderDoc({ base, name, title, hint, note, help, icon, extra = '', file, children }: {
  /** the page's address; `${base}/message` gives the words */
  base: string
  /** for test ids and the query's key */
  name: string
  title: string
  hint: string
  note: string
  help: string
  icon: ReactNode
  /** more of the query string, e.g. `&months=12` */
  extra?: string
  file: string
  children?: ReactNode
}) {
  const { pick } = useLang()
  const [lang, setLang] = useState<Lang | null>(null)
  const { data: msg, error } = useGet<Msg>([name, base, lang ?? 'own', extra], `${base}/message?x=1${extra}${lang ? `&lang=${lang}` : ''}`)
  const eff = lang ?? msg?.lang ?? null
  const page = (format: 'a4' | 'thermal') => `${base}?format=${format}${extra}&lang=${eff ?? 'en'}`
  const s = useDocFile(pick(title), msg?.text)
  const btn = 'tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-sm font-bold text-ink disabled:opacity-60'
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3" data-testid={name}>
      <span className="flex items-center gap-1"><span className="text-emerald-deep">{icon}</span><BiLabel text={title} size="md" bold /><Help term={help} size="sm" /></span>
      <BiLabel text={hint} size="sm" tone="text-muted" />
      {msg?.no ? <span className="num text-xs font-bold text-muted" dir="ltr" data-testid={`${name}-no`}>{msg.no}</span> : null}
      {children}
      {eff ? <BiSegmented<Lang> value={eff} onChange={setLang} options={[{ value: 'en', text: same('English') }, { value: 'ur', text: same('اردو') }, { value: 'roman', text: same('Roman Urdu') }]} /> : null}
      <ErrorText error={error} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!eff} onClick={() => void openPrintable(page('a4'))} className={btn} data-testid={`${name}-a4`}><Printer size={18} /> <span dir="ltr">A4</span></button>
        <button type="button" disabled={!eff} onClick={() => void openPrintable(page('thermal'))} className={btn} data-testid={`${name}-80`}><Printer size={18} /> <span dir="ltr">80 mm</span></button>
        <button type="button" disabled={!eff || !!s.busy} onClick={() => s.run('sh', 'share', () => printPagePdf(page('a4'), `${file}.pdf`))} className={`${btn} border-emerald text-emerald-deep`} data-testid={`${name}-pdf`}>
          <Share2 size={18} /> {pick(s.busy ? 'docShare.making' : 'docShare.sharePdf')}
        </button>
        {msg ? (
          <a href={`https://wa.me/${msg.phone ?? ''}?text=${encodeURIComponent(msg.text)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-wa-fill px-3 text-sm font-bold text-white" data-testid={`${name}-wa`}>
            <MessageCircle size={18} /> {pick('rinv.wa')}
          </a>
        ) : null}
      </div>
      <DocStatus s={s} />
      <BiLabel text={note} size="sm" tone="text-muted" />
    </div>
  )
}
