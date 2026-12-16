/** The phone's menu (ADR-184): everything the laptop's side panel has, one tap from any screen —
 *  the same list (`app/menu.ts`), drawn as even tiles that fit a thumb. */

import { Home, Languages, LayoutGrid, Moon, Palette, Sun, X, type LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { NavLink } from 'react-router-dom'
import { BiLabel, BiSegmented, useLang } from '@/components/Bilingual'
import { BtnText } from '@/components/ui'
import { setLocale, type Locale } from '@/i18n'
import { useTheme } from '@/lib/theme'
import { useShopMenu } from './menu'

export default function PhoneMenu({ open, onClose, shopName }: { open: boolean; onClose: () => void; shopName: string }) {
  const { pick, ur, roman, cls, dir } = useLang()
  const { jobs, links } = useShopMenu()
  const theme = useTheme((s) => s.theme)
  const setTheme = useTheme((s) => s.setTheme)
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden' // the page behind stays where it was
    window.addEventListener('keydown', esc)
    return () => { document.body.style.overflow = was; window.removeEventListener('keydown', esc) }
  }, [open, onClose])
  if (!open) return null

  const words = `line-clamp-2 w-full font-bold leading-tight [overflow-wrap:anywhere] ${ur ? cls('sm') + ' !leading-snug' : 'text-[12px]'}`
  const tile = (to: string, label: string, Icon: LucideIcon, tone: string, end = false) => (
    <NavLink key={to} to={to} end={end} onClick={onClose} className={({ isActive }) => `tap flex min-h-[84px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border p-1.5 text-center text-ink ${isActive ? 'border-ink bg-ground ring-1 ring-ink' : 'border-line bg-surface'}`}>
      <span className={`well h-10 w-10 shrink-0 ${tone}`}><Icon size={20} strokeWidth={2} /></span>
      <span className={words}>{pick(label)}</span>
    </NavLink>
  )
  const plain = 'border border-line bg-ground text-ink'
  return createPortal(
    <div className="fixed inset-0 z-30 flex bg-ink/50 backdrop-blur-sm print:hidden lg:hidden" dir={dir} onClick={onClose} data-testid="phone-menu-back">
      <div role="dialog" aria-modal="true" aria-label={pick('nav.menu')} onClick={(e) => e.stopPropagation()} className="flex h-full w-[min(360px,92vw)] flex-col gap-3 overflow-y-auto bg-ground px-3 pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))] shadow-hero" data-testid="phone-menu">
        <div className="flex items-center gap-2">
          <span className={`line-clamp-2 min-w-0 flex-1 ${ur ? 'ur text-base font-bold leading-snug' : 'text-base font-extrabold leading-tight'}`}>{shopName}</span>
          <button type="button" aria-label={pick('common.close')} onClick={onClose} className="tap phone-head flex shrink-0 flex-col gap-0.5 items-center justify-center rounded-2xl border border-line bg-surface" data-testid="phone-menu-close"><X size={18} /><BtnText k="common.close" /></button>
        </div>
        <nav className="grid grid-cols-3 gap-2" aria-label={pick('nav.menu')}>
          {tile('/', 'nav.dashboard', Home, 'bg-hero text-hero-text', true)}
          {jobs.map((j) => tile(j.to, j.label, j.Icon, j.tone))}
        </nav>
        <BiLabel text="nav.shopSection" size="sm" bold tone="text-muted" />
        <nav className="grid grid-cols-3 gap-2" aria-label={pick('nav.shopSection')}>
          {links.map((l) => tile(l.to, l.key, l.Icon, plain))}
          {tile('/more', 'nav.allOptions', LayoutGrid, 'bg-emerald text-white', true)}
          {tile('/more/appearance', 'look.title', Palette, plain)}
        </nav>
        <span className="flex items-center gap-1.5 text-muted"><Languages size={16} /><BiLabel text="more.language" size="sm" bold tone="text-muted" /></span>
        <BiSegmented<Locale> value={ur ? 'ur' : roman ? 'roman' : 'en'} onChange={setLocale} options={[{ value: 'ur', text: { en: 'اردو', ur: 'اردو', roman: 'اردو' } }, { value: 'roman', text: { en: 'Roman Urdu', ur: 'Roman Urdu', roman: 'Roman Urdu' } }, { value: 'en', text: { en: 'English', ur: 'English', roman: 'English' } }]} />
        <button type="button" onClick={() => setTheme(dark ? 'light' : 'dark')} className={`tap flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl border border-line bg-surface font-bold ${ur ? cls('sm') : 'text-sm'}`} data-testid="phone-menu-theme">
          {dark ? <Sun size={18} /> : <Moon size={18} />}{pick(dark ? 'more.themeLight' : 'more.themeDark')}
        </button>
      </div>
    </div>,
    document.body,
  )
}
