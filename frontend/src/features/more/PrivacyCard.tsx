/** Settings → Privacy & security (owner 2026-11-27, ADR-147): the owner's security PIN and what it
 *  locks. Everything is off until the owner sets a PIN and switches an area on. The server keeps
 *  the PIN (hashed) and decides; this card only sends the choices, each with the PIN. */

import { useQueryClient } from '@tanstack/react-query'
import { Check, KeyRound, ShieldCheck, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { BiButton, BiInput, BiLabel, BiSegmented } from '@/components/Bilingual'
import Help from '@/components/Help'
import { usePrivacyState, type PrivacyState } from '@/components/PrivacyLock'
import { ErrorText } from '@/components/ui'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { refreshMe } from '@/lib/me'
import { usePrivacy } from '@/lib/privacy'

type CardT = (p: { icon: ReactNode; tone: string; title: string; hint?: string; help?: string; children: ReactNode }) => JSX.Element
type ToggleT = (p: { on: boolean; onChange: (v: boolean) => void; text: string; hint?: string; help?: string }) => JSX.Element
const AREAS = ['profit', 'cost', 'sale_history', 'dealer_totals', 'ledger', 'reports', 'export', 'settings']
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 8)

export default function PrivacyCard({ Card, Toggle }: { Card: CardT; Toggle: ToggleT }) {
  const qc = useQueryClient()
  const shopKey = useAuth((s) => s.activeShopId)
  const owner = useAuth((s) => s.me?.user.role === 'owner')
  const { data } = usePrivacyState()
  const [areas, setAreas] = useState<Record<string, boolean>>({})
  const [timeout, setTimeoutMin] = useState(5)
  const [managers, setManagers] = useState(false) // owner 2026-11-29: managers' logins too
  const [pin, setPin] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [mode, setMode] = useState<'areas' | 'change' | 'remove'>('areas')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (data?.applies) { setAreas(data.areas ?? {}); setTimeoutMin(data.timeout_min ?? 5); setManagers(!!data.managers) } }, [data])
  if (!owner || !data?.applies) return null

  const send = async (method: 'PUT' | 'POST', path: string, body: unknown) => {
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const st = await api<PrivacyState>(method, path, body)
      qc.setQueryData([shopKey, 'privacy'], st)
      // what is locked changed: an unlock held from before ends, and the screens ask again
      usePrivacy.getState().close()
      await refreshMe(qc, true)
      await qc.invalidateQueries()
      setPin(''); setNext(''); setAgain(''); setMode('areas'); setSaved(true)
    } catch (e) {
      setError(e)
      setPin('')
    } finally {
      setBusy(false)
    }
  }
  const pinBox = (label: string, value: string, set: (v: string) => void, testid: string) => (
    <BiInput label={label} type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={value} onChange={(e) => set(digits(e.target.value))} dir="ltr" data-testid={testid} />
  )
  const okNew = next.length >= 4 && next === again

  return (
    <Card icon={<ShieldCheck size={22} />} tone="bg-khata text-khata-fg" title="privacy.title" hint="privacy.hint" help="privacy.card">
      <div className="flex flex-col gap-3" data-testid="privacy-card">
        {!data.has_pin ? (
          <>
            <BiLabel text="privacy.noPin" size="sm" tone="text-muted" />
            {pinBox('privacy.newPin', next, setNext, 'privacy-new')}
            {pinBox('privacy.newPinAgain', again, setAgain, 'privacy-again')}
            {next && again && next !== again ? <BiLabel text="privacy.noMatch" size="sm" tone="text-payable" /> : null}
            <ErrorText error={error} />
            <BiButton text="privacy.setPin" icon={<KeyRound size={20} />} full loading={busy} disabled={!okNew} onClick={() => void send('PUT', '/api/v1/privacy/pin', { pin: next })} />
          </>
        ) : (
          <>
            <BiSegmented<'areas' | 'change' | 'remove'> value={mode} onChange={(m) => { setMode(m); setError(null); setSaved(false) }} options={[{ value: 'areas', text: 'privacy.tabAreas' }, { value: 'change', text: 'privacy.tabChange' }, { value: 'remove', text: 'privacy.tabRemove' }]} />
            {mode === 'areas' ? (
              <>
                <BiLabel text="privacy.areasHint" size="sm" tone="text-muted" />
                {AREAS.map((k) => <Toggle key={k} on={!!areas[k]} onChange={(v) => { setAreas({ ...areas, [k]: v }); setSaved(false) }} text={`privacy.area.${k}`} hint={`privacy.areaHint.${k}`} />)}
                <Toggle on={managers} onChange={(v) => { setManagers(v); setSaved(false) }} text="privacy.managers" hint="privacy.managersHint" />
                <span className="flex items-center gap-1"><BiLabel text="privacy.timeout" size="md" bold /><Help term="privacy.timeout" size="sm" /></span>
                <BiSegmented<string> value={String(timeout)} onChange={(v) => { setTimeoutMin(Number(v)); setSaved(false) }} options={(data.timeouts ?? [1, 2, 5, 10, 15, 30]).map((m) => ({ value: String(m), text: { en: `${m} min`, ur: `${m} منٹ`, roman: `${m} minute` } }))} />
                {pinBox('privacy.pinToSave', pin, setPin, 'privacy-save-pin')}
                <ErrorText error={error} />
                {saved ? <BiLabel text="privacy.saved" size="sm" tone="text-emerald-deep" /> : null}
                <BiButton text="common.save" icon={<Check size={20} />} full loading={busy} disabled={pin.length < 4} onClick={() => void send('PUT', '/api/v1/privacy/areas', { pin, areas, timeout_min: timeout, managers })} />
              </>
            ) : mode === 'change' ? (
              <>
                {pinBox('privacy.currentPin', pin, setPin, 'privacy-current')}
                {pinBox('privacy.newPin', next, setNext, 'privacy-new')}
                {pinBox('privacy.newPinAgain', again, setAgain, 'privacy-again')}
                {next && again && next !== again ? <BiLabel text="privacy.noMatch" size="sm" tone="text-payable" /> : null}
                <ErrorText error={error} />
                <BiButton text="privacy.changePin" icon={<KeyRound size={20} />} full loading={busy} disabled={!okNew || pin.length < 4} onClick={() => void send('PUT', '/api/v1/privacy/pin', { pin: next, current_pin: pin })} />
              </>
            ) : (
              <>
                <BiLabel text="privacy.removeHint" size="sm" tone="text-muted" />
                {pinBox('privacy.currentPin', pin, setPin, 'privacy-current')}
                <ErrorText error={error} />
                <BiButton text="privacy.removePin" icon={<Trash2 size={20} />} variant="danger" full loading={busy} disabled={pin.length < 4} onClick={() => void send('POST', '/api/v1/privacy/pin/remove', { pin })} />
              </>
            )}
          </>
        )}
      </div>
    </Card>
  )
}
