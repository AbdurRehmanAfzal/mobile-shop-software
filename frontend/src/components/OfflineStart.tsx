/** The offline Android app's first screen (2026-12-20, ADR-196): the shop's server is inside the
 *  app and starts with it. Until it answers, nothing of the app is drawn (every screen asks the
 *  server at once); when it cannot start, its own reason is shown so that it can be sent on. */

import { Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { serverUp, startError } from '@/lib/localServer'
import { BiLabel } from './Bilingual'

const EVERY = 700 // ms between two asks
const GIVE_UP = 3 * 60_000 // a first start copies the database and reads every migration

export default function OfflineStart({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'wait' | 'ready' | 'failed'>('wait')
  const [reason, setReason] = useState('')
  useEffect(() => {
    if (state !== 'wait') return
    let stop = false
    const began = Date.now()
    const ask = async () => {
      if (stop) return
      if (await serverUp()) return setState('ready')
      const why = await startError()
      if (stop) return
      if (why || Date.now() - began > GIVE_UP) {
        setReason(why ?? '')
        return setState('failed')
      }
      window.setTimeout(() => void ask(), EVERY)
    }
    void ask()
    return () => { stop = true }
  }, [state])

  if (state === 'ready') return <>{children}</>
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ground p-6 text-center text-ink" data-testid="offline-start">
      {state === 'wait' ? (
        <>
          <Loader2 size={40} className="animate-spin text-muted" />
          <BiLabel text="offl.starting" size="lg" bold align="center" />
          <BiLabel text="offl.startingHint" size="sm" align="center" tone="text-muted" />
        </>
      ) : (
        <>
          <TriangleAlert size={40} className="text-warn" />
          <BiLabel text="offl.failed" size="lg" bold align="center" />
          <BiLabel text="offl.failedHint" size="sm" align="center" tone="text-muted" />
          <button type="button" className="tap flex min-h-12 items-center gap-2 rounded-xl bg-ink px-5 font-bold text-ground" onClick={() => setState('wait')} data-testid="offline-retry">
            <RefreshCw size={20} />
            <BiLabel text="offl.retry" size="md" bold tone="text-current" />
          </button>
          {reason && (
            <pre dir="ltr" className="max-h-64 w-full max-w-md select-text overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-line p-3 text-left text-xs text-muted" data-testid="offline-reason">{reason}</pre>
          )}
        </>
      )}
    </div>
  )
}
