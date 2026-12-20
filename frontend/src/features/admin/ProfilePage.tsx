/** The provider's own profile (owner 2026-12-20, ADR-199): the company, the person behind it, the
 *  services and the logo. What is typed here is printed on what the provider sends a shop — the
 *  renewal invoice and the login card. A line left empty keeps the built-in one. */

import { Building2, Check, ImagePlus, Sparkles, Trash2, UserRound } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { BiButton, BiInput, BiLabel, useLang } from '@/components/Bilingual'
import Help from '@/components/Help'
import { ErrorText, Loading, PageHeader } from '@/components/ui'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { BASE, authHeaders } from '@/lib/files'
import { useGet, useInvalidate } from '@/lib/queries'

type Lang = 'en' | 'ur' | 'roman'
interface Profile {
  name: string; tagline: string; email: string; phone: string; whatsapp: string; address: string; sites: string[]
  person: { name: string; title: string; phone: string; email: string }
  services: Record<Lang, string[]>
  logo: string | null
}
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)

function Card({ icon, title, hint, help, children }: { icon: ReactNode; title: string; hint: string; help: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="well h-10 w-10 shrink-0 bg-emerald-tint text-emerald-deep">{icon}</span>
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1"><BiLabel text={title} size="lg" bold /><Help term={help} size="sm" /></span>
          <BiLabel text={hint} size="sm" tone="text-muted" />
        </div>
      </div>
      {children}
    </section>
  )
}

function Area({ label, value, onChange, rows = 4, ur = false, testid }: { label: string; value: string; onChange: (v: string) => void; rows?: number; ur?: boolean; testid?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <BiLabel text={label} size="sm" bold />
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} dir={ur ? 'rtl' : 'ltr'} className={`w-full rounded-2xl border border-line bg-surface p-3 text-ink ${ur ? 'ur text-sm' : 'text-sm'}`} data-testid={testid} />
    </label>
  )
}

export default function ProfilePage() {
  const me = useAuth((s) => s.me)
  const { data, isLoading } = useGet<Profile>(['provider-profile'], me?.user.is_superuser ? '/api/v1/admin/profile' : null)
  if (me && !me.user.is_superuser) return <Navigate to="/control" replace />
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4" data-testid="provider-profile">
      <PageHeader title="pprof.title" />
      <BiLabel text="pprof.hint" size="sm" tone="text-muted" />
      {isLoading || !data ? <Loading /> : <Form p={data} />}
    </div>
  )
}

function Form({ p }: { p: Profile }) {
  const { pick } = useLang()
  const inv = useInvalidate()
  const input = useRef<HTMLInputElement>(null)
  const [f, setF] = useState(() => ({
    name: p.name, tagline: p.tagline, email: p.email, phone: p.phone, whatsapp: p.whatsapp, address: p.address, sites: p.sites.join('\n'),
    pname: p.person.name, ptitle: p.person.title, pphone: p.person.phone, pemail: p.person.email,
    en: p.services.en.join('\n'), ur: p.services.ur.join('\n'), roman: p.services.roman.join('\n'),
  }))
  const [logo, setLogo] = useState(p.logo)
  const [busy, setBusy] = useState<'save' | 'logo' | null>(null)
  const [ok, setOk] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  useEffect(() => setLogo(p.logo), [p.logo])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setOk(false); setF({ ...f, [k]: e.target.value }) }
  const area = (k: keyof typeof f) => (v: string) => { setOk(false); setF({ ...f, [k]: v }) }

  async function save() {
    setBusy('save'); setErr(null)
    try {
      await api<Profile>('PUT', '/api/v1/admin/profile', {
        name: f.name.trim(), tagline: f.tagline.trim(), email: f.email.trim(), phone: f.phone.trim(), whatsapp: f.whatsapp.trim(), address: f.address.trim(), sites: lines(f.sites),
        person: { name: f.pname.trim(), title: f.ptitle.trim(), phone: f.pphone.trim(), email: f.pemail.trim() },
        services: { en: lines(f.en), ur: lines(f.ur), roman: lines(f.roman) },
      })
      setOk(true)
      await inv('provider-profile')
    } catch (e) { setErr(e) } finally { setBusy(null) }
  }

  async function upload(file: File) {
    setBusy('logo'); setErr(null)
    try {
      const fd = new FormData()
      fd.append('file', await shrink(file), 'logo.png')
      const res = await fetch(`${BASE}/api/v1/admin/profile/logo`, { method: 'POST', headers: authHeaders(), body: fd })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message_en ?? 'Upload failed')
      setLogo(((await res.json()) as Profile).logo)
    } catch (e) { setErr(e) } finally { setBusy(null) }
  }

  return (
    <>
      <Card icon={<Building2 size={20} />} title="pprof.company" hint="pprof.companyHint" help="admin.profileCompany">
        <div className="flex items-center gap-3" data-testid="pprof-logo-box">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-ground">
            {logo ? <img src={logo} alt="" className="max-h-full max-w-full object-contain" data-testid="pprof-logo" /> : <ImagePlus size={24} className="text-muted" />}
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <BiButton text={logo ? 'biz.changeLogo' : 'biz.uploadLogo'} icon={<ImagePlus size={18} />} variant="secondary" loading={busy === 'logo'} onClick={() => input.current?.click()} />
            {logo ? <button type="button" onClick={async () => { await api('DELETE', '/api/v1/admin/profile/logo'); setLogo(null) }} className="tap flex items-center gap-1 self-start text-xs font-bold text-payable"><Trash2 size={14} /> {pick('biz.removeLogo')}</button> : <BiLabel text="pprof.noLogo" size="sm" tone="text-muted" />}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" data-testid="pprof-logo-input" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file) }} />
        </div>
        <BiInput label="pprof.name" value={f.name} onChange={set('name')} maxLength={80} data-testid="pprof-name" />
        <BiInput label="pprof.tagline" value={f.tagline} onChange={set('tagline')} maxLength={120} />
        <div className="grid gap-2 sm:grid-cols-2">
          <BiInput label="pprof.email" type="email" value={f.email} onChange={set('email')} maxLength={120} dir="ltr" data-testid="pprof-email" />
          <BiInput label="pprof.phone" value={f.phone} onChange={set('phone')} maxLength={30} dir="ltr" />
          <BiInput label="pprof.whatsapp" value={f.whatsapp} onChange={set('whatsapp')} maxLength={30} dir="ltr" />
          <BiInput label="pprof.address" value={f.address} onChange={set('address')} maxLength={200} />
        </div>
        <Area label="pprof.sites" value={f.sites} onChange={area('sites')} rows={3} testid="pprof-sites" />
      </Card>

      <Card icon={<UserRound size={20} />} title="pprof.person" hint="pprof.personHint" help="admin.profilePerson">
        <div className="grid gap-2 sm:grid-cols-2">
          <BiInput label="pprof.pname" value={f.pname} onChange={set('pname')} maxLength={80} data-testid="pprof-pname" />
          <BiInput label="pprof.ptitle" value={f.ptitle} onChange={set('ptitle')} maxLength={80} />
          <BiInput label="pprof.pphone" value={f.pphone} onChange={set('pphone')} maxLength={30} dir="ltr" />
          <BiInput label="pprof.pemail" type="email" value={f.pemail} onChange={set('pemail')} maxLength={120} dir="ltr" />
        </div>
      </Card>

      <Card icon={<Sparkles size={20} />} title="pprof.services" hint="pprof.servicesHint" help="admin.profileServices">
        <Area label="pprof.svEn" value={f.en} onChange={area('en')} rows={5} testid="pprof-sv-en" />
        <Area label="pprof.svUr" value={f.ur} onChange={area('ur')} rows={5} ur />
        <Area label="pprof.svRoman" value={f.roman} onChange={area('roman')} rows={5} />
      </Card>

      <ErrorText error={err} />
      <BiButton text={ok ? 'settings.saved' : 'common.save'} icon={<Check size={20} />} full loading={busy === 'save'} disabled={!f.name.trim() || !f.email.trim() || f.phone.trim().length < 5} onClick={() => void save()} data-testid="pprof-save" />
    </>
  )
}

/** a logo bigger than 512 px is scaled down in the browser before upload (papers stay small) */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 512 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    return await new Promise<Blob>((done) => c.toBlob((b) => done(b ?? file), 'image/png'))
  } catch { return file }
}
