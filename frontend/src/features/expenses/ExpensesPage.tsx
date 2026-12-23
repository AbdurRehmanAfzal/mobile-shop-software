import DownloadButton from '@/components/DownloadButton'
import { BarChart3, HandCoins, Lock, Pencil, Plus, Tags, Trash2, Users, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import ListView, { amt, type Col } from '@/components/ListView'
import RemoveSheet from '@/components/RemoveSheet'
import BillActions from '@/features/more/BillActions'
import { useAuth, useCan } from '@/lib/auth'
import { BtnText, Chip, ErrorText, fmtDate, KV, List, Loading, MoneyText, PageHeader, Row, Sheet } from '@/components/ui'
import { api, get, post } from '@/lib/api'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import { isoDay, withCur } from '@/lib/format'
import { PeriodPicker, type PeriodKey } from './period'
import DayCloses from './DayCloses'
import { StaffMoney, StaffPicker } from './Staff'
import SharePicker, { NOBODY, whoseBody, whoseOk, type Whose } from './SharePicker'

interface Category { id: string; key: string; name: string; name_ur: string | null; is_global: boolean }
interface Share { partner_id: string; partner_name: string | null; amount: string }
interface Expense { id: string; no: string; category_id: string; cash_account_id: string; party_id: string | null; staff_user_id: string | null; partner_id: string | null; partner_name: string | null; shares?: Share[]; staff?: string | null; paid_by?: string | null; paid_by_name?: string | null; notes: string | null; category_name: string | null; category_key: string; amount: string; date: string; description: string | null; staff_name: string | null; party_name: string | null; status: string }
interface Partner { id: string; name: string; share_pct?: string | null }
interface Preview { opening: string; cash_in: string; cash_out: string; expected: string; closed: boolean }

const PERIODS: PeriodKey[] = ['all', 'today', 'yesterday', 'month', 'last', 'custom']

export default function ExpensesPage() {
  const { pick, ur } = useLang()
  const { data: cats } = useGet<Category[]>(['exp-cats'], '/api/v1/expenses/categories')
  // ADR-169: a shop with partners marks whose expense it is; a shop without sees none of this
  const { data: partners } = useGet<Partner[]>(['partners', 'list'], '/api/v1/partners')
  const [whose, setWhose] = useState<Whose>(NOBODY)
  // ADR-173: the list is filtered by the server — period, category, partner (kept in the address
  // so the figures page can open exactly these entries)
  const [params, setParams] = useSearchParams()
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const cat = params.get('cat') ?? ''
  const only = params.get('partner') ?? ''
  const setFilter = (next: Record<string, string>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) { if (v) p.set(k, v); else p.delete(k) }
    setParams(p, { replace: true })
  }
  const query = [from ? `date_from=${from}` : '', to ? `date_to=${to}` : '', cat ? `category_id=${cat}` : '', only ? `partner_id=${only}` : '', from || to || cat ? 'limit=500' : ''].filter(Boolean).join('&')
  const { data, isLoading } = useGet<Expense[]>(['expenses', query], `/api/v1/expenses${query ? `?${query}` : ''}`)
  const { data: preview } = useGet<Preview>(['day-preview'], '/api/v1/expenses/day-close/preview')
  const [adding, setAdding] = useState(false)
  const [closing, setClosing] = useState(false)
  const [catId, setCatId] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [date, setDate] = useState(isoDay(0))
  const [counted, setCounted] = useState('')
  const create = useDocMutation<Record<string, unknown>, Expense>('POST', () => '/api/v1/expenses', undefined, { kind: 'expense', label: (b) => `${pick('more.expenses')} · ${withCur(Number((b as { amount?: number }).amount ?? 0).toLocaleString('en-US'))}` })
  const edit = useDocMutation<Record<string, unknown> & { id: string }, Expense>('PUT', (i) => `/api/v1/expenses/${i.id}`, ({ id: _id, ...body }) => body)
  const [current, setCurrent] = useState<Expense | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<Expense | null>(null)
  // ADR-090: the owner / manager edit and delete (the server checks it too)
  const role = useAuth((s) => s.me?.user.role)
  const canVoid = role === 'owner' || role === 'manager'
  const nav = useNavigate()
  const seeReports = useCan('reports_all') // ADR-146: the figures are a report
  // ADR-179: whose salary it is, and the staff member who paid from his own pocket ('' = the shop's cash)
  const [staff, setStaff] = useState('')
  const [pocket, setPocket] = useState(false)
  const [paidBy, setPaidBy] = useState('')
  const catKey = cats?.find((c) => c.id === catId)?.key ?? ''
  const isPay = catKey === 'salary' || catKey === 'advance'
  const canPocket = !!catId && !isPay && catKey !== 'owner_drawing'
  function reset() {
    setAdding(false)
    setStaff('')
    setPocket(false)
    setPaidBy('')
    setEditingId(null)
    setAmount('')
    setDesc('')
    setWhose(NOBODY)
    setDate(isoDay(0))
  }
  // ADR-191: another screen (Cash & bank) hands an expense over to be corrected: ?edit=<id>.
  // It may be older than the list shows, so it is fetched by itself and kept for the save.
  const [asked, setAsked] = useState<Expense | null>(null)
  const editAsk = params.get('edit')
  useEffect(() => {
    if (!editAsk || !canVoid) return
    void get<Expense>(`/api/v1/expenses/${editAsk}`).then((x) => {
      if (x.status === 'posted') { setAsked(x); startEdit(x) }
    }).catch(() => undefined).finally(() => {
      const p = new URLSearchParams(params)
      p.delete('edit')
      setParams(p, { replace: true })
    })
  }, [editAsk]) // eslint-disable-line react-hooks/exhaustive-deps
  // ADR-194: the salary sheet's "Pay" opens the salary expense on that staff member: ?pay=<ref>&amount=
  const payAsk = params.get('pay')
  useEffect(() => {
    const salary = cats?.find((c) => c.key === 'salary')
    if (!payAsk || !salary || !canVoid) return
    setCatId(salary.id)
    setStaff(payAsk)
    setAmount(params.get('amount') ?? '')
    setAdding(true)
    const p = new URLSearchParams(params)
    p.delete('pay')
    p.delete('amount')
    setParams(p, { replace: true })
  }, [payAsk, cats]) // eslint-disable-line react-hooks/exhaustive-deps
  function startEdit(x: Expense) {
    setCatId(x.category_id)
    setAmount(String(Number(x.amount)))
    setDesc(x.description ?? '')
    setDate(x.date)
    setStaff(x.staff ?? '')
    setPocket(!!x.paid_by)
    setPaidBy(x.paid_by ?? '')
    setWhose(x.shares?.length ? { mode: 'many', partnerId: '', parts: Object.fromEntries(x.shares.map((s) => [s.partner_id, String(Number(s.amount))])) } : { mode: 'one', partnerId: x.partner_id ?? '', parts: {} })
    setEditingId(x.id)
    setCurrent(null)
    setAdding(true)
  }
  const [managing, setManaging] = useState(false)
  const [catEdit, setCatEdit] = useState<Category | null>(null)
  const [catRemove, setCatRemove] = useState<Category | null>(null)
  const [newCatName, setNewCatName] = useState('')
  const [addCatName, setAddCatName] = useState('')
  const renameCat = useDocMutation<{ id: string; name: string }, Category>('PATCH', (i) => `/api/v1/expenses/categories/${i.id}`, (i) => ({ name: i.name }))
  const addCat = useDocMutation<{ name: string }, Category>('POST', () => '/api/v1/expenses/categories')
  const inv = useInvalidate()
  const close = useDocMutation<Record<string, unknown>, unknown>('POST', () => '/api/v1/expenses/day-close')
  const catName = (c: Category) => (ur && c.name_ur ? c.name_ur : c.name)
  const diff = Number(counted || 0) - Number(preview?.expected ?? 0)
  const whoLine = (e: Expense) => (e.shares?.length ? e.shares.map((s) => `${s.partner_name ?? ''} ${Number(s.amount).toLocaleString('en-US')}`).join(' + ') : e.partner_name ?? '')
  const catOf = (e: Expense) => { const c = cats?.find((x) => x.key === e.category_key); return (c && catName(c)) || e.category_name }
  const cols: Col<Expense>[] = [
    { key: 'category', label: 'expense.category', get: catOf },
    { key: 'amount', label: 'lv.c.amount', get: (e) => amt(e.amount), money: 'give' },
    { key: 'date', label: 'lv.c.date', get: (e) => e.date, date: true },
    { key: 'what', label: 'expense.description', get: (e) => e.description },
    { key: 'staff', label: 'stx.staffMember', get: (e) => e.staff_name ?? e.party_name },
    { key: 'partner', label: 'lv.c.partner', get: (e) => whoLine(e), auto: true },
    { key: 'pocket', label: 'lv.c.ownPocket', get: (e) => e.paid_by_name, auto: true },
    { key: 'no', label: 'lv.c.number', get: (e) => e.no, ltr: true, off: true },
    { key: 'notes', label: 'lv.c.note', get: (e) => e.notes, off: true },
  ]
  const tile = 'tap flex min-h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-3 text-sm font-bold'

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="expense.title"
        help={<Help term="expense.page" />}
        right={<DownloadButton path={`/api/v1/exports/expenses${from && to ? `?date_from=${from}&date_to=${to}` : ''}`} name="expenses" />}
      />
      {/* the two things done here, as big buttons in the page (not crowded into the header) */}
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => setAdding(true)} className="tap flex min-h-[72px] items-center gap-3 rounded-3xl bg-expense px-3 text-start text-expense-fg" data-testid="exp-new">
          <span className="well h-11 w-11 shrink-0 bg-surface text-expense-icon"><Plus size={20} /></span>
          <BiLabel text="expense.new" size="md" bold tone="text-current" />
        </button>
        {/* the "?" sits on top of the tile, not inside its button (docs/33) */}
        <div className="relative">
          <button type="button" onClick={() => setClosing(true)} className="tap flex min-h-[72px] w-full items-center gap-3 rounded-3xl border border-line bg-surface px-3 pe-8 text-start text-ink">
            <span className="well h-11 w-11 shrink-0 bg-ground text-ink"><Lock size={20} /></span>
            <BiLabel text="expense.dayClose" size="md" bold tone="text-current" />
          </button>
          <span className="absolute end-1 top-1"><Help term="expense.dayClose" size="sm" /></span>
        </div>
      </div>
      {preview ? (
        <div className="hero grid grid-cols-3 gap-2 p-4">
          {[{ k: 'expense.in', v: preview.cash_in, help: 'expense.in' }, { k: 'expense.out', v: preview.cash_out, help: 'expense.out' }, { k: 'expense.expected', v: preview.expected, help: 'expense.expected' }].map(({ k, v, help }) => (
            <div key={k}>
              <span className="flex items-center gap-1 [&_button]:text-current"><BiLabel text={k} size="sm" tone="text-hero-text/75" /><Help term={help} size="sm" /></span>
              <MoneyText value={v} tone="ink" />
            </div>
          ))}
        </div>
      ) : null}
      {/* ADR-173: the figures, the shop's own categories, the partners — each one tap away */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {seeReports ? (
          <Link to={`/expenses/stats${from && to ? `?from=${from}&to=${to}` : ''}`} className={tile} data-testid="exp-stats">
            <BarChart3 size={18} />{pick('exst.open')}
          </Link>
        ) : null}
        <button type="button" onClick={() => setManaging(true)} className={tile} data-testid="exp-categories">
          <Tags size={18} />{pick('exst.cats')}
        </button>
        {canVoid ? (
          <Link to="/partners" className={tile} data-testid="exp-partners">
            <Users size={18} />{pick('ptn.open')}
          </Link>
        ) : null}
        {canVoid ? (
          <Link to="/staff-pay" className={tile} data-testid="exp-staff-pay">
            <HandCoins size={18} />{pick('spay.open')}
          </Link>
        ) : null}
      </div>
      {canVoid ? <StaffMoney /> : null}
      <PeriodPicker keys={PERIODS} from={from} to={to} onChange={(r) => setFilter({ from: r.from, to: r.to })} />
      <select value={cat} onChange={(e) => setFilter({ cat: e.target.value })} className="h-12 rounded-2xl border border-line bg-surface px-3 font-semibold" aria-label={pick('expense.category')} data-testid="exp-cat-filter">
        <option value="">{pick('exst.allCats')}</option>
        {cats?.map((c) => <option key={c.id} value={c.id}>{catName(c)}</option>)}
      </select>
      {partners?.length ? (
        <div className="pills flex flex-wrap gap-1.5" role="group" aria-label={pick('ptn.whose')} data-testid="exp-by-partner">
          {[{ id: '', name: pick('ptn.everyone') }, ...partners].map((p) => (
            <button key={p.id || 'all'} type="button" aria-pressed={only === p.id} onClick={() => setFilter({ partner: p.id })} className={`tap rounded-full border px-3 py-1.5 text-sm font-bold ${only === p.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`}>{p.name}</button>
          ))}
        </div>
      ) : null}
      {isLoading ? <Loading /> : !data?.length ? (
        <div className="flex flex-col items-center gap-2 py-10 text-muted">
          <span className="well h-14 w-14 rounded-2xl bg-expense-soft text-expense-icon"><Wallet size={24} /></span>
          <BiLabel text={query ? 'exst.none' : 'expense.none'} size="md" align="center" tone="text-muted" />
        </div>
      ) : (
        <ListView
          id="expenses"
          rows={data}
          cols={cols}
          rowKey={(e) => e.id}
          dim={(e) => e.status === 'voided'}
          canOpen={(e) => e.status !== 'voided'}
          onOpen={setCurrent}
          actions={(e) => (e.status !== 'voided' && canVoid ? <BillActions kind="expense" id={e.id} no={e.no} canDelete onEdit={() => startEdit(e)} onDone={() => void inv()} /> : null)}
        >
        {(sorted) => (
        <List>
          {sorted.map((e) => (
            <div key={e.id} className="flex items-center" data-testid="exp-row">
            <div className="min-w-0 flex-1">
            <Row
              title={<span className={e.status === 'voided' ? 'line-through opacity-60' : ''}>{(cats?.find((c) => c.key === e.category_key) && catName(cats.find((c) => c.key === e.category_key)!)) || e.category_name}</span>}
              sub={<span><span dir="ltr">{fmtDate(e.date)}</span>{e.description ? ` · ${e.description}` : ''}{e.staff_name ? ` · ${e.staff_name}` : ''}{e.party_name ? ` · ${e.party_name}` : ''}{whoLine(e) ? ` · ${whoLine(e)}` : ''}{e.paid_by_name ? ` · ${pick('stx.pocketOf').replace('{{name}}', e.paid_by_name)}` : ''}</span>}
              right={<MoneyText value={-Number(e.amount)} />}
              onClick={e.status === 'voided' ? undefined : () => setCurrent(e)}
            />
            </div>
            {/* owner 2026-11-15 (ADR-090): edit / delete an expense entered by mistake from its row */}
            {e.status !== 'voided' && canVoid ? <BillActions kind="expense" id={e.id} no={e.no} canDelete onEdit={() => startEdit(e)} onDone={() => void inv()} /> : null}
            </div>
          ))}
        </List>
        )}
        </ListView>
      )}

      <Sheet open={adding} onClose={reset} title={editingId ? 'crud.editExpense' : 'expense.new'}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1"><BiLabel text="expense.category" size="md" tone="text-muted" /><Help term="expense.category" size="sm" /></span>
            <button type="button" onClick={() => setManaging(true)} className="text-xs font-bold text-emerald">{pick('crud.categories')}</button>
          </div>
          <div className="pills flex flex-wrap gap-1.5">
            {cats?.map((c) => (
              <button key={c.id} type="button" onClick={() => setCatId(c.id)} className={`tap rounded-full border px-3 py-1.5 text-sm font-bold ${catId === c.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`}>
                {catName(c)}
              </button>
            ))}
          </div>
          {isPay ? <StaffPicker value={staff} onChange={setStaff} label={catKey === 'salary' ? 'stx.whoseSalary' : 'stx.whoseAdvance'} help="expense.staffPay" given testid="exp-staff" /> : null}
          <BiInput label="expense.amount" help={<Help term="common.amount" size="sm" />} type="number" inputMode="decimal" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="exp-amount" />
          {partners?.length ? <SharePicker partners={partners} value={whose} onChange={setWhose} amount={amount} drawing={cats?.find((c) => c.id === catId)?.key === 'owner_drawing'} /> : null}
          {canPocket ? (
            <div className="flex flex-col gap-2">
              <span className="flex items-center gap-1"><BiLabel text="stx.paidFrom" size="md" tone="text-muted" /><Help term="expense.paidBy" size="sm" /></span>
              <div className="pills flex flex-wrap gap-1.5">
                {([[false, 'stx.shopCash'], [true, 'stx.staffPocket']] as const).map(([v, k]) => <button key={k} type="button" aria-pressed={pocket === v} onClick={() => { setPocket(v); if (!v) setPaidBy('') }} className={`tap min-h-11 rounded-2xl border px-3.5 text-sm font-bold ${pocket === v ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-ink'}`} data-testid={v ? 'exp-pocket' : 'exp-shop-cash'}>{pick(k)}</button>)}
              </div>
              {pocket ? <><StaffPicker value={paidBy} onChange={setPaidBy} label="stx.whoPaid" testid="exp-paid-by" /><BiLabel text="stx.pocketHint" size="sm" tone="text-muted" /></> : null}
            </div>
          ) : null}
          <BiInput label="common.date" help={<Help term="common.date" size="sm" />} type="date" value={date} max={isoDay(0)} onChange={(e) => setDate(e.target.value)} dir="ltr" data-testid="exp-date" />
          <BiInput label="expense.description" help={<Help term="expense.description" size="sm" />} value={desc} onChange={(e) => setDesc(e.target.value)} />
          <ErrorText error={editingId ? edit.error : create.error} />
          <BiButton
            text="common.save"
            full
            loading={create.isPending || edit.isPending}
            disabled={!catId || !amount || !date || !whoseOk(whose, amount) || (canPocket && pocket && !paidBy)}
            data-testid="exp-save"
            onClick={async () => {
              const body = { category_id: catId, amount: Number(amount), description: desc || undefined, date, ...whoseBody(whose), staff: isPay ? staff || null : null, paid_by: canPocket && pocket ? paidBy : null }
              const old = data?.find((x) => x.id === editingId) ?? (asked?.id === editingId ? asked : undefined)
              // edit = the old expense is cancelled and a corrected one is posted; keep its account and links
              if (old) await edit.mutateAsync({ ...body, id: old.id, cash_account_id: old.cash_account_id, ...(old.staff ? {} : { party_id: old.party_id, staff_user_id: old.staff_user_id }), notes: old.notes })
              else await create.mutateAsync(body)
              reset()
            }}
          />
        </div>
      </Sheet>

      <Sheet open={current !== null} onClose={() => setCurrent(null)} title={{ en: current?.no ?? '', ur: current?.no ?? '' }}>
        {current ? (
          <div className="flex flex-col gap-3">
            <div className="card">
              <KV k="expense.amount" help="common.amount" v={<MoneyText value={current.amount} tone="ink" />} />
              <KV k="common.date" help="common.date" v={<span dir="ltr">{fmtDate(current.date)}</span>} />
              {current.description ? <KV k="expense.description" help="expense.description" v={current.description} /> : null}
              {whoLine(current) ? <KV k="ptn.whose" v={whoLine(current)} /> : null}
              {current.staff ? <KV k="stx.staffMember" v={current.staff_name ?? current.party_name ?? ''} /> : null}
              {current.paid_by_name ? <KV k="stx.whoPaid" v={current.paid_by_name} /> : null}
            </div>
            {canVoid ? (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => startEdit(current)} className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-bold">
                  <Pencil size={16} /> {pick('common.edit')}
                </button>
                <button type="button" onClick={() => { setCancelling(current); setCurrent(null) }} className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-bold text-payable">
                  <Trash2 size={16} /> {pick('crud.cancelExpense')}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Sheet>

      <RemoveSheet
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title="crud.cancelExpense"
        warn="expense"
        reason
        name={cancelling ? <MoneyText value={cancelling.amount} tone="ink" /> : ''}
        onConfirm={async (reason) => {
          await post(`/api/v1/expenses/${cancelling!.id}/void`, { reason })
          await inv()
        }}
      />

      <Sheet open={managing} onClose={() => { setManaging(false); addCat.reset() }} title="crud.categories">
        <div className="mb-2 flex justify-end"><Help term="expense.categories" size="sm" /></div>
        {/* ADR-173: a category of the shop's own — the built-in ones stay as they are */}
        <div className="mb-3 flex flex-col gap-2 rounded-2xl border border-line bg-ground p-3">
          <BiInput label="exst.addCat" value={addCatName} onChange={(e) => setAddCatName(e.target.value)} maxLength={100} data-testid="exp-cat-name" />
          <ErrorText error={addCat.error} />
          <BiButton text="exst.addCatBtn" icon={<Plus size={18} />} full loading={addCat.isPending} disabled={!addCatName.trim()} onClick={async () => { await addCat.mutateAsync({ name: addCatName.trim() }); setAddCatName(''); await inv() }} data-testid="exp-cat-add" />
        </div>
        <List>
          {cats?.map((c) => (
            <div key={c.id} className="flex items-center gap-2 px-3 py-2.5" data-testid="exp-cat-row">
              <span className="min-w-0 flex-1 truncate font-semibold" dir="auto">{catName(c)}</span>
              {c.is_global ? <Chip text="catalogue.builtin" /> : (
                <>
                  <button type="button" aria-label={pick('catalogue.rename')} onClick={() => { setNewCatName(c.name); setCatEdit(c) }} className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 border border-line bg-surface"><Pencil size={16} /><BtnText k={'catalogue.rename'} /></button>
                  <button type="button" aria-label={pick('crud.delete')} onClick={() => setCatRemove(c)} className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-payable"><Trash2 size={16} /><BtnText k={'crud.delete'} /></button>
                </>
              )}
            </div>
          ))}
        </List>
      </Sheet>

      <Sheet open={catEdit !== null} onClose={() => setCatEdit(null)} title="catalogue.rename">
        {catEdit ? (
          <div className="flex flex-col gap-3">
            <BiInput label="catalogue.namePh" help={<Help term="expense.categoryName" size="sm" />} value={newCatName} onChange={(e) => setNewCatName(e.target.value)} autoFocus />
            <ErrorText error={renameCat.error} />
            <BiButton text="common.save" full loading={renameCat.isPending} disabled={!newCatName.trim()} onClick={async () => { await renameCat.mutateAsync({ id: catEdit.id, name: newCatName.trim() }); setCatEdit(null) }} />
          </div>
        ) : null}
      </Sheet>

      <RemoveSheet
        warn="expenseCategory"
        open={catRemove !== null}
        onClose={() => setCatRemove(null)}
        name={catRemove ? catName(catRemove) : ''}
        onConfirm={async () => {
          await api('DELETE', `/api/v1/expenses/categories/${catRemove!.id}`)
          if (catId === catRemove!.id) setCatId('')
          if (cat === catRemove!.id) setFilter({ cat: '' })
          await inv()
        }}
      />

      <Sheet open={closing} onClose={() => setClosing(false)} title="expense.dayClose">
        {preview ? (
          <div className="flex flex-col gap-3">
            <div className="card">
              <KV k="expense.opening" help="expense.opening" v={<MoneyText value={preview.opening} tone="ink" />} />
              <KV k="expense.in" help="expense.in" v={<MoneyText value={preview.cash_in} tone="ink" />} />
              <KV k="expense.out" help="expense.out" v={<MoneyText value={preview.cash_out} tone="ink" />} />
              <KV k="expense.expected" help="expense.expected" v={<MoneyText value={preview.expected} tone="ink" size="lg" />} />
            </div>
            {preview.closed ? <BiLabel text="expense.alreadyClosed" size="md" bold tone="text-emerald-deep" align="center" /> : (
              <>
                <BiInput label="expense.counted" help={<Help term="expense.counted" size="sm" />} type="number" inputMode="decimal" min={0} value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus />
                {counted !== '' ? <KV k="expense.difference" help="expense.difference" v={<MoneyText value={diff} />} /> : null}
                <ErrorText error={close.error} />
                <BiButton text="expense.dayClose" full loading={close.isPending} disabled={counted === ''} onClick={async () => { await close.mutateAsync({ counted: Number(counted) }); setCounted(''); setClosing(false) }} />
              </>
            )}
            {/* ADR-177: the closed days — seen again, counted again, opened again */}
            <DayCloses canChange={canVoid} />
            {/* ADR-188: every account at once, and every day's opening and closing */}
            {canVoid ? <BiButton text="cd.allDays" variant="secondary" size="md" full onClick={() => nav('/more/cash?tab=days')} /> : null}
          </div>
        ) : <Loading />}
      </Sheet>
    </div>
  )
}
