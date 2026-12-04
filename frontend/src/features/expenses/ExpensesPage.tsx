import DownloadButton from '@/components/DownloadButton'
import { Lock, Pencil, Plus, Trash2, Users, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import RemoveSheet from '@/components/RemoveSheet'
import BillActions from '@/features/more/BillActions'
import { useAuth } from '@/lib/auth'
import { BtnText, Chip, ErrorText, fmtDate, KV, List, Loading, MoneyText, PageHeader, Row, Sheet } from '@/components/ui'
import { api, post } from '@/lib/api'
import { useDocMutation, useGet, useInvalidate } from '@/lib/queries'
import {withCur } from '@/lib/format'

interface Category { id: string; key: string; name: string; name_ur: string | null; is_global: boolean }
interface Expense { id: string; no: string; category_id: string; cash_account_id: string; party_id: string | null; staff_user_id: string | null; partner_id: string | null; partner_name: string | null; notes: string | null; category_name: string | null; category_key: string; amount: string; date: string; description: string | null; staff_name: string | null; party_name: string | null; status: string }
interface Partner { id: string; name: string }
interface Preview { opening: string; cash_in: string; cash_out: string; expected: string; closed: boolean }

export default function ExpensesPage() {
  const { pick, ur } = useLang()
  const { data: cats } = useGet<Category[]>(['exp-cats'], '/api/v1/expenses/categories')
  // ADR-169: a shop with partners marks whose expense it is; a shop without sees none of this
  const { data: partners } = useGet<Partner[]>(['partners', 'list'], '/api/v1/partners')
  const [partnerId, setPartnerId] = useState('')
  const [only, setOnly] = useState('')
  const { data, isLoading } = useGet<Expense[]>(['expenses', only], `/api/v1/expenses${only ? `?partner_id=${only}` : ''}`)
  const { data: preview } = useGet<Preview>(['day-preview'], '/api/v1/expenses/day-close/preview')
  const [adding, setAdding] = useState(false)
  const [closing, setClosing] = useState(false)
  const [catId, setCatId] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [counted, setCounted] = useState('')
  const create = useDocMutation<Record<string, unknown>, Expense>('POST', () => '/api/v1/expenses', undefined, { kind: 'expense', label: (b) => `${pick('more.expenses')} · ${withCur(Number((b as { amount?: number }).amount ?? 0).toLocaleString('en-US'))}` })
  const edit = useDocMutation<Record<string, unknown> & { id: string }, Expense>('PUT', (i) => `/api/v1/expenses/${i.id}`, ({ id: _id, ...body }) => body)
  const [current, setCurrent] = useState<Expense | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<Expense | null>(null)
  // ADR-090: the owner / manager edit and delete (the server checks it too)
  const role = useAuth((s) => s.me?.user.role)
  const canVoid = role === 'owner' || role === 'manager'
  function startEdit(x: Expense) {
    setCatId(x.category_id)
    setAmount(String(Number(x.amount)))
    setDesc(x.description ?? '')
    setPartnerId(x.partner_id ?? '')
    setEditingId(x.id)
    setCurrent(null)
    setAdding(true)
  }
  const [managing, setManaging] = useState(false)
  const [catEdit, setCatEdit] = useState<Category | null>(null)
  const [catRemove, setCatRemove] = useState<Category | null>(null)
  const [newCatName, setNewCatName] = useState('')
  const renameCat = useDocMutation<{ id: string; name: string }, Category>('PATCH', (i) => `/api/v1/expenses/categories/${i.id}`, (i) => ({ name: i.name }))
  const inv = useInvalidate()
  const close = useDocMutation<Record<string, unknown>, unknown>('POST', () => '/api/v1/expenses/day-close')
  const catName = (c: Category) => (ur && c.name_ur ? c.name_ur : c.name)
  const diff = Number(counted || 0) - Number(preview?.expected ?? 0)

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="expense.title"
        help={<Help term="expense.page" />}
        right={<DownloadButton path="/api/v1/exports/expenses" name="expenses" />}
      />
      {/* the two things done here, as big buttons in the page (not crowded into the header) */}
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => setAdding(true)} className="tap flex min-h-[72px] items-center gap-3 rounded-3xl bg-expense px-3 text-start text-expense-fg">
          <span className="well h-11 w-11 shrink-0 bg-surface text-expense-icon"><Plus size={22} /></span>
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
      {canVoid ? (
        <Link to="/partners" className="tap flex min-h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-3 text-sm font-bold" data-testid="exp-partners">
          <Users size={18} />{pick('ptn.open')}
        </Link>
      ) : null}
      {partners?.length ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={pick('ptn.whose')} data-testid="exp-by-partner">
          {[{ id: '', name: pick('ptn.everyone') }, ...partners].map((p) => (
            <button key={p.id || 'all'} type="button" aria-pressed={only === p.id} onClick={() => setOnly(p.id)} className={`tap rounded-full border px-3 py-1.5 text-sm font-bold ${only === p.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`}>{p.name}</button>
          ))}
        </div>
      ) : null}
      {isLoading ? <Loading /> : !data?.length ? (
        <div className="flex flex-col items-center gap-2 py-10 text-muted">
          <span className="well h-14 w-14 rounded-2xl bg-expense text-expense-icon"><Wallet size={26} /></span>
          <BiLabel text="expense.none" size="md" align="center" tone="text-muted" />
        </div>
      ) : (
        <List>
          {data.map((e) => (
            <div key={e.id} className="flex items-center">
            <div className="min-w-0 flex-1">
            <Row
              title={<span className={e.status === 'voided' ? 'line-through opacity-60' : ''}>{(cats?.find((c) => c.key === e.category_key) && catName(cats.find((c) => c.key === e.category_key)!)) || e.category_name}</span>}
              sub={<span><span dir="ltr">{fmtDate(e.date)}</span>{e.description ? ` · ${e.description}` : ''}{e.staff_name ? ` · ${e.staff_name}` : ''}{e.party_name ? ` · ${e.party_name}` : ''}{e.partner_name ? ` · ${e.partner_name}` : ''}</span>}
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

      <Sheet open={adding} onClose={() => { setAdding(false); setEditingId(null) }} title={editingId ? 'crud.editExpense' : 'expense.new'}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1"><BiLabel text="expense.category" size="md" tone="text-muted" /><Help term="expense.category" size="sm" /></span>
            <button type="button" onClick={() => setManaging(true)} className="text-xs font-bold text-emerald">{pick('crud.categories')}</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {cats?.map((c) => (
              <button key={c.id} type="button" onClick={() => setCatId(c.id)} className={`tap rounded-full border px-3 py-1.5 text-sm font-bold ${catId === c.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`}>
                {catName(c)}
              </button>
            ))}
          </div>
          {partners?.length ? (
            <div className="flex flex-col gap-1.5" data-testid="exp-partner">
              <BiLabel text={cats?.find((c) => c.id === catId)?.key === 'owner_drawing' ? 'ptn.whoTook' : 'ptn.whose'} size="md" tone="text-muted" />
              <div className="flex flex-wrap gap-1.5">
                {[{ id: '', name: pick('ptn.nobody') }, ...partners].map((p) => (
                  <button key={p.id || 'none'} type="button" aria-pressed={partnerId === p.id} onClick={() => setPartnerId(p.id)} className={`tap rounded-full border px-3 py-1.5 text-sm font-bold ${partnerId === p.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`}>{p.name}</button>
                ))}
              </div>
            </div>
          ) : null}
          <BiInput label="expense.amount" help={<Help term="common.amount" size="sm" />} type="number" inputMode="decimal" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <BiInput label="expense.description" help={<Help term="expense.description" size="sm" />} value={desc} onChange={(e) => setDesc(e.target.value)} />
          <ErrorText error={editingId ? edit.error : create.error} />
          <BiButton
            text="common.save"
            full
            loading={create.isPending || edit.isPending}
            disabled={!catId || !amount}
            onClick={async () => {
              const body = { category_id: catId, amount: Number(amount), description: desc || undefined, partner_id: partnerId || null }
              const old = data?.find((x) => x.id === editingId)
              // edit = the old expense is cancelled and a corrected one is posted; keep its account, date and links
              if (old) await edit.mutateAsync({ ...body, id: old.id, cash_account_id: old.cash_account_id, date: old.date, party_id: old.party_id, staff_user_id: old.staff_user_id, notes: old.notes })
              else await create.mutateAsync(body)
              setAdding(false)
              setEditingId(null)
              setAmount('')
              setDesc('')
              setPartnerId('')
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
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => startEdit(current)} className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-bold">
                <Pencil size={16} /> {pick('common.edit')}
              </button>
              <button type="button" onClick={() => { setCancelling(current); setCurrent(null) }} className="tap flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-bold text-payable">
                <Trash2 size={16} /> {pick('crud.cancelExpense')}
              </button>
            </div>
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

      <Sheet open={managing} onClose={() => setManaging(false)} title="crud.categories">
        <div className="mb-2 flex justify-end"><Help term="expense.categories" size="sm" /></div>
        <List>
          {cats?.map((c) => (
            <div key={c.id} className="flex items-center gap-2 px-3 py-2.5">
              <span className="min-w-0 flex-1 truncate font-semibold" dir="auto">{catName(c)}</span>
              {c.is_global ? <Chip text="catalogue.builtin" /> : (
                <>
                  <button type="button" aria-label={pick('catalogue.rename')} onClick={() => { setNewCatName(c.name); setCatEdit(c) }} className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 border border-line bg-surface"><Pencil size={15} /><BtnText k={'catalogue.rename'} /></button>
                  <button type="button" aria-label={pick('crud.delete')} onClick={() => setCatRemove(c)} className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-payable"><Trash2 size={15} /><BtnText k={'crud.delete'} /></button>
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
                <BiButton text="expense.dayClose" full loading={close.isPending} disabled={counted === ''} onClick={async () => { await close.mutateAsync({ counted: Number(counted) }); setClosing(false) }} />
              </>
            )}
          </div>
        ) : <Loading />}
      </Sheet>
    </div>
  )
}
