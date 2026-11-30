/** "A new version of the app is ready" (2026-11-30, ADR-153), in the Android app only. The app
 *  asks the site which build it has when it opens and when it comes back to the front; when the
 *  site's is another one, a card offers to install it. "Update" opens the site's /app.apk in the
 *  phone's browser, which downloads it; installing it over the app keeps the login and the data.
 *  "Later" hides the card until the app is opened again. Nothing is forced: the older app keeps
 *  working with the server. */

import { Capacitor } from '@capacitor/core'
import { DownloadCloud } from 'lucide-react'
import { useEffect, useState } from 'react'
import { APK_URL, APP_BUILD, isNewer, siteBuild } from '@/lib/appVersion'
import { openExternal } from '@/lib/open'
import { BiLabel, useLang } from './Bilingual'

let lastAsked = 0

export default function UpdateNotice({ force }: { force?: boolean }) {
  const { pick, ur, cls } = useLang()
  const [show, setShow] = useState(!!force)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const ask = async () => {
      if (Date.now() - lastAsked < 10 * 60_000) return
      lastAsked = Date.now()
      if (isNewer(APP_BUILD, await siteBuild())) setShow(true)
    }
    void ask()
    const seen = () => { if (document.visibilityState === 'visible') void ask() }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])
  if (!show) return null
  const btn = `tap min-h-11 rounded-xl px-4 font-bold ${ur ? cls('sm') : 'text-sm'}`
  return (
    <div className="fixed inset-x-0 top-0 z-[72] flex justify-center p-2 pt-[max(8px,env(safe-area-inset-top))]" data-testid="update-notice">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink p-3 text-ground shadow-hero">
        <DownloadCloud size={24} className="shrink-0 text-emerald" />
        <span className="flex min-w-0 flex-1 flex-col">
          <BiLabel text="appUpdate.title" size="md" bold tone="text-current" />
          <BiLabel text="appUpdate.hint" size="sm" tone="text-current opacity-80" />
        </span>
        <span className="flex shrink-0 flex-col gap-1.5">
          <button type="button" onClick={() => openExternal(APK_URL)} className={`${btn} bg-emerald text-white`} data-testid="update-now">{pick('appUpdate.now')}</button>
          <button type="button" onClick={() => setShow(false)} className={`${btn} border border-white/30`} data-testid="update-later">{pick('appUpdate.later')}</button>
        </span>
      </div>
    </div>
  )
}
