/** A demo account and its call (owner 2026-12-28, ADR-204): a shopkeeper rings for a demo, the
 *  provider opens his shop, writes when he will call, and sends him one WhatsApp — the login, the
 *  addresses, until when the demo runs and the call. The words are the server's
 *  (`admin/demo.py`); a password is sent to it only right after the shop was made, to be put into
 *  the words, and never kept. The calls to make are listed on the control room. */

import { CalendarClock, MessageCircle, Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText, fmtDateTime } from '@/components/ui'
import ListView, { type Col } from '@/components/ListView'
import { api } from '@/lib/api'
import { useGet, useInvalidate } from '@/lib/queries'
import { SITE } from './AppLinkCard'

export interface DemoBody { demo_call_at?: string | null; demo_note?: string | null; demo_days?: number | null }
export interface DemoDraft { on: boolean; date: string; time: string; days: string; note: string }
export const DEMO_EMPTY: DemoDraft = { on: false, date: '', time: '16:00', days: '7', note: '' }
interface Msg { text: string; phone: string | null; no: string; lang: string }
interface CallRow { shop_id: string; shop: string; city: string | null; owner: string | null; phone: string | null; at: string; note: string | null; plan: string; days_left: number | null; past: boolean }

/** the day and time typed on this device, as the moment it is */
export function demoAt(d: DemoDraft): string | null {
  if (!d.date) return null
  const at = new Date(`${d.date}T${d.time || '12:00'}`)
  return Number.isNaN(at.getTime()) ? null : at.toISOString()
}

/** what the new-shop form sends for a demo */
export function demoBody(d: DemoDraft): DemoBody {
  if (!d.on) return {}
  return { demo_call_at: demoAt(d), demo_note: d.note.trim() || null, demo_days: Number(d.days) > 0 ? Math.min(90, Number(d.days)) : null }
}

function split(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: '', time: '16:00' }
  const x = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return { date: `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`, time: `${p(x.getHours())}:${p(x.getMinutes())}` }
}

const box = 'min-h-12 w-full rounded-2xl border border-line bg-surface px-3 font-semibold'

function When({ d, set }: { d: DemoDraft; set: (d: DemoDraft) => void }) {
  const { pick } = useLang()
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="flex flex-col gap-1"><BiLabel text="demo.date" size="sm" tone="text-muted" /><input type="date" aria-label={pick('demo.date')} value={d.date} onChange={(e) => set({ ...d, date: e.target.value })} dir="ltr" className={box} data-testid="demo-date" /></label>
      <label className="flex flex-col gap-1"><BiLabel text="demo.time" size="sm" tone="text-muted" /><input type="time" aria-label={pick('demo.time')} value={d.time} onChange={(e) => set({ ...d, time: e.target.value })} dir="ltr" className={box} data-testid="demo-time" /></label>
    </div>
  )
}

/** on the new-shop form: is it a demo, and when is the call */
export function DemoFields({ value, onChange }: { value: DemoDraft; onChange: (d: DemoDraft) => void }) {
  const { pick } = useLang()
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3" data-testid="demo-fields">
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={value.on} onChange={(e) => onChange({ ...value, on: e.target.checked })} className="h-5 w-5 accent-emerald" data-testid="demo-on" />
        <span className="flex flex-1 items-center gap-1"><CalendarClock size={18} className="text-emerald-deep" /><BiLabel text="demo.isDemo" size="md" bold /></span>
        <Help term="admin.demo" size="sm" />
      </label>
      {value.on ? (
        <>
          <BiLabel text="demo.hint" size="sm" tone="text-muted" />
          <When d={value} set={onChange} />
          <BiInput label="demo.days" type="number" inputMode="numeric" min={1} max={90} value={value.days} onChange={(e) => onChange({ ...value, days: e.target.value })} className="num" data-testid="demo-days" />
          <BiInput label="demo.note" placeholder={pick('demo.notePh')} value={value.note} onChange={(e) => onChange({ ...value, note: e.target.value })} maxLength={200} data-testid="demo-note" />
        </>
      ) : null}
    </div>
  )
}

/** the WhatsApp of a demo account, written by the server */
export function useDemoMessage(shopId: string | null, password?: string) {
  const [msg, setMsg] = useState<Msg | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!shopId) return
    let live = true
    setError(null)
    api<Msg>('POST', `/api/v1/admin/shops/${shopId}/demo-message`, { password: password || null, site: SITE })
      .then((m) => { if (live) setMsg(m) })
      .catch((e) => { if (live) setError(e) })
    return () => { live = false }
  }, [shopId, password, n])
  return { msg, error, again: () => setN((x) => x + 1) }
}

export function DemoWa({ msg, testid = 'demo-wa' }: { msg: Msg | null; testid?: string }) {
  const { pick } = useLang()
  if (!msg) return null
  return (
    <a href={`https://wa.me/${msg.phone ?? ''}?text=${encodeURIComponent(msg.text)}`} target="_blank" rel="noopener noreferrer" className="tap flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-wa-fill font-bold text-white" data-testid={testid}>
      <MessageCircle size={20} /> {pick('demo.send')}
    </a>
  )
}

/** in a shop's sheet: the call, to set, change or take away, and the WhatsApp again */
export function DemoCallCard({ shop, onSaved }: { shop: { id: string; demo_call_at?: string | null; demo_note?: string | null }; onSaved: (s: never) => void }) {
  const inv = useInvalidate()
  const [d, setD] = useState<DemoDraft>({ ...DEMO_EMPTY, on: true, ...split(shop.demo_call_at), note: shop.demo_note ?? '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  const { msg, again } = useDemoMessage(shop.id)
  const save = async (at: string | null) => {
    setBusy(true)
    setErr(null)
    try {
      const r = await api<never>('PUT', `/api/v1/admin/shops/${shop.id}/demo-call`, { at, note: d.note.trim() || null })
      onSaved(r)
      inv('admin-shops', 'demo-calls')
      again()
      if (!at) setD({ ...DEMO_EMPTY, on: true })
    } catch (e) {
      setErr(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3" data-testid="demo-card">
      <span className="flex items-center gap-1"><CalendarClock size={18} className="text-emerald-deep" /><BiLabel text="demo.title" size="md" bold /><Help term="admin.demoCall" size="sm" /></span>
      {shop.demo_call_at ? <span className="num text-sm font-bold" dir="ltr" data-testid="demo-at">{fmtDateTime(shop.demo_call_at)}</span> : <BiLabel text="demo.none" size="sm" tone="text-muted" />}
      <When d={d} set={setD} />
      <BiInput label="demo.note" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} maxLength={200} />
      <ErrorText error={err} />
      <div className="grid grid-cols-2 gap-2">
        <BiButton text="common.save" variant="secondary" full loading={busy} disabled={!demoAt(d)} onClick={() => void save(demoAt(d))} data-testid="demo-save" />
        {shop.demo_call_at ? <BiButton text="demo.remove" variant="secondary" full disabled={busy} onClick={() => void save(null)} data-testid="demo-remove" /> : null}
      </div>
      <DemoWa msg={msg} />
      <BiLabel text="demo.noPw" size="sm" tone="text-muted" />
    </div>
  )
}

/** on the control room: the demo calls to make, soonest first */
export function DemoCalls() {
  const { pick } = useLang()
  const nav = useNavigate()
  const { data } = useGet<CallRow[]>(['demo-calls'], '/api/v1/admin/demo-calls')
  if (!data?.length) return null
  // ADR-208: cards or a table; the table's buttons are the card's own (open the shop, call)
  const open = (c: CallRow) => nav(`?shop=${c.shop_id}`)
  const tel = (c: CallRow) => (c.phone ? (
    <a href={`tel:${c.phone}`} aria-label={pick('demo.call')} title={pick('demo.call')} onClick={(e) => e.stopPropagation()} className="tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface">
      <Phone size={16} />
    </a>
  ) : null)
  const cols: Col<CallRow>[] = [
    { key: 'shop', label: 'lv.c.shop', get: (c) => c.shop },
    { key: 'callAt', label: 'lv.c.callAt', get: (c) => c.at, cell: (c) => <span className={`num font-bold ${c.past ? 'text-payable' : 'text-emerald-deep'}`} dir="ltr">{fmtDateTime(c.at)}{c.past ? ` · ${pick('demo.missed')}` : ''}</span>, main: 0 },
    { key: 'city', label: 'lv.c.city', get: (c) => c.city },
    { key: 'owner', label: 'lv.c.owner', get: (c) => c.owner },
    { key: 'phone', label: 'lv.c.phone', get: (c) => c.phone, ltr: true },
    { key: 'plan', label: 'lv.c.plan', get: (c) => c.plan },
    { key: 'daysLeft', label: 'lv.c.daysLeft', get: (c) => c.days_left, num: true },
    { key: 'note', label: 'lv.c.note', get: (c) => c.note, auto: true },
  ]
  return (
    <section className="card flex flex-col gap-2" data-testid="demo-calls">
      <span className="flex items-center gap-1"><CalendarClock size={18} className="text-emerald-deep" /><BiLabel text="demo.calls" size="md" bold /><Help term="admin.demoCalls" size="sm" /></span>
      <ListView id="control-demo-calls" bare rows={data} cols={cols} rowKey={(c) => c.shop_id} onOpen={open} actions={tel}>
      {(list) => (
      <div className="divide-y divide-line">
        {list.map((c) => (
          <div key={c.shop_id} className="flex items-center gap-2 py-2.5" data-testid="demo-call-row">
            <button type="button" onClick={() => open(c)} className="tap flex min-w-0 flex-1 flex-col text-start">
              <span className="truncate text-[15px] font-bold">{c.shop}{c.city ? ` · ${c.city}` : ''}</span>
              <span className={`num text-xs font-bold ${c.past ? 'text-payable' : 'text-emerald-deep'}`} dir="ltr">{fmtDateTime(c.at)}{c.past ? ` · ${pick('demo.missed')}` : ''}</span>
              {c.note ? <span className="truncate text-xs text-muted">{c.note}</span> : null}
            </button>
            {c.phone ? (
              <a href={`tel:${c.phone}`} aria-label={pick('demo.call')} className="tap flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface" data-testid="demo-call-tel">
                <Phone size={20} />
              </a>
            ) : null}
          </div>
        ))}
      </div>
      )}
      </ListView>
    </section>
  )
}
