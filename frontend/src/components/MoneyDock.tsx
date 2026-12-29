/** The two money buttons of a screen, fixed at the foot of it (shopkeepers 2026-12-17, ADR-185): on a
 *  phone right above the tabs, in a bar of their own, so they never lie over a row; on a computer at
 *  the foot of the page. The screen leaves room for the bar by itself. */

import type { ReactNode } from 'react'
import { Glossed, useLang } from './Bilingual'
import Say from './Say'

export interface DockButton { title: string; say: string; icon: ReactNode; tone: 'get' | 'give'; onClick: () => void; testid?: string }

export default function MoneyDock({ buttons }: { buttons: [DockButton, DockButton] }) {
  const { pick, ur, cls, dir } = useLang()
  return (
    <>
      <div className="h-14 lg:hidden" aria-hidden />
      <div dir={dir} className="money-dock fixed inset-x-0 z-10 mx-auto grid max-w-md grid-cols-2 gap-2 border-t border-line bg-ground px-4 py-2 md:max-w-none md:px-8 print:hidden lg:sticky lg:bottom-0 lg:mx-0 lg:max-w-none lg:px-0 lg:py-3" data-testid="money-dock">
        {buttons.map((b) => (
          <button key={b.title} type="button" onClick={b.onClick} data-testid={b.testid} className={`tap flex min-h-12 items-center justify-center gap-2 rounded-2xl px-2 py-1 text-center lg:min-h-14 ${b.tone === 'get' ? 'bg-in-fill text-white' : 'bg-out-fill text-white'}`}>
            <span className="shrink-0">{b.icon}</span>
            <span className="flex min-w-0 flex-col">
              <span className={ur ? `${cls('sm')} !leading-snug` : 'text-[13.5px] font-bold leading-tight lg:text-base'}><Glossed text={pick(b.title)} /></span>
              <span className="max-lg:hidden"><Say k={b.say} className="opacity-90" /></span>
            </span>
          </button>
        ))}
      </div>
    </>
  )
}
