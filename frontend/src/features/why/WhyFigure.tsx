/** "Why minus?" (shopkeepers 2026-12-15, ADR-178). A shopkeeper who is no accountant sees
 *  "Cash & bank −15,959,700" and thinks he is losing money. The button beside such a figure opens a
 *  sheet that says in plain words: is this a loss or not, how the figure was made step by step, what
 *  the shop really has, and what to do about it — each step with the button that opens the place.
 *  Every amount is the server's (`GET /reports/why`, its steps add up to the card); the app only
 *  chooses the sentence. The sheet has the same English / اردو / Roman switch as every "?". */

import i18next from 'i18next'
import { ChevronRight, CircleAlert, CircleCheck, Lightbulb } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useLang } from '@/components/Bilingual'
import { HELP_LANGS, savedHelpLang, saveHelpLang, type HelpLang } from '@/components/Help'
import { ErrorText, Loading, Sheet, fmtDate } from '@/components/ui'
import { withCur } from '@/lib/format'
import { useGet } from '@/lib/queries'

export type Figure = 'profit' | 'in_hand' | 'cash_bank'
interface Payment { reason: string; document_type: string; document_id: string | null; text: string | null; date: string; account: string; account_ur: string; amount: string }
interface WhyOut {
  figure: Figure; date_from: string; date_to: string; amount: string
  steps: { key: string; amount: string }[]
  margin: string | null
  expenses: { key: string; name: string; name_ur: string | null; amount: string }[]
  losses: { invoice_id: string; device_id: string | null; name: string; date: string; sold: string; cost: string; loss: string }[]
  losses_count: number; losses_total: string
  accounts: { id: string; name: string; name_ur: string; opening: string; balance: string }[]
  biggest: Payment[]
  position: { cash: string; to_get: string; stock: string; to_give: string; other: string; net: string; profit_ever: string | null } | null
}
interface Fix { key: string; to: string; vars?: Record<string, string> }

const num = (v: string | number | null | undefined) => Number(v ?? 0)
const rs = (v: string | number | null | undefined) => withCur(Math.round(Math.abs(num(v))).toLocaleString('en-US'))
const signed = (v: string | number | null | undefined) => `${Math.round(num(v)) < 0 ? '−' : ''}${rs(v)}`
const docTo = (p: Payment) => (!p.document_id ? null
  : p.document_type === 'purchase' ? `/purchases/${p.document_id}`
  : p.document_type === 'invoice' ? `/sales/${p.document_id}`
  : p.document_type === 'repair' ? `/repairs/${p.document_id}`
  : p.document_type === 'expense' ? `/expenses?from=${p.date}&to=${p.date}` : null)

/** the sentence at the top: is it a loss? */
function verdict(d: WhyOut): { key: string; good: boolean; vars: Record<string, string> } {
  const a = num(d.amount)
  const vars = { amount: rs(a), margin: rs(d.margin), expenses: rs(d.expenses.reduce((s, e) => s + num(e.amount), 0)) }
  if (d.figure === 'profit') {
    if (a >= 0) return { key: 'profit.plus', good: true, vars }
    return { key: num(d.margin) < 0 ? 'profit.soldLow' : num(d.margin) === 0 ? 'profit.noMargin' : 'profit.expenses', good: false, vars }
  }
  return { key: `${d.figure}.${a < 0 ? 'minus' : 'plus'}`, good: true, vars }
}

/** what may be wrong, the likeliest first — only what the server's facts speak for */
function fixes(d: WhyOut): Fix[] {
  const step = (k: string) => num(d.steps.find((s) => s.key === k)?.amount)
  const days = `from=${d.date_from}&to=${d.date_to}`
  if (num(d.amount) >= 0) return []
  if (d.figure === 'profit') {
    return [
      ...(d.expenses.length ? [{ key: 'homeExpense', to: `/expenses?${days}` }, { key: 'bigExpense', to: `/expenses?${days}` }] : []),
      ...(d.losses.length ? [{ key: 'wrongCost', to: d.losses[0].device_id ? `/stock/${d.losses[0].device_id}` : `/sales/${d.losses[0].invoice_id}` }] : []),
      { key: 'sellMore', to: '/stock', vars: { amount: rs(d.amount) } },
    ]
  }
  const below = d.accounts.filter((a) => num(a.balance) < 0)
  const above = d.accounts.filter((a) => num(a.balance) > 0)
  return [
    ...(below.length ? [{ key: 'opening', to: '/more/cash' }] : []),
    ...(step('stock') < 0 ? [{ key: 'udhaar', to: '/purchases', vars: { amount: rs(step('stock')) } }] : []),
    ...(num(d.position?.to_get) > 0 ? [{ key: 'received', to: '/khata?f=get', vars: { amount: rs(d.position!.to_get) } }] : []),
    ...(below.length && above.length ? [{ key: 'moved', to: '/more/cash' }] : []),
    { key: 'borrowed', to: '/khata' },
    ...(step('expenses') < 0 ? [{ key: 'twice', to: d.figure === 'in_hand' ? `/expenses?${days}` : '/expenses' }] : []),
  ]
}

function Block({ title, children, testid }: { title: ReactNode; children: ReactNode; testid?: string }) {
  return (
    <section className="flex flex-col gap-2" data-testid={testid}>
      <h3 className="font-extrabold text-ink">{title}</h3>
      {children}
    </section>
  )
}

function Line({ label, value, sub, strong, tone }: { label: ReactNode; value: string; sub?: ReactNode; strong?: boolean; tone?: string }) {
  return (
    <div className={`flex items-start justify-between gap-3 px-3.5 py-2.5 ${strong ? 'bg-ground font-extrabold' : ''}`}>
      <span className="flex min-w-0 flex-col"><span>{label}</span>{sub ? <span className="text-[13px] text-muted">{sub}</span> : null}</span>
      <span className={`num shrink-0 font-bold ${tone ?? 'text-ink'}`} dir="ltr">{value}</span>
    </div>
  )
}

const tone = (v: string | number) => (num(v) < 0 ? 'text-payable' : 'text-emerald-deep')

function Body({ d, lang, onClose }: { d: WhyOut; lang: HelpLang; onClose: () => void }) {
  const fixed = i18next.getFixedT(lang)
  const t = (k: string, vars?: Record<string, string | number>) => fixed(`why.${k}`, vars)
  const ur = lang === 'ur'
  const v = verdict(d)
  const minus = num(d.amount) < 0
  const todo = fixes(d)
  const pos = d.position
  const signs = (x: string) => `${num(x) < 0 ? '−' : '+'} ${rs(x)}`
  const card = 'divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface text-ink'
  return (
    <div className={`flex flex-col gap-5 ${ur ? 'ur text-[15px] leading-[1.9]' : 'text-[15px] leading-snug'}`} dir={ur ? 'rtl' : 'ltr'} lang={ur ? 'ur' : 'en'}>
      <div className="flex flex-col gap-1">
        <span className="font-bold text-muted">{t(`title.${d.figure}`)}{d.figure === 'cash_bank' ? null : <span className="num" dir="ltr"> · {d.date_from === d.date_to ? fmtDate(d.date_from) : `${fmtDate(d.date_from)} – ${fmtDate(d.date_to)}`}</span>}</span>
        <span className={`num self-start text-[32px] leading-none ${minus ? 'text-payable' : 'text-ink'}`} dir="ltr" data-testid="why-amount">{signed(d.amount)}</span>
      </div>

      <div className={`flex items-start gap-3 rounded-2xl px-4 py-3.5 ${v.good ? 'bg-emerald-tint text-emerald-deep' : 'bg-payable-tint text-payable'}`} data-testid="why-verdict" data-kind={v.key}>
        {v.good ? <CircleCheck size={22} className="mt-0.5 shrink-0" /> : <CircleAlert size={22} className="mt-0.5 shrink-0" />}
        <span className="flex min-w-0 flex-col gap-1"><b className="text-[17px]">{t(`verdict.${v.key}.head`, v.vars)}</b><span className="text-ink">{t(`verdict.${v.key}.body`, v.vars)}</span></span>
      </div>

      <Block title={t('how')} testid="why-steps">
        <div className={card}>
          {d.steps.map((s) => <Line key={s.key} label={t(`step.${s.key}`)} sub={s.key === 'opening' && num(s.amount) === 0 ? t('step.openingNone') : undefined} value={num(s.amount) === 0 ? rs(0) : signs(s.amount)} tone={num(s.amount) === 0 ? 'text-payable' : tone(s.amount)} />)}
          <Line label={t('total')} value={signed(d.amount)} strong tone={minus ? 'text-payable' : 'text-ink'} />
        </div>
      </Block>

      {d.figure === 'cash_bank' && d.accounts.length > 1 ? (
        <Block title={t('where')} testid="why-accounts">
          <div className={card}>{d.accounts.map((a) => <Line key={a.id} label={<span dir="auto">{ur ? a.name_ur : a.name}</span>} value={signed(a.balance)} tone={num(a.balance) < 0 ? 'text-payable' : 'text-ink'} />)}</div>
        </Block>
      ) : null}

      {d.figure === 'profit' && d.expenses.length ? (
        <Block title={t('expensesTitle')} testid="why-expenses">
          <div className={card}>{d.expenses.slice(0, 8).map((e) => <Line key={e.key} label={<span dir="auto">{ur && e.name_ur ? e.name_ur : e.name}</span>} value={rs(e.amount)} />)}</div>
        </Block>
      ) : null}

      {d.figure === 'profit' && d.losses.length ? (
        <Block title={t('lossTitle', { n: d.losses_count, amount: rs(d.losses_total) })} testid="why-losses">
          <div className={card}>
            {d.losses.map((l, i) => (
              <Link key={i} to={`/sales/${l.invoice_id}`} onClick={onClose} className="tap block">
                <Line label={<span dir="auto">{l.name}</span>} sub={t('lossLine', { cost: rs(l.cost), sold: rs(l.sold) })} value={`−${rs(l.loss)}`} tone="text-payable" />
              </Link>
            ))}
          </div>
        </Block>
      ) : null}

      {pos && d.figure !== 'profit' ? (
        <Block title={t('real')} testid="why-position">
          <div className={card}>
            <Line label={t('pos.cash')} value={signed(pos.cash)} tone={num(pos.cash) < 0 ? 'text-payable' : 'text-ink'} />
            <Line label={t('pos.stock')} value={`+ ${rs(pos.stock)}`} />
            <Line label={t('pos.to_get')} value={`+ ${rs(pos.to_get)}`} />
            <Line label={t('pos.to_give')} value={`− ${rs(pos.to_give)}`} />
            {num(pos.other) ? <Line label={t('pos.other')} value={signs(pos.other)} /> : null}
            <Line label={t('pos.net')} value={signed(pos.net)} strong tone={tone(pos.net)} />
          </div>
          {pos.profit_ever !== null ? <p className={`rounded-2xl px-4 py-3 font-bold ${num(pos.profit_ever) < 0 ? 'bg-payable-tint text-payable' : 'bg-emerald-tint text-emerald-deep'}`} data-testid="why-ever">{t(num(pos.profit_ever) < 0 ? 'everLoss' : num(pos.profit_ever) === 0 ? 'everZero' : 'everProfit', { amount: rs(pos.profit_ever) })}</p> : null}
          {minus && d.figure === 'cash_bank' ? <p className="text-[13px] text-muted">{t('posNote')}</p> : null}
        </Block>
      ) : null}

      {todo.length ? (
        <Block title={t(d.figure === 'profit' ? 'fixProfit' : 'fixCash')} testid="why-fixes">
          <div className="flex items-start gap-2.5 rounded-2xl bg-gold/15 px-4 py-3 text-ink"><Lightbulb size={20} className="mt-0.5 shrink-0 text-gold-text" /><span>{t(d.figure === 'profit' ? 'ruleProfit' : d.figure === 'in_hand' ? 'ruleInHand' : 'ruleCash')}</span></div>
          <ol className="flex flex-col gap-2">
            {todo.map((f, i) => (
              <li key={f.key} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-ink" data-testid={`why-fix-${f.key}`}>
                <span className="flex items-start gap-2.5"><span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-xs text-ground">{i + 1}</span><span className="flex flex-col gap-0.5"><b>{t(`fix.${f.key}.head`, f.vars)}</b><span>{t(`fix.${f.key}.body`, f.vars)}</span></span></span>
                <Link to={f.to} onClick={onClose} className="tap inline-flex min-h-11 items-center gap-1 self-start rounded-xl bg-emerald-tint px-3.5 font-bold text-emerald-deep">{t(`fix.${f.key}.go`)}<ChevronRight size={16} className="rtl:rotate-180" /></Link>
              </li>
            ))}
          </ol>
        </Block>
      ) : null}

      {minus && d.biggest.length ? (
        <Block title={t('biggest')} testid="why-biggest">
          <p className="text-muted">{t('biggestHint')}</p>
          <div className={card}>
            {d.biggest.map((b, i) => {
              const to = docTo(b)
              const line = <Line label={t(`step.${b.reason}`)} sub={<span dir="auto"><span className="num" dir="ltr">{fmtDate(b.date)}</span> · {ur ? b.account_ur : b.account}{b.text ? ` · ${b.text}` : ''}</span>} value={rs(b.amount)} />
              return to ? <Link key={i} to={to} onClick={onClose} className="tap block">{line}</Link> : <div key={i}>{line}</div>
            })}
          </div>
        </Block>
      ) : null}
    </div>
  )
}

/** the button; sits inside a card that is itself a link, like the "?" does */
export default function WhyFigure({ figure, minus, from, to, onDark = false }: { figure: Figure; minus: boolean; from?: string; to?: string; onDark?: boolean }) {
  const { pick, ur: appUr, roman: appRoman, cls } = useLang()
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<HelpLang>(() => savedHelpLang() ?? (appUr ? 'ur' : appRoman ? 'roman' : 'en'))
  const query = `figure=${figure}${from && to ? `&date_from=${from}&date_to=${to}` : ''}`
  const { data, error } = useGet<WhyOut>(['dashboard', 'why', query], open ? `/api/v1/reports/why?${query}` : null)
  const look = onDark ? 'bg-white/20 text-current' : minus ? 'bg-payable-tint text-payable' : 'bg-ground text-muted'
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true) }}
        className={`tap inline-flex min-h-8 shrink-0 items-center gap-1 self-start rounded-full px-2.5 font-bold ${look} ${appUr ? cls('sm') : 'text-xs'}`}
        data-testid={`why-${figure}`}
      >
        {minus ? <CircleAlert size={14} aria-hidden /> : <Lightbulb size={14} aria-hidden />}{pick(minus ? 'why.askMinus' : 'why.ask')}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={minus ? 'why.askMinus' : 'why.ask'}>
        <div className="flex flex-col gap-4" data-testid="why-sheet">
          <div className="flex gap-1 self-start rounded-full bg-surface p-1" role="group" aria-label={pick('help.language')} dir="ltr">
            {HELP_LANGS.map((l) => (
              <button key={l.key} type="button" aria-pressed={lang === l.key} onClick={() => { setLang(l.key); saveHelpLang(l.key) }} className={`tap h-9 rounded-full px-3.5 font-bold ${lang === l.key ? 'bg-ink text-ground' : 'text-ink'} ${l.key === 'ur' ? 'ur text-[15px]' : 'text-[13px]'}`}>{l.label}</button>
            ))}
          </div>
          {data ? <Body d={data} lang={lang} onClose={() => setOpen(false)} /> : error ? <ErrorText error={error} /> : <Loading />}
        </div>
      </Sheet>
    </>
  )
}
