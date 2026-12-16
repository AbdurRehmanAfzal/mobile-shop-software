/** The WhatsApp button and its one sheet (shopkeepers 2026-12-15, ADR-180): the ready message of a
 *  bill, a payment, a khata, a return, a repair … or a report, in the reader's language. It can be
 *  changed before it is sent, goes to the person's number or to a chat picked in WhatsApp, and the
 *  PDF can go with it. `WaHost` stands once beside the app; a button only says what to send. */

import { Copy, FileText, MessageCircle, Share2, UserRound, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BiButton, useLang } from './Bilingual'
import { DocStatus, useDocFile } from './DocShare'
import Help from './Help'
import { BtnText, ErrorText, Sheet } from './ui'
import { useAuth, activeShop } from '@/lib/auth'
import { ApiError, get } from '@/lib/api'
import { useModule } from '@/lib/modules'
import { openExternal } from '@/lib/open'
import { printPagePdf } from '@/lib/share'
import { messageUrl, openWa, pdfUrl, useWa, waLink, type WaDoc, type WaLang, type WaMessage, type WaSrc } from '@/lib/wa'

const LANG_NAME: Record<WaLang, string> = { en: 'English', ur: 'اردو', roman: 'Roman Urdu' }

/** `look`: a full button, a small round one for a row, or a header button with its word under it */
export default function WaShare({ kind, id, look = 'full', className = '' }: { kind: WaDoc; id: string; look?: 'full' | 'row' | 'head'; className?: string }) {
  return <WaTap look={look} className={className} onClick={() => openWa({ kind, id })} />
}

export function WaTap({ onClick, look = 'full', className = '' }: { onClick: () => void; look?: 'full' | 'row' | 'head' | 'icon'; className?: string }) {
  const { pick } = useLang()
  if (look === 'full') return <BiButton text="was.send" icon={<MessageCircle size={20} />} variant="secondary" full className={`!border-emerald/50 !text-emerald-deep ${className}`} onClick={onClick} data-testid="wa-open" />
  const shape = look === 'row' ? 'h-9 w-9 items-center justify-center rounded-full border' : look === 'icon' ? 'h-10 w-10 items-center justify-center rounded-xl border' : 'min-h-14 min-w-14 flex-col items-center justify-center gap-0.5 rounded-2xl border px-1.5 py-1'
  return (
    <button type="button" aria-label={pick('was.send')} title={pick('was.send')} onClick={(e) => { e.stopPropagation(); onClick() }} className={`tap flex shrink-0 border-emerald/40 bg-surface text-emerald-deep print:hidden ${shape} ${className}`} data-testid="wa-open">
      <MessageCircle size={look === 'row' ? 16 : look === 'icon' ? 18 : 20} />
      {look === 'head' ? <BtnText k="was.button" /> : null}
    </button>
  )
}

export function WaHost() {
  const { src, close } = useWa()
  return <Sheet open={src !== null} onClose={close} title="was.title">{src ? <Body key={JSON.stringify(src)} src={src} onClose={close} /> : null}</Sheet>
}

function Body({ src, onClose }: { src: WaSrc; onClose: () => void }) {
  const { pick, ur, roman, cls } = useLang()
  const shop = useAuth(activeShop)
  const [lang, setLang] = useState<WaLang>(ur ? 'ur' : roman ? 'roman' : 'en')
  const [cost, setCost] = useState(false)
  const [msg, setMsg] = useState<WaMessage | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [choose, setChoose] = useState(false)
  const [copied, setCopied] = useState(false)
  const files = useModule('exports')
  const report = 'path' in src
  const name = report ? src.name : `${src.kind}-${src.id.slice(0, 8)}`
  const s = useDocFile(name, text)
  const url = messageUrl(src, lang, cost)
  const pdf = files ? pdfUrl(src, lang, cost) : null
  const small = ur ? cls('sm') : 'text-sm font-semibold'

  useEffect(() => {
    let live = true
    setError(null)
    setCopied(false)
    get<WaMessage>(url)
      .then((m) => { if (live) { setMsg(m); setText(m.text) } })
      .catch((e: unknown) => {
        if (!live) return
        // a page that has no message of its own still goes out, with the shop's and its own name
        if (report && !(e instanceof ApiError)) {
          const plain = { text: `*${shop?.name ?? ''}*\n${name.replace(/-/g, ' ')}`, name: null, phone: null, has_cost: false }
          setMsg(plain)
          setText(plain.text)
        } else setError(e)
      })
    return () => { live = false }
  }, [url]) // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async () => { try { await navigator.clipboard.writeText(text); return true } catch { return false } }
  const phone = choose ? null : msg?.phone
  const pill = (on: boolean) => `tap flex min-h-11 min-w-0 items-center gap-1.5 rounded-2xl border-2 px-3 font-bold ${on ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`

  return (
    <div className="flex flex-col gap-3" data-testid="wa-sheet">
      <div role="radiogroup" aria-label={pick('was.lang')} className="pills flex flex-wrap items-center gap-1.5">
        {(['en', 'ur', 'roman'] as const).map((l) => (
          <button key={l} type="button" role="radio" aria-checked={lang === l} onClick={() => setLang(l)} className={pill(lang === l)} data-testid={`wa-lang-${l}`}>
            <span className={l === 'ur' ? 'ur text-sm' : 'text-sm'}>{LANG_NAME[l]}</span>
          </button>
        ))}
        <Help term="was" size="sm" />
      </div>
      {msg?.phone ? (
        <div role="radiogroup" aria-label={pick('was.to')} className="grid grid-cols-2 gap-1.5">
          <button type="button" role="radio" aria-checked={!choose} onClick={() => setChoose(false)} className={pill(!choose)} data-testid="wa-to-person">
            <UserRound size={16} className="shrink-0" />
            <span className="flex min-w-0 flex-col text-start"><span className="truncate text-sm" dir="auto">{msg.name}</span><span className="num text-[11px] opacity-80" dir="ltr">{msg.phone}</span></span>
          </button>
          <button type="button" role="radio" aria-checked={choose} onClick={() => setChoose(true)} className={pill(choose)} data-testid="wa-to-choose">
            <UsersRound size={16} className="shrink-0" /><span className={`text-start ${small}`}>{pick('was.choose')}</span>
          </button>
        </div>
      ) : msg ? <span className={`text-muted ${small}`}>{pick('was.chooseHint')}</span> : null}
      {error ? <ErrorText error={error} /> : (
        <textarea value={msg ? text : pick('was.loading')} disabled={!msg} onChange={(e) => setText(e.target.value)} rows={10} dir="auto" aria-label={pick('was.message')} className={`w-full rounded-2xl border border-line bg-surface p-3 text-ink ${lang === 'ur' ? 'ur text-sm' : 'text-sm'}`} data-testid="wa-text" />
      )}
      {report && msg?.has_cost ? (
        <label className={`flex min-h-10 cursor-pointer items-center gap-2 text-ink ${small}`}>
          <input type="checkbox" checked={cost} onChange={(e) => setCost(e.target.checked)} className="h-5 w-5" data-testid="wa-cost" />
          {pick('was.cost')}
        </label>
      ) : null}
      <BiButton text="was.sendMessage" icon={<MessageCircle size={20} />} full disabled={!msg || !text.trim()} onClick={() => { void copy(); openExternal(waLink(phone, text)); onClose() }} data-testid="wa-send" />
      <div className="grid grid-cols-2 gap-2">
        {pdf ? <BiButton text={s.busy ? 'docShare.making' : 'was.sendPdf'} icon={<FileText size={18} />} variant="secondary" size="md" full disabled={!msg || !!s.busy} onClick={() => { void copy(); void s.run('pdf', 'share', () => printPagePdf(pdf, name)) }} data-testid="wa-pdf" /> : null}
        <BiButton text={copied ? 'was.copied' : 'was.copy'} icon={<Copy size={18} />} variant="secondary" size="md" full disabled={!msg} onClick={async () => setCopied(await copy())} data-testid="wa-copy" />
      </div>
      <DocStatus s={s} />
      {pdf ? <span className={`text-muted ${small}`}>{pick('was.pdfHint')}</span> : null}
      {report && src.other ? (
        <button type="button" onClick={() => { const go = src.other!; onClose(); go() }} className={`tap flex min-h-11 items-center justify-center gap-2 text-ink ${small}`} data-testid="wa-other">
          <Share2 size={16} />{pick('was.other')}
        </button>
      ) : null}
    </div>
  )
}
