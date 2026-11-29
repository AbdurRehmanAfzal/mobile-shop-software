/** Keeps the stored login up to date (owner 2026-11-27, ADR-146): what the owner switched off for
 *  a staff member reaches that person's app when it is opened or comes back to the front. The
 *  server decides on every request anyway; this only makes the screens follow without a new login.
 *  Offline or failing, the stored login stays as it is. */

import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { get } from './api'
import { useAuth, type MeOut } from './auth'

const EVERY = 60_000
let last = 0

async function refresh(qc: QueryClient) {
  const st = useAuth.getState()
  if (!st.accessToken || !navigator.onLine || Date.now() - last < EVERY) return
  last = Date.now()
  try {
    const me = await get<MeOut>('/api/v1/me')
    const old = useAuth.getState().me
    // the same person still logged in: a logout or another login in between is left alone
    if (old?.user.id !== me.user.id) return
    useAuth.getState().setMe(me)
    // what this login may see changed: what the phone kept from before (also for offline use) was
    // loaded under the old rule, so it is dropped and the open screen asks the server again
    const was = old.user.caps
    if (was && [...was].sort().join() !== [...(me.user.caps ?? [])].sort().join()) {
      try { localStorage.removeItem('mobileshop.cache') } catch { /* private mode */ }
      void qc.resetQueries()
    }
  } catch { /* the next time */ }
}

export function useMeRefresh() {
  const qc = useQueryClient()
  useEffect(() => {
    void refresh(qc)
    const seen = () => { if (document.visibilityState === 'visible') void refresh(qc) }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [qc])
}
