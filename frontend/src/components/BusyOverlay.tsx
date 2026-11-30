/** The "please wait" screen while a PDF, a file or a print page is being made (ADR-152). It covers
 *  the page so a second tap does not start the same file twice, and says which step is running. */

import { useBusy } from '@/lib/busy'
import { useLang } from './Bilingual'

export default function BusyOverlay() {
  const { pick, ur, cls } = useLang()
  const n = useBusy((s) => s.n)
  const step = useBusy((s) => s.step)
  const page = useBusy((s) => s.page)
  const pages = useBusy((s) => s.pages)
  if (!n) return null
  const line = step === 'pages' && pages ? pick('busy.pages').replace('{{i}}', String(page)).replace('{{n}}', String(pages)) : pick(`busy.${step}`)
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/55 p-6 backdrop-blur-[2px]" role="alertdialog" aria-busy="true" aria-label={pick('busy.title')} data-testid="busy-overlay">
      <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-3xl bg-surface p-6 text-center shadow-hero">
        {/* a transform animation: it keeps turning while the page is being drawn */}
        <span className="h-12 w-12 animate-spin rounded-full border-4 border-line border-t-emerald" aria-hidden />
        <span className={`font-extrabold text-ink ${ur ? cls('md') : 'text-lg'}`}>{pick('busy.title')}</span>
        <span className={`text-ink ${ur ? cls('sm') : 'text-sm font-semibold'}`} data-testid="busy-step"><span dir={step === 'pages' ? 'auto' : undefined}>{line}</span></span>
        {step === 'pages' && pages > 1 ? (
          <span className="h-2 w-full overflow-hidden rounded-full bg-line" aria-hidden><span className="block h-full rounded-full bg-emerald transition-[width]" style={{ width: `${Math.round((page / pages) * 100)}%` }} /></span>
        ) : null}
        <span className={`text-muted ${ur ? cls('sm') : 'text-xs font-semibold'}`}>{pick('busy.hint')}</span>
      </div>
    </div>
  )
}
