/** Super admin, one customer (owner 2026-12-05, ADR-170): freeze it until the shopkeeper gets in
 *  touch, or open it again. Unlike the bin the customer stays in the lists; nobody of theirs can
 *  sign in while it is frozen, and nothing about it changes. */

import { Snowflake, Unlock } from 'lucide-react'
import { useState } from 'react'
import { BiAlert, BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import { ErrorText, fmtDate } from '@/components/ui'
import { useDocMutation, useInvalidate } from '@/lib/queries'

interface ShopLite { id: string; name: string; frozen_at?: string | null; frozen_reason?: string | null; plan_expires_at?: string | null }

export default function ShopFreezeCard<S extends ShopLite>({ shop, onSaved }: { shop: S; onSaved: (s: S) => void }) {
  const { pick } = useLang()
  const inv = useInvalidate()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [giveBack, setGiveBack] = useState(true)
  const freeze = useDocMutation<{ reason: string | null }, S>('POST', () => `/api/v1/admin/shops/${shop.id}/freeze`)
  const open = useDocMutation<{ give_back_days: boolean }, S>('POST', () => `/api/v1/admin/shops/${shop.id}/unfreeze`)
  const done = (r: S) => { onSaved(r); setAsking(false); setReason(''); inv('admin-shops', 'prov-overview', 'prov-shops') }

  if (shop.frozen_at) {
    return (
      <div className="flex flex-col gap-3 rounded-3xl border-2 border-[#2563EB]/40 bg-[#2563EB]/10 p-4" data-testid="shop-frozen">
        <span className="flex items-center gap-2 text-[#1D4ED8]"><Snowflake size={20} /><BiLabel text="admin.freeze.isFrozen" size="md" bold tone="text-current" /></span>
        <span className="text-sm text-muted">{pick('admin.freeze.since')} <span className="num" dir="ltr">{fmtDate(shop.frozen_at)}</span></span>
        {shop.frozen_reason ? <span className="text-sm">{shop.frozen_reason}</span> : null}
        <BiLabel text="admin.freeze.frozenHint" size="sm" tone="text-muted" />
        {shop.plan_expires_at ? (
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-5 w-5" checked={giveBack} onChange={(e) => setGiveBack(e.target.checked)} data-testid="unfreeze-give-back" />
            {pick('admin.freeze.giveBack')}
          </label>
        ) : null}
        <ErrorText error={open.error} />
        <BiButton text="admin.freeze.open" icon={<Unlock size={20} />} full loading={open.isPending} onClick={async () => done(await open.mutateAsync({ give_back_days: giveBack && !!shop.plan_expires_at }))} data-testid="shop-unfreeze" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3" data-testid="shop-freeze-card">
      {!asking ? (
        <BiButton text="admin.freeze.button" icon={<Snowflake size={20} />} variant="secondary" full onClick={() => setAsking(true)} data-testid="shop-freeze" />
      ) : (
        <div className="flex flex-col gap-3 rounded-3xl border-2 border-[#2563EB]/40 bg-[#2563EB]/10 p-4">
          <BiAlert text="admin.freeze.warn" kind="info" />
          <BiInput label="admin.freeze.reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} data-testid="freeze-reason" />
          <ErrorText error={freeze.error} />
          <div className="grid grid-cols-2 gap-2">
            <BiButton text="common.cancel" variant="secondary" full onClick={() => { setAsking(false); freeze.reset() }} />
            <BiButton text="admin.freeze.confirm" icon={<Snowflake size={20} />} full loading={freeze.isPending} onClick={async () => done(await freeze.mutateAsync({ reason: reason.trim() || null }))} data-testid="freeze-confirm" />
          </div>
        </div>
      )}
    </div>
  )
}
