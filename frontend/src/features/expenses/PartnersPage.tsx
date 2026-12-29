/** Partners (shopkeepers 2026-12-04, ADR-169): a shop run by two or more partners marks each
 *  expense with the partner whose it is — who spent it for the shop, or who took it for himself
 *  (an owner's drawing). This screen is the partners' own: who is a partner, what each has spent
 *  and taken, and each one's ledger. Every figure is the server's (`/partners/summary`,
 *  `/partners/{id}/ledger`); the app only picks the period. */

import { BookOpen, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import FitTable from '@/components/FitTable'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import DownloadButton from '@/components/DownloadButton'
import ListView, { amt, type Col } from '@/components/ListView'
import { BtnText, Empty, ErrorText, Loading, MoneyText, PageHeader, Sheet, fmtDate } from '@/components/ui'
import { api } from '@/lib/api'
import { useCan } from '@/lib/auth'
import { isoDay, withCur } from '@/lib/format'
import { useGet, useInvalidate } from '@/lib/queries'

type M = string
interface Cat { key: string; name: string; name_ur: string | null; amount: M; count: number }
interface Figures { spent: M; took: M; total: M; count: number; last_date: string | null; by_category: Cat[] }
interface PartnerRow extends Figures { id: string; name: string; share_pct: M | null; is_active: boolean; fair_took: M | null; took_over: M | null }
interface Summary { partners: PartnerRow[]; shares_agreed: boolean; unmarked: Figures; totals: Figures }
interface Line { id: string; no: string; date: string; kind: 'spent' | 'took'; category: string; category_ur: string | null; description: string | null; account: string | null; entered_by: string | null; amount: M; whole?: M | null; spent_so_far: M; took_so_far: M }
interface Ledger { partner: { id: string; name: string; share_pct: M | null }; rows: Line[]; spent: M; took: M; total: M; by_category: Cat[] }

type Span = 'month' | 'last' | 'year' | 'all'
const SPANS: Span[] = ['month', 'last', 'year', 'all']
/** the dates of a period, as a query — only which lines the server is asked for */
function spanQuery(s: Span): string {
  const now = new Date()
  const day = (d: Date) => isoDay(0, d)
  if (s === 'all') return ''
  if (s === 'year') return `date_from=${now.getFullYear()}-01-01`
  if (s === 'month') return `date_from=${day(new Date(now.getFullYear(), now.getMonth(), 1))}`
  return `date_from=${day(new Date(now.getFullYear(), now.getMonth() - 1, 1))}&date_to=${day(new Date(now.getFullYear(), now.getMonth(), 0))}`
}

function SpanPicker({ value, onChange }: { value: Span; onChange: (s: Span) => void }) {
  const { pick, ur, cls } = useLang()
  return (
    <div className="pills flex flex-wrap gap-1.5" role="group" aria-label={pick('ptn.span.label')} data-testid="ptn-span">
      {SPANS.map((s) => (
        <button key={s} type="button" aria-pressed={value === s} onClick={() => onChange(s)} className={`tap inline-flex min-h-11 items-center rounded-2xl px-3.5 font-bold ${value === s ? 'bg-ink text-ground' : 'border border-line bg-surface text-ink'} ${ur ? cls('sm') : 'text-sm'}`} data-testid={`ptn-span-${s}`}>
          {pick(`ptn.span.${s}`)}
        </button>
      ))}
    </div>
  )
}

function Fig({ label, value, testid }: { label: string; value: M; testid?: string }) {
  return (
    <div className="rounded-2xl bg-ground px-3 py-2" data-testid={testid}>
      <BiLabel text={label} size="sm" tone="text-muted" />
      <MoneyText value={value} tone="ink" />
    </div>
  )
}

function Cats({ cats }: { cats: Cat[] }) {
  const { ur } = useLang()
  if (!cats.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {cats.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs">
          <span className="font-semibold">{ur && c.name_ur ? c.name_ur : c.name}</span>
          <span className="num text-muted" dir="ltr">{withCur(Number(c.amount).toLocaleString('en-US'))}</span>
        </span>
      ))}
    </div>
  )
}

export default function PartnersPage() {
  const { pick } = useLang()
  const inv = useInvalidate()
  const navigate = useNavigate()
  const manage = useCan('manage_settings')
  const [span, setSpan] = useState<Span>('month')
  const q = spanQuery(span)
  const { data, isLoading } = useGet<Summary>(['partners', 'summary', q], `/api/v1/partners/summary${q ? `?${q}` : ''}`)
  const [form, setForm] = useState<null | { id?: string; name: string; share: string }>(null)
  const [removing, setRemoving] = useState<PartnerRow | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const active = (data?.partners ?? []).filter((p) => p.is_active)
  const past = (data?.partners ?? []).filter((p) => !p.is_active)

  async function save() {
    if (!form) return
    setBusy(true)
    setError(null)
    try {
      const body = { name: form.name.trim(), share_pct: form.share === '' ? null : Number(form.share) }
      if (form.id) await api('PATCH', `/api/v1/partners/${form.id}`, body)
      else await api('POST', '/api/v1/partners', body)
      await inv('partners')
      setForm(null)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  // a partner's buttons, the same on a card and in the table
  const actions = (p: PartnerRow) => (manage && p.is_active ? (
    <>
      <button type="button" aria-label={pick('common.edit')} onClick={() => { setError(null); setForm({ id: p.id, name: p.name, share: p.share_pct != null ? String(Number(p.share_pct)) : '' }) }} className="tap flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface" data-testid="ptn-edit"><Pencil size={16} /></button>
      <button type="button" aria-label={pick('ptn.remove')} onClick={() => { setError(null); setRemoving(p) }} className="tap flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface text-payable" data-testid="ptn-remove"><Trash2 size={16} /></button>
    </>
  ) : null)
  const cols: Col<PartnerRow>[] = [
    { key: 'name', label: 'lv.c.name', get: (p) => p.name },
    { key: 'share', label: 'ptn.share', get: (p) => (p.share_pct != null ? Number(p.share_pct) : null), cell: (p) => (p.share_pct != null ? <span className="num" dir="ltr">{Number(p.share_pct)}%</span> : null), num: true },
    { key: 'spent', label: 'ptn.spent', get: (p) => amt(p.spent), money: true },
    { key: 'took', label: 'ptn.took', get: (p) => amt(p.took), money: true },
    { key: 'total', label: 'ptn.total', get: (p) => amt(p.total), money: true },
    { key: 'lastOn', label: 'lv.c.lastOn', get: (p) => p.last_date, date: true, off: true },
  ]
  const openLedger = (p: PartnerRow) => navigate(`/partners/${p.id}`)

  const card = (p: PartnerRow) => (
    <section key={p.id} className="card flex flex-col gap-3" data-testid="ptn-card">
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-lg font-extrabold">{p.name}</span>
          <span className="text-xs text-muted">
            {p.share_pct != null ? `${pick('ptn.share')}: ${Number(p.share_pct)}%` : pick('ptn.noShare')}
            {!p.is_active ? ` · ${pick('ptn.past')}` : ''}
          </span>
        </span>
        {manage && p.is_active ? <span className="flex shrink-0 gap-1.5">{actions(p)}</span> : null}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Fig label="ptn.spent" value={p.spent} testid="ptn-spent" />
        <Fig label="ptn.took" value={p.took} testid="ptn-took" />
        <Fig label="ptn.total" value={p.total} />
      </div>
      {p.took_over != null && Number(p.took_over) !== 0 ? (
        <div className={`rounded-2xl px-3 py-2 text-sm font-bold ${Number(p.took_over) > 0 ? 'bg-payable-tint text-payable' : 'bg-ok-tint text-ok'}`} data-testid="ptn-fair">
          {pick(Number(p.took_over) > 0 ? 'ptn.tookMore' : 'ptn.tookLess').replace('{{n}}', withCur(Math.abs(Number(p.took_over)).toLocaleString('en-US'))).replace('{{fair}}', withCur(Number(p.fair_took).toLocaleString('en-US')))}
        </div>
      ) : null}
      <Cats cats={p.by_category} />
      <Link to={`/partners/${p.id}`} className="tap inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-bold" data-testid="ptn-ledger">
        <BookOpen size={16} />{pick('ptn.ledger')}{p.count ? <span className="num text-xs text-muted" dir="ltr">{p.count}</span> : null}
      </Link>
    </section>
  )

  return (
    <div className="flex flex-col gap-3" data-testid="partners">
      <PageHeader
        title="ptn.title"
        right={manage ? (
          <button type="button" onClick={() => { setError(null); setForm({ name: '', share: '' }) }} className="tap flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-add-fill px-2 py-1 text-white" data-testid="ptn-add">
            <Plus size={18} />
            <BtnText k="ptn.add" />
          </button>
        ) : undefined}
      />
      <BiLabel text="ptn.hint" size="sm" tone="text-muted" />
      <SpanPicker value={span} onChange={setSpan} />
      {isLoading || !data ? <Loading /> : !data.partners.length ? (
        <div className="flex flex-col items-center gap-2 py-10 text-muted">
          <span className="well h-14 w-14 rounded-2xl bg-ground text-ink"><Users size={24} /></span>
          <BiLabel text={manage ? 'ptn.none' : 'ptn.noneStaff'} size="md" align="center" tone="text-muted" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2" data-testid="ptn-totals">
            <Fig label="ptn.allSpent" value={data.totals.spent} />
            <Fig label="ptn.allTook" value={data.totals.took} />
            <Fig label="ptn.unmarked" value={data.unmarked.total} testid="ptn-unmarked" />
          </div>
          {Number(data.unmarked.total) > 0 ? <BiLabel text="ptn.unmarkedHint" size="sm" tone="text-muted" /> : null}
          {!data.shares_agreed && active.length > 1 ? <BiLabel text="ptn.sharesHint" size="sm" tone="text-muted" /> : null}
          <ListView id="partners" rows={active} cols={cols} rowKey={(p) => p.id} onOpen={openLedger} actions={actions}>
            {(rows) => <div className="grid items-start gap-3 lg:grid-cols-2">{rows.map(card)}</div>}
          </ListView>
          {past.length ? (
            <>
              <BiLabel text="ptn.pastTitle" size="md" bold />
              <ListView id="partners-past" bare rows={past} cols={cols} rowKey={(p) => p.id} onOpen={openLedger}>
                {(rows) => <div className="grid items-start gap-3 lg:grid-cols-2">{rows.map(card)}</div>}
              </ListView>
            </>
          ) : null}
        </>
      )}

      <Sheet open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'ptn.editTitle' : 'ptn.add'}>
        {form ? (
          <div className="flex flex-col gap-3">
            <BiInput label="ptn.name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} autoFocus data-testid="ptn-name" />
            <BiInput label="ptn.shareField" type="number" inputMode="decimal" min={0} max={100} value={form.share} onChange={(e) => setForm({ ...form, share: e.target.value })} className="num" data-testid="ptn-share" />
            <BiLabel text="ptn.shareHelp" size="sm" tone="text-muted" />
            <ErrorText error={error} />
            <BiButton text="common.save" full loading={busy} disabled={form.name.trim().length < 2 || (form.share !== '' && (Number(form.share) < 0 || Number(form.share) > 100))} onClick={save} data-testid="ptn-save" />
          </div>
        ) : null}
      </Sheet>
      <Sheet open={removing !== null} onClose={() => setRemoving(null)} title="ptn.remove">
        {removing ? (
          <div className="flex flex-col gap-3">
            <span className="text-lg font-extrabold">{removing.name}</span>
            <BiLabel text={removing.count ? 'ptn.removeKept' : 'ptn.removeGone'} size="sm" tone="text-muted" />
            <ErrorText error={error} />
            <BiButton text="ptn.remove" variant="danger" full loading={busy} onClick={async () => {
              setBusy(true)
              try { await api('DELETE', `/api/v1/partners/${removing.id}`); await inv('partners'); setRemoving(null) } catch (e) { setError(e) } finally { setBusy(false) }
            }} data-testid="ptn-remove-yes" />
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}

export function PartnerLedgerPage() {
  const { id } = useParams()
  const { pick, ur } = useLang()
  const [span, setSpan] = useState<Span>('month')
  const q = spanQuery(span)
  const { data, isLoading } = useGet<Ledger>(['partners', 'ledger', id, q], id ? `/api/v1/partners/${id}/ledger${q ? `?${q}` : ''}` : null)
  return (
    <div className="flex flex-col gap-3" data-testid="partner-ledger">
      <PageHeader
        title={{ en: data?.partner.name ?? '', ur: data?.partner.name ?? '' }}
        right={id ? <DownloadButton path={`/api/v1/exports/partners/${id}/ledger${q ? `?${q}` : ''}`} name="partner-ledger" compact /> : undefined}
      />
      <BiLabel text="ptn.ledgerHint" size="sm" tone="text-muted" />
      <SpanPicker value={span} onChange={setSpan} />
      {isLoading || !data ? <Loading /> : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Fig label="ptn.spent" value={data.spent} testid="pled-spent" />
            <Fig label="ptn.took" value={data.took} testid="pled-took" />
            <Fig label="ptn.total" value={data.total} />
          </div>
          <Cats cats={data.by_category} />
          {!data.rows.length ? <Empty text="ptn.noLines" /> : (
            <FitTable className="card p-0">
              <table className="w-full text-sm" data-testid="pled-table">
                <thead>
                  <tr className="border-b border-line text-start text-xs text-muted">
                    {['common.date', 'ptn.col.what', 'ptn.col.details', 'ptn.col.amount', 'ptn.col.spentSoFar', 'ptn.col.tookSoFar'].map((k, i) => <th key={k} className={`px-3 py-2 font-semibold ${i > 2 ? 'text-end' : 'text-start'}`}>{pick(k)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id} className="border-b border-line/60 last:border-0" data-testid="pled-row">
                      <td className="whitespace-nowrap px-3 py-2"><span dir="ltr">{fmtDate(r.date)}</span><div className="text-xs text-muted" dir="ltr">{r.no}</div></td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-bold ${r.kind === 'took' ? 'bg-payable-tint text-payable' : 'bg-ok-tint text-ok'}`}>{pick(`ptn.kind.${r.kind}`)}</span>
                        <div className="font-semibold">{ur && r.category_ur ? r.category_ur : r.category}</div>
                      </td>
                      <td className="px-3 py-2 text-muted">{[r.description, r.whole ? `${pick('exst.partOf')} ${Number(r.whole).toLocaleString('en-US')}` : null, r.account, r.entered_by].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="num px-3 py-2 text-end font-bold" dir="ltr">{Number(r.amount).toLocaleString('en-US')}</td>
                      <td className="num px-3 py-2 text-end text-muted" dir="ltr">{Number(r.spent_so_far).toLocaleString('en-US')}</td>
                      <td className="num px-3 py-2 text-end text-muted" dir="ltr">{Number(r.took_so_far).toLocaleString('en-US')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </FitTable>
          )}
        </>
      )}
    </div>
  )
}
