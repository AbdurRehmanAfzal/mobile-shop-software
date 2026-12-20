/** Super admin: the three ways a shop gets the software, in one place — the web address, the Android
 *  app and the one-PC Windows installer (owner 2026-10-28, widened 2026-11-30). Each can be opened,
 *  copied or sent on WhatsApp, and all three can be sent as one message. The Android and Windows
 *  links always give the build of the latest release. The fourth row is the offline Android app
 *  (ADR-196, a trial): its own file, sent on its own — never part of the "all three" message. */

import { Capacitor } from '@capacitor/core'
import { Check, Copy, Download, ExternalLink, Globe, MessageCircle, Monitor, Send, Share2, Smartphone, WifiOff } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { openExternal } from '@/lib/open'

/** the site's address, also inside the Android app (whose own origin is https://localhost) */
export const SITE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || window.location.origin
export const APP_LINK = `${SITE}/app.apk`
export const PC_LINK = `${SITE}/MobileShop-Setup.exe`
export const OFFLINE_LINK = `${SITE}/offline.apk`

type Kind = 'web' | 'android' | 'pc' | 'offline'
const LINKS: { kind: Kind; url: string; icon: ReactNode; file: boolean }[] = [
  { kind: 'web', url: SITE, icon: <Globe size={20} />, file: false },
  { kind: 'android', url: APP_LINK, icon: <Smartphone size={20} />, file: true },
  { kind: 'pc', url: PC_LINK, icon: <Monitor size={20} />, file: true },
  { kind: 'offline', url: OFFLINE_LINK, icon: <WifiOff size={20} />, file: true },
]
/** what "all three" sends: the offline app is a trial and goes only by its own buttons */
const MAIN = LINKS.filter((l) => l.kind !== 'offline')

/** is the file there? A release whose Android or Windows build failed has none (the site answers 404,
 *  or the app's own page). `null` = could not ask (the Android app, no internet): say nothing. */
async function there(url: string): Promise<boolean | null> {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-store' })
    if (!r.ok) return false
    return !(r.headers.get('content-type') || '').includes('text/html')
  } catch {
    return null
  }
}

export default function AppLinkCard() {
  const { pick } = useLang()
  const [copied, setCopied] = useState<Kind | 'all' | null>(null)
  const [missing, setMissing] = useState<Partial<Record<Kind, boolean>>>({})

  useEffect(() => {
    let on = true
    for (const l of LINKS.filter((x) => x.file)) {
      void there(l.url).then((ok) => { if (on && ok === false) setMissing((m) => ({ ...m, [l.kind]: true })) })
    }
    return () => { on = false }
  }, [])

  const text = (k: Kind, url: string) => `${pick(`appLink.msg.${k}`)}\n${url}`
  const all = `${pick('appLink.msg.all')}\n\n${MAIN.map((l) => text(l.kind, l.url)).join('\n\n')}`

  async function copy(k: Kind | 'all', value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(k)
      setTimeout(() => setCopied(null), 2500)
    } catch {
      /* no clipboard here: the address is on the screen to copy by hand */
    }
  }

  async function share() {
    try {
      if (Capacitor.isNativePlatform()) {
        const { Share } = await import('@capacitor/share')
        await Share.share({ title: 'Mobile Shop', text: all })
      } else if (navigator.share) {
        await navigator.share({ title: 'Mobile Shop', text: all })
      } else {
        await copy('all', all)
      }
    } catch {
      /* the share sheet was closed */
    }
  }

  const wa = (t: string) => `https://wa.me/?text=${encodeURIComponent(t)}`
  const small = 'tap flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-bold'
  return (
    <section className="card flex flex-col gap-3" data-testid="links-card">
      <div className="flex items-center gap-3">
        <span className="well h-10 w-10 shrink-0 bg-emerald-tint text-emerald-deep"><Send size={20} /></span>
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1"><BiLabel text="appLink.title" size="lg" bold /><Help term="admin.appLink" size="sm" /></span>
          <BiLabel text="appLink.hint" size="sm" tone="text-muted" />
        </div>
      </div>

      {LINKS.map((l) => (
        <div key={l.kind} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3" data-testid={`link-${l.kind}`}>
          <div className="flex items-center gap-3">
            <span className="well h-10 w-10 shrink-0 bg-emerald-tint text-emerald-deep">{l.icon}</span>
            <div className="flex min-w-0 flex-col">
              <span className="font-bold text-ink">{pick(`appLink.${l.kind}.t`)}</span>
              <span className="text-[13px] text-muted">{pick(`appLink.${l.kind}.d`)}</span>
              <span className="truncate text-[13px] text-muted" dir="ltr">{l.url}</span>
            </div>
          </div>
          {missing[l.kind] ? <p className="rounded-xl bg-payable-tint px-3 py-2 text-[13px] font-semibold text-ink" data-testid={`link-${l.kind}-missing`}>{pick('appLink.missing')}</p> : null}
          <div className="flex gap-2">
            {l.file ? (
              <a href={l.url} download className={`${small} border border-line bg-surface text-ink`}>
                <Download size={18} /> {pick('appLink.download')}
              </a>
            ) : (
              <button type="button" onClick={() => openExternal(l.url)} className={`${small} border border-line bg-surface text-ink`}>
                <ExternalLink size={18} /> {pick('appLink.open')}
              </button>
            )}
            <a href={wa(text(l.kind, l.url))} target="_blank" rel="noopener noreferrer" className={`${small} bg-wa-fill text-white`}>
              <MessageCircle size={18} /> WhatsApp
            </a>
            <button type="button" onClick={() => copy(l.kind, l.url)} className={`${small} border border-line bg-surface text-ink`}>
              {copied === l.kind ? <Check size={18} /> : <Copy size={18} />} {pick(copied === l.kind ? 'appLink.copied' : 'appLink.copy')}
            </button>
          </div>
        </div>
      ))}

      <div className="grid grid-cols-2 gap-2">
        <a href={wa(all)} target="_blank" rel="noopener noreferrer" className="tap flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-wa-fill px-3 text-center text-[13px] font-bold text-white" data-testid="links-all-wa">
          <MessageCircle size={20} /> {pick('appLink.allWa')}
        </a>
        <button type="button" onClick={share} className="tap flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-center text-[13px] font-bold text-ink" data-testid="links-all-share">
          {copied === 'all' ? <Check size={20} /> : <Share2 size={20} />} {pick(copied === 'all' ? 'appLink.copied' : 'appLink.allShare')}
        </button>
      </div>
      <BiLabel text="appLink.keyNote" size="sm" tone="text-muted" />
    </section>
  )
}
