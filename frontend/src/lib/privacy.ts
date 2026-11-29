/** The owner's PIN lock in the app (owner 2026-11-27, ADR-147). The server decides what is locked
 *  and whether an unlock counts; the app only holds the unlock it was given — in memory, never in
 *  storage — sends it with each request (X-Unlock) and forgets it when its time is up, on "Lock
 *  now", on logout and on a page refresh. Each tab has its own. */

import { create } from 'zustand'

interface PrivacyState {
  token: string | null
  /** when the unlock ends (ms) */
  until: number
  /** the PIN box is asked for (a tap on a masked value, a lock chip, or a refused request) */
  ask: boolean
  setAsk: (v: boolean) => void
  open: (token: string, untilIso: string) => void
  close: () => void
}

let timer: ReturnType<typeof setTimeout> | undefined

export const usePrivacy = create<PrivacyState>()((set, get) => ({
  token: null,
  until: 0,
  ask: false,
  setAsk: (ask) => set({ ask }),
  open: (token, untilIso) => {
    const until = new Date(untilIso).getTime()
    clearTimeout(timer)
    timer = setTimeout(() => get().close(), Math.max(0, until - Date.now()))
    set({ token, until, ask: false })
  },
  close: () => {
    clearTimeout(timer)
    if (get().token) set({ token: null, until: 0 })
  },
}))

/** the unlock to send with a request, while it still counts */
export function unlockToken(): string | null {
  const s = usePrivacy.getState()
  return s.token && Date.now() < s.until ? s.token : null
}

/** is an unlock held right now (what was loaded under it must not be kept on the phone) */
export const isUnlocked = () => unlockToken() !== null
