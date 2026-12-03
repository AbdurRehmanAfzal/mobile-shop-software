/** The owner's PIN lock on the screen (owner 2026-11-27, ADR-147): the small lock under the shop's
 *  name, the PIN box, and the masked value with its eye. The server decides what is locked; one
 *  right PIN opens every locked area for the minutes the owner chose. The unlock lives in memory
 *  only (`lib/privacy.ts`): time up, "Lock now", logout or a refresh closes it. */

import { useHide } from '@/lib/hide'
import { useQueryClient } from '@tanstack/react-query'
import { Eye, Lock, LockOpen } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BiButton, BiInput, BiLabel, useLang } from './Bilingual'
import Help from './Help'
import { ErrorText, Sheet } from './ui'
import { api, post } from '@/lib/api'
import { useAuth, useLocked, type Cap } from '@/lib/auth'
import { refreshMe } from '@/lib/me'
import { usePrivacy } from '@/lib/privacy'
import { useGet } from '@/lib/queries'

export interface PrivacyState { applies: boolean; manage?: boolean; managers?: boolean; reset?: 'pending' | 'approved' | 'rejected' | null; has_pin?: boolean; areas?: Record<string, boolean>; timeout_min?: number; timeouts?: number[]; locked?: boolean; unlocked_until?: string | null; wait_seconds?: number }

/** the shop's lock as the server sees it; asked for an owner's login and a manager's (the owner
 *  may lock managers too — the server says whether it applies) */
export function usePrivacyState() {
  const owner = useAuth((s) => s.me?.user.role === 'owner' || s.me?.user.role === 'manager')
  return useGet<PrivacyState>(['privacy'], owner ? '/api/v1/privacy' : null)
}

const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

export default function PrivacyLock() {
  const { pick, ur, cls } = useLang()
  const qc = useQueryClient()
  const { data } = usePrivacyState()
  const token = usePrivacy((s) => s.token)
  const until = usePrivacy((s) => s.until)
  const ask = usePrivacy((s) => s.ask)
  const setAsk = usePrivacy((s) => s.setAsk)
  const open = usePrivacy((s) => s.open)
  const close = usePrivacy((s) => s.close)
  const logged = useAuth((s) => !!s.accessToken)
  const shopKey = useAuth((s) => s.activeShopId)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [, tick] = useState(0)
  // ADR-148: a forgotten PIN — ask the provider, then type the code and a new PIN
  const [forgot, setForgot] = useState(false)
  const [code, setCode] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')

  // the lock opened or closed: the login's list and what the screens show follow it. What was
  // loaded while it was open is dropped when it closes, also from the phone's kept copy.
  const was = useRef(token)
  useEffect(() => {
    if (was.current === token) return
    const closed = was.current !== null && token === null
    was.current = token
    void (async () => {
      await refreshMe(qc, true)
      if (closed) {
        try { localStorage.removeItem('mobileshop.cache') } catch { /* private mode */ }
        await qc.resetQueries()
      } else await qc.invalidateQueries()
    })()
  }, [token, qc])
  useEffect(() => { if (!logged) close() }, [logged, close]) // logout
  useEffect(() => {
    if (!token) return
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [token])
  useEffect(() => { if (ask) { setPin(''); setError(null); setForgot(false); setCode(''); setNext(''); setAgain(''); void qc.invalidateQueries({ queryKey: [shopKey, 'privacy'] }) } }, [ask]) // eslint-disable-line react-hooks/exhaustive-deps

  const on = !!data?.applies && !!data.has_pin && Object.values(data.areas ?? {}).some(Boolean)
  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await post<{ token: string; unlocked_until: string }>('/api/v1/privacy/unlock', { pin })
      open(r.token, r.unlocked_until)
      setPin('')
    } catch (e) {
      setError(e)
      setPin('')
    } finally {
      setBusy(false)
    }
  }
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const askReset = () => act(async () => {
    const r = await post<{ reset: PrivacyState['reset'] }>('/api/v1/privacy/forgot')
    qc.setQueryData([shopKey, 'privacy'], (old: PrivacyState | undefined) => (old ? { ...old, reset: r.reset } : old))
  })
  const doReset = () => act(async () => {
    const st = await api<PrivacyState>('POST', '/api/v1/privacy/reset', { code, pin: next })
    qc.setQueryData([shopKey, 'privacy'], st)
    setForgot(false); setCode(''); setNext(''); setAgain('')
  })
  const small = ur ? cls('sm') : 'text-[11px] font-bold lg:text-xs'
  return (
    <>
      {on ? (
        token ? (
          <button type="button" onClick={close} className={`tap inline-flex min-h-7 items-center gap-1 rounded-full bg-emerald-tint px-2.5 text-emerald-deep ${small}`} data-testid="privacy-chip" data-state="open">
            <LockOpen size={13} /><span className="num" dir="ltr">{mmss(until - Date.now())}</span><span>· {pick('privacy.lockNow')}</span>
          </button>
        ) : (
          <button type="button" onClick={() => setAsk(true)} className={`tap inline-flex min-h-7 items-center gap-1 rounded-full bg-ink px-2.5 text-ground ${small}`} data-testid="privacy-chip" data-state="locked">
            <Lock size={13} /><span>{pick('privacy.locked')}</span>
          </button>
        )
      ) : null}
      <Sheet open={ask} onClose={() => setAsk(false)} title="privacy.enterPin">
        {forgot ? (
          <div className="flex flex-col gap-3" data-testid="privacy-forgot">
            {data?.reset === 'approved' ? (
              <>
                <BiLabel text="privacy.resetApproved" size="sm" tone="text-muted" />
                <BiInput label="privacy.resetCode" inputMode="numeric" autoComplete="off" maxLength={12} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} dir="ltr" data-testid="privacy-reset-code" />
                <BiInput label="privacy.newPin" type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={next} onChange={(e) => setNext(e.target.value.replace(/\D/g, ''))} dir="ltr" data-testid="privacy-reset-new" />
                <BiInput label="privacy.newPinAgain" type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={again} onChange={(e) => setAgain(e.target.value.replace(/\D/g, ''))} dir="ltr" data-testid="privacy-reset-again" />
                {next && again && next !== again ? <BiLabel text="privacy.noMatch" size="sm" tone="text-payable" /> : null}
                <ErrorText error={error} />
                <BiButton text="privacy.setPin" full loading={busy} disabled={code.length < 4 || next.length < 4 || next !== again} onClick={() => void doReset()} />
              </>
            ) : (
              <>
                <BiLabel text={data?.reset === 'pending' ? 'privacy.resetPending' : data?.reset === 'rejected' ? 'privacy.resetRejected' : 'privacy.resetHint'} size="md" tone="text-muted" />
                <ErrorText error={error} />
                {data?.reset === 'pending' ? null : <BiButton text="privacy.resetAsk" full loading={busy} onClick={() => void askReset()} />}
              </>
            )}
            <BiButton text="common.back" variant="ghost" full onClick={() => { setForgot(false); setError(null) }} />
          </div>
        ) : (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (pin.length >= 4 && !busy) void submit() }} data-testid="privacy-ask">
          <span className="flex items-center gap-1"><BiLabel text="privacy.enterPinHint" size="sm" tone="text-muted" /><Help term="privacy.unlock" size="sm" /></span>
          <BiInput label="privacy.pin" type="password" inputMode="numeric" autoComplete="off" autoFocus maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} dir="ltr" data-testid="privacy-pin" />
          <ErrorText error={error} />
          <BiButton text="privacy.open" icon={<LockOpen size={20} />} full loading={busy} disabled={pin.length < 4} onClick={() => void submit()} />
          {data?.manage === false ? null : <button type="button" onClick={() => { setForgot(true); setError(null) }} className={`tap self-center underline ${ur ? cls('sm') : 'text-sm font-semibold'} text-muted`} data-testid="privacy-forgot-open">{pick('privacy.forgot')}</button>}
        </form>
        )}
      </Sheet>
    </>
  )
}

/** a value the PIN lock hides: dots and an eye that asks for the PIN (one unlock opens everything) */
export function Masked({ label, testid }: { label?: string; testid?: string }) {
  const { pick, ur, cls } = useLang()
  const setAsk = usePrivacy((s) => s.setAsk)
  const byEye = useHide((h) => h.areas.length > 0) // ADR-167
  const setMenu = useHide((h) => h.setMenu)
  return (
    <button type="button" onClick={() => (byEye ? setMenu(true) : setAsk(true))} aria-label={pick('privacy.show')} className="tap inline-flex min-h-11 items-center gap-2 rounded-2xl border border-line bg-surface px-3 text-ink" data-testid={testid ?? 'privacy-masked'}>
      {label ? <span className={`text-muted ${ur ? cls('sm') : 'text-xs font-bold'}`}>{pick(label)}</span> : null}
      <span className="num tracking-widest" dir="ltr">••••</span>
      <Eye size={16} className="shrink-0" />
    </button>
  )
}

/** a whole page behind the PIN lock (ADR-148: Settings, Staff): the page when it is open, a note
 *  with the eye while it is locked */
export function PinGate({ cap, children }: { cap: Cap; children: ReactNode }) {
  const locked = useLocked(cap)
  if (!locked) return <>{children}</>
  return (
    <div className="card flex flex-col items-start gap-3" data-testid="page-locked">
      <span className="flex items-center gap-2"><Lock size={20} /><BiLabel text="privacy.pageLocked" size="md" bold /></span>
      <BiLabel text="privacy.lockedNote" size="sm" tone="text-muted" />
      <Masked />
    </div>
  )
}
