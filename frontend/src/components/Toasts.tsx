/** The short "done" messages (ADR-152), bottom of the screen, gone by themselves after a few
 *  seconds. They never take a tap away from the page (pointer-events: none). The words are drawn
 *  from the element's own label (CSS `attr()`), so a message such as "Purchase saved" does not
 *  become a second piece of text on a screen that already says so itself. */

import { CheckCircle2, CloudOff } from 'lucide-react'
import { useToasts } from '@/lib/toast'
import { useLang } from './Bilingual'

export default function Toasts() {
  const { pick, ur, cls } = useLang()
  const items = useToasts((s) => s.items)
  if (!items.length) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[75] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:pe-6" data-testid="toasts">
      {items.map((t) => (
        <div key={t.id} role="status" aria-live="polite" aria-label={pick(t.key)} data-text={pick(t.key)} data-key={t.key} data-testid="toast" className={`toast-in flex max-w-full items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-ground shadow-hero after:content-[attr(data-text)] ${ur ? cls('sm') : 'text-sm font-bold'}`}>
          {t.tone === 'info' ? <CloudOff size={18} className="shrink-0 text-gold" /> : <CheckCircle2 size={18} className="shrink-0 text-emerald" />}
        </div>
      ))}
    </div>
  )
}
