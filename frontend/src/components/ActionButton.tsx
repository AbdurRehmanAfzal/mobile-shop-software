/** A big action that reads as a button at first sight (shopkeepers 2026-11-19, ADR-113): a filled
 *  colour, an icon in its own well, the name in bold with one line under it saying what it is for
 *  (`Say`, ADR-112), an arrow at the end, a shadow that lifts it off the page and a press-down
 *  when tapped. The "?" sits in the top corner, outside the button (a button inside a button is
 *  not allowed, and a tap on "?" must not start the action). */

import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { BiLabel, useLang } from './Bilingual'
import Say from './Say'

/** fill, icon well, arrow circle */
const TONES = {
  get: ['bg-in-fill text-white shadow-hero', 'bg-white/20 text-white', 'bg-white text-in-fill'],
  give: ['bg-out-fill text-white shadow-hero', 'bg-white/20 text-white', 'bg-white text-out-fill'],
  out: ['border-2 border-out/30 bg-out-tint text-ink shadow-[0_6px_18px_-10px_rgba(27,31,36,.45)]', 'bg-out-fill text-white', 'bg-out-fill text-white'],
  in: ['border-2 border-in/30 bg-in-tint text-ink shadow-[0_6px_18px_-10px_rgba(27,31,36,.45)]', 'bg-in-fill text-white', 'bg-in-fill text-white'],
} as const

export default function ActionButton({ tone, icon, title, say, onClick, help, testid }: { tone: keyof typeof TONES; icon: ReactNode; title: string; say: string; onClick: () => void; help?: ReactNode; testid?: string }) {
  const { dir } = useLang()
  const Arrow = dir === 'rtl' ? ChevronLeft : ChevronRight
  const [fill, well, arrow] = TONES[tone]
  const dark = tone === 'get' || tone === 'give'
  return (
    <div className="relative">
      <button type="button" onClick={onClick} data-testid={testid} className={`tap flex min-h-[88px] w-full items-stretch gap-3 rounded-3xl p-3 text-start transition-transform duration-100 hover:brightness-[1.04] active:translate-y-0.5 active:scale-[.99] ${fill}`}>
        <span className={`well h-12 w-12 shrink-0 self-center ${well}`}>{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1">
          <BiLabel text={title} size="md" bold tone="text-current" />
          <Say k={say} className={dark ? 'opacity-90' : 'text-ink/75'} />
        </span>
        {/* the arrow sits low so the "?" has the top corner */}
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-full ${arrow}`} aria-hidden><Arrow size={20} /></span>
      </button>
      {help ? <span className={`absolute end-2 top-1.5 ${dark ? '[&_button]:text-current' : ''} ${dark ? 'text-white' : ''}`}>{help}</span> : null}
    </div>
  )
}
