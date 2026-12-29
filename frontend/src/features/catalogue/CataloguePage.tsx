/** More -> Brands & models: add, rename and delete brands, models, storage sizes and colours.
 *  Built-in rows (shared catalogue) are read-only; the shop's own rows can be renamed or deleted. */

import { ListChecks, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { BiButton, BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import ListView, { RowBtn, type Col } from '@/components/ListView'
import RemoveSheet from '@/components/RemoveSheet'
import { BtnText, Chip, ErrorText, List, PageHeader, Sheet } from '@/components/ui'
import { parseStorage, useBrands, useCatalogueEdit, useColours, useModels, useStorages, type CatalogueKind } from '@/lib/queries'
import ModelSpecsSheet from './ModelSpecs'
import QuickAdd from './QuickAdd'

interface RowData { id: string; name: string; is_global: boolean; sub?: string }

export default function CataloguePage() {
  const { pick } = useLang()
  const [tab, setTab] = useState<CatalogueKind>('brands')
  const [brandId, setBrandId] = useState('')
  const [editing, setEditing] = useState<RowData | null>(null)
  const [error, setError] = useState<unknown>(null)
  const edit = useCatalogueEdit()
  const { data: brands } = useBrands()
  const { data: models } = useModels(brandId || undefined)
  const { data: storages } = useStorages()
  const { data: colours } = useColours()

  const rows: RowData[] =
    tab === 'brands' ? (brands ?? []).map((b) => ({ id: b.id, name: b.name, is_global: b.is_global, sub: `${b.model_count}` }))
    : tab === 'models' ? (brandId ? (models ?? []).filter((m) => m.brand_id === brandId) : [])
    : tab === 'storages' ? storages ?? []
    : colours ?? []

  const [removing, setRemoving] = useState<RowData | null>(null)
  const [specsOf, setSpecsOf] = useState<RowData | null>(null) // ADR-208: a model's details, built-in ones too
  const specsBtn = (r: RowData) => (tab === 'models' ? <RowBtn Icon={ListChecks} label="catalogue.specs" onClick={() => setSpecsOf(r)} testid="model-specs-open" /> : null)
  function remove(r: RowData) {
    setError(null)
    setRemoving(r)
  }

  const cols: Col<RowData>[] = [
    { key: 'name', label: 'lv.c.name', get: (r) => r.name },
    ...(tab === 'brands' ? [{ key: 'models', label: 'catalogue.models', get: (r: RowData) => Number(r.sub ?? 0), num: true }] : []),
    { key: 'made', label: 'lv.c.kind', get: (r) => pick(r.is_global ? 'catalogue.builtin' : 'lv.own') },
  ]

  // one "?" on the first built-in row explains them all (docs/33)
  const firstBuiltin = rows.find((r) => r.is_global)?.id
  const addPlaceholder = tab === 'storages' ? 'catalogue.storagePh' : 'catalogue.namePh'
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="catalogue.title" help={<Help term="catalogue.page" />} />
      <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
      <BiSegmented<CatalogueKind>
        value={tab}
        onChange={(t) => { setTab(t); setError(null) }}
        options={[
          { value: 'brands', text: 'catalogue.brands' },
          { value: 'models', text: 'catalogue.models' },
          { value: 'storages', text: 'catalogue.storages' },
          { value: 'colours', text: 'catalogue.colours' },
        ]}
      />
      </div>
      {tab === 'brands' ? <Help term="catalogue.brands" size="sm" /> : tab === 'models' ? <Help term="catalogue.models" size="sm" /> : tab === 'storages' ? <Help term="catalogue.storages" size="sm" /> : <Help term="catalogue.colours" size="sm" />}
      </div>
      {tab === 'models' ? (
        <div>
          <span className="mb-1.5 flex items-center gap-1"><BiLabel text="catalogue.pickBrand" size="md" tone="text-muted" /><Help term="catalogue.pickBrand" size="sm" /></span>
          <div className="pills flex flex-wrap gap-1.5">
            {brands?.map((b) => (
              <button key={b.id} type="button" onClick={() => setBrandId(b.id)} className={`tap rounded-full border px-3 py-1.5 text-sm font-bold ${brandId === b.id ? 'border-ink bg-ink text-ground' : 'border-line bg-surface text-muted'}`}>
                {b.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {tab !== 'models' || brandId ? (
        <QuickAdd
          key={tab + brandId}
          label="catalogue.new"
          placeholder={addPlaceholder}
          valid={(v) => (tab === 'storages' ? parseStorage(v) !== null : v.trim().length > 0)}
          onAdd={(v) =>
            tab === 'storages' ? edit.add('storages', parseStorage(v)!)
            : tab === 'models' ? edit.add('models', { brand_id: brandId, name: v })
            : edit.add(tab, { name: v })
          }
        />
      ) : null}
      <ErrorText error={error} />
      {rows.length ? (
        <ListView id="catalogue" key={tab + brandId} rows={rows} cols={cols} rowKey={(r) => r.id} actions={(r) => (r.is_global ? specsBtn(r) : <>{specsBtn(r)}<RowBtn Icon={Pencil} label="catalogue.rename" tone="text-in" onClick={() => setEditing(r)} /><RowBtn Icon={Trash2} label="catalogue.delete" tone="text-payable" onClick={() => remove(r)} /></>)}>
        {(sorted) => (
        <List>
          {sorted.map((r) => (
            <div key={r.id} className="flex items-center gap-2 px-3 py-2.5">
              <span className="min-w-0 flex-1 truncate font-semibold" dir="auto">{r.name}</span>
              {specsBtn(r)}
              {r.is_global ? (
                <span className="flex items-center gap-1"><Chip text="catalogue.builtin" />{r.id === firstBuiltin ? <Help term="catalogue.builtin" size="sm" /> : null}</span>
              ) : (
                <>
                  <button type="button" aria-label={pick('catalogue.rename')} onClick={() => setEditing(r)} className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 border border-line bg-surface"><Pencil size={16} /><BtnText k={'catalogue.rename'} /></button>
                  <button type="button" aria-label={pick('catalogue.delete')} onClick={() => remove(r)} className="tap inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-payable"><Trash2 size={16} /><BtnText k={'catalogue.delete'} /></button>
                </>
              )}
            </div>
          ))}
        </List>
        )}
        </ListView>
      ) : tab !== 'models' || brandId ? (
        <BiLabel text="common.nothingFound" size="md" tone="text-muted" align="center" className="py-4" />
      ) : null}
      <ModelSpecsSheet model={specsOf} onClose={() => setSpecsOf(null)} />
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="catalogue.rename">
        {editing ? <RenameForm key={editing.id} kind={tab} row={editing} onDone={() => setEditing(null)} /> : null}
      </Sheet>
      {/* ADR-090: what deleting does, with an example */}
      <RemoveSheet open={removing !== null} onClose={() => setRemoving(null)} title="catalogue.delete" warn="catalogue" name={removing?.name ?? ''} onConfirm={async () => { await edit.remove(tab, removing!.id) }} />
    </div>
  )
}

function RenameForm({ kind, row, onDone }: { kind: CatalogueKind; row: RowData; onDone: () => void }) {
  const { pick } = useLang()
  const edit = useCatalogueEdit()
  const [name, setName] = useState(row.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const parsed = kind === 'storages' ? parseStorage(name) : null
  const ok = kind === 'storages' ? parsed !== null : name.trim().length > 0
  return (
    <div className="flex flex-col gap-3">
      <input aria-label={pick('catalogue.namePh')} value={name} onChange={(e) => setName(e.target.value)} dir="auto" className="min-h-14 w-full rounded-2xl border border-line bg-surface px-4 text-lg font-semibold" />
      <ErrorText error={error} />
      <BiButton
        text="common.save"
        full
        loading={busy}
        disabled={!ok}
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            await edit.rename(kind, row.id, parsed ?? { name: name.trim() })
            onDone()
          } catch (e) {
            setError(e)
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}
