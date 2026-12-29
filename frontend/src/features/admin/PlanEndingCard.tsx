/** The renewal invoice on WhatsApp by itself before a package ends (owner 2026-12-28, ADR-204):
 *  who gets it next and what went out lately — the server's (`plan/ending_wa.py`). With the
 *  WhatsApp Cloud API set on the server the messages go by themselves; without it each one waits
 *  here for one tap. The days are set in Billing settings. */

import { BellRing, Check, MessageCircle } from 'lucide-react'
import { BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { fmtDate, fmtDateTime } from '@/components/ui'
import ListView, { type Col } from '@/components/ListView'
import { api } from '@/lib/api'
import { useGet, useInvalidate } from '@/lib/queries'

interface Soon { shop_id: string; shop: string; plan: string; days_left: number; on: string; queued_at: string | null }
interface Sent { id: string; shop: string | null; to: string; status: string; error: string | null; link: string | null; at: string; sent_at: string | null }
interface Out { days: number; trial_days: number; auto: boolean; has_home: boolean; soon: Soon[]; recent: Sent[] }

export default function PlanEndingCard() {
  const { pick } = useLang()
  const inv = useInvalidate()
  const { data } = useGet<Out>(['plan-ending'], '/api/v1/admin/plan-ending')
  if (!data) return null
  const off = !data.days && !data.trial_days
  const waiting = data.recent.filter((m) => m.status === 'queued' || m.status === 'failed')
  const done = async (id: string) => { await api('POST', `/api/v1/admin/plan-ending/${id}/sent`); inv('plan-ending') }
  // ADR-208: both lists as cards or a table; the table's button is the card's own WhatsApp link
  const waitCols: Col<Sent>[] = [
    { key: 'shop', label: 'lv.c.shop', get: (m) => m.shop },
    { key: 'date', label: 'lv.c.date', get: (m) => m.at, cell: (m) => <span className="num" dir="ltr">{fmtDateTime(m.at)}</span>, main: 0 },
    { key: 'phone', label: 'lv.c.phone', get: (m) => m.to, ltr: true },
    { key: 'status', label: 'lv.c.status', get: (m) => m.status },
    { key: 'why', label: 'lv.c.why', get: (m) => (m.error ? m.error.slice(0, 60) : null), auto: true },
  ]
  const sendBtn = (m: Sent) => (m.link ? (
    <a href={m.link} target="_blank" rel="noopener noreferrer" onClick={(e) => { e.stopPropagation(); void done(m.id) }} aria-label={pick('pend.send')} title={pick('pend.send')} className="tap inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-wa-fill text-white">
      <MessageCircle size={16} />
    </a>
  ) : null)
  const soonCols: Col<Soon>[] = [
    { key: 'shop', label: 'lv.c.shop', get: (s) => s.shop },
    { key: 'daysLeft', label: 'lv.c.daysLeft', get: (s) => s.days_left, num: true, main: 0 },
    { key: 'endsOn', label: 'lv.c.endsOn', get: (s) => s.on, date: true },
    { key: 'plan', label: 'lv.c.plan', get: (s) => s.plan },
    { key: 'lastSent', label: 'lv.c.lastSent', get: (s) => s.queued_at, date: true, auto: true },
  ]
  return (
    <section className="card flex flex-col gap-2" data-testid="plan-ending">
      <span className="flex items-center gap-1"><BellRing size={18} className="text-emerald-deep" /><BiLabel text="pend.title" size="md" bold /><Help term="admin.planEnding" size="sm" /></span>
      <span className="text-sm text-muted" data-testid="plan-ending-rule">
        {off ? pick('pend.off') : pick('pend.rule').replace('{{n}}', String(data.days)).replace('{{t}}', String(data.trial_days))}
      </span>
      <span className={`text-xs font-bold ${data.auto ? 'text-emerald-deep' : 'text-receivable'}`}>{pick(data.auto ? 'pend.auto' : 'pend.byHand')}</span>
      {waiting.length ? (
        <div className="flex flex-col divide-y divide-line">
          <BiLabel text="pend.waiting" size="sm" bold />
          <ListView id="control-plan-ending-wait" bare rows={waiting} cols={waitCols} rowKey={(m) => m.id} actions={sendBtn}>
          {(list) => <div className="flex flex-col divide-y divide-line">{list.map((m) => (
            <div key={m.id} className="flex items-center gap-2 py-2" data-testid="plan-ending-wait">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold">{m.shop ?? '-'}</span>
                <span className="num text-xs text-muted" dir="ltr">{fmtDateTime(m.at)}{m.error ? ` · ${m.error.slice(0, 60)}` : ''}</span>
              </span>
              {m.link ? (
                <a href={m.link} target="_blank" rel="noopener noreferrer" onClick={() => void done(m.id)} className="tap flex min-h-11 items-center gap-1.5 rounded-xl bg-wa-fill px-3 text-sm font-bold text-white" data-testid="plan-ending-send">
                  <MessageCircle size={16} /> {pick('pend.send')}
                </a>
              ) : null}
            </div>
          ))}</div>}
          </ListView>
        </div>
      ) : null}
      {data.soon.length ? (
        <div className="flex flex-col divide-y divide-line">
          <BiLabel text="pend.soon" size="sm" bold />
          <ListView id="control-plan-ending-soon" bare rows={data.soon} cols={soonCols} rowKey={(s) => s.shop_id}>
          {(list) => <div className="flex flex-col divide-y divide-line">{list.map((s) => (
            <div key={s.shop_id} className="flex items-center gap-2 py-2 text-sm" data-testid="plan-ending-soon">
              <span className="min-w-0 flex-1 truncate font-bold">{s.shop}</span>
              <span className="num text-xs text-muted" dir="ltr">{pick('pend.left').replace('{{n}}', String(s.days_left))}</span>
              {s.queued_at ? <Check size={16} className="text-emerald-deep" aria-label={pick('pend.queued')} /> : <span className="num text-xs text-muted" dir="ltr">{fmtDate(s.on)}</span>}
            </div>
          ))}</div>}
          </ListView>
        </div>
      ) : <BiLabel text="pend.none" size="sm" tone="text-muted" />}
    </section>
  )
}
