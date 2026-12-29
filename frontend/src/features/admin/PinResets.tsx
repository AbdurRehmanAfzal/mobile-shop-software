/** The provider's control room: shops that forgot their security PIN (owner 2026-11-27, ADR-148).
 *  The provider checks who is asking outside the app (a call, WhatsApp), then approves — the
 *  server makes a one-time code that is shown here once, to pass on — or rejects. The provider
 *  never sees a PIN. */

import { Check, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText, fmtDate } from '@/components/ui'
import ListView, { RowBtn, type Col } from '@/components/ListView'
import { api } from '@/lib/api'
import { useGet, useInvalidate } from '@/lib/queries'

interface Row { id: string; shop_id: string; shop_name: string; name: string; phone: string; status: string; requested_at: string }
interface Done { id: string; status: string; code: string | null; minutes: number | null }

export default function PinResets({ on }: { on: boolean }) {
  const { pick } = useLang()
  const inv = useInvalidate()
  const { data } = useGet<Row[]>(['pin-resets'], on ? '/api/v1/admin/pin-resets?open_only=true' : null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [given, setGiven] = useState<(Done & { who: string }) | null>(null)
  const decide = async (r: Row, action: 'approve' | 'reject') => {
    setBusy(r.id)
    setError(null)
    try {
      const d = await api<Done>('POST', `/api/v1/admin/pin-resets/${r.id}/${action}`)
      if (d.code) setGiven({ ...d, who: `${r.name} · ${r.shop_name}` })
      inv('pin-resets')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(null)
    }
  }
  if (!data?.length && !given) return null
  // ADR-208: cards or a table; the table's buttons are the card's own approve and reject
  const cols: Col<Row>[] = [
    { key: 'person', label: 'lv.c.name', get: (r) => r.name },
    { key: 'shop', label: 'lv.c.shop', get: (r) => r.shop_name },
    { key: 'phone', label: 'lv.c.phone', get: (r) => r.phone, ltr: true, main: 0 },
    { key: 'date', label: 'lv.c.date', get: (r) => r.requested_at, date: true },
  ]
  const acts = (r: Row) => busy === r.id ? null : (
    <>
      <RowBtn Icon={Check} label="admin.pinResetApprove" onClick={() => void decide(r, 'approve')} solid />
      <RowBtn Icon={X} label="admin.pinResetReject" onClick={() => void decide(r, 'reject')} tone="text-del" />
    </>
  )
  return (
    <section className="flex flex-col gap-2" data-testid="pin-resets">
      <span className="flex items-center gap-1"><BiLabel text="admin.pinResets" size="md" bold /><Help term="admin.pinResets" size="sm" /></span>
      {given ? (
        <div className="card flex flex-col gap-1.5 border-emerald" data-testid="pin-reset-code">
          <span className="text-sm font-bold">{given.who}</span>
          <BiLabel text="admin.pinResetCode" size="sm" tone="text-muted" />
          <span className="num text-3xl tracking-[0.2em]" dir="ltr">{given.code}</span>
          <span className="text-xs font-semibold text-muted">{pick('admin.pinResetMinutes').replace('{{n}}', String(given.minutes ?? 30))}</span>
          <button type="button" onClick={() => setGiven(null)} className="tap self-start rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-ground">{pick('admin.pinResetPassed')}</button>
        </div>
      ) : null}
      <ErrorText error={error} />
      {data?.length ? (
        <ListView id="control-pin-resets" bare rows={data} cols={cols} rowKey={(r) => r.id} actions={acts}>
        {(list) => (
        <div className="card divide-y divide-line p-0">
          {list.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <span className="well h-10 w-10 shrink-0 bg-khata-soft text-khata-icon"><ShieldCheck size={18} /></span>
              <span className="flex min-w-0 flex-1 basis-[calc(100%-3.25rem)] flex-col">
                <span className="truncate text-[15px] font-bold">{r.name} · {r.shop_name}</span>
                <span className="text-xs text-muted" dir="ltr">{r.phone} · {fmtDate(r.requested_at)}</span>
              </span>
              <button type="button" disabled={busy === r.id} onClick={() => void decide(r, 'approve')} className="tap ms-[3.25rem] inline-flex items-center gap-1 rounded-full bg-emerald px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60" data-testid="pin-reset-approve"><Check size={14} />{pick('admin.pinResetApprove')}</button>
              <button type="button" disabled={busy === r.id} onClick={() => void decide(r, 'reject')} className="tap inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-bold text-payable disabled:opacity-60" data-testid="pin-reset-reject"><X size={14} />{pick('admin.pinResetReject')}</button>
            </div>
          ))}
        </div>
        )}
        </ListView>
      ) : null}
    </section>
  )
}
