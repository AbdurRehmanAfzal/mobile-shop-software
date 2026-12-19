/** What is being sent on WhatsApp (ADR-180). Every screen opens the one sheet with a tap:
 *  `openWa({ kind: 'sale', id })`. The message is the server's (`GET /share/message`, or the
 *  report's own address with `rmsg=`), so the same thing is said everywhere and the figures are
 *  the document's. Nothing is sent from here: WhatsApp opens with the text and the user sends it. */

import { create } from 'zustand'
import { waNumber } from './phone'

export type WaDoc = 'sale' | 'purchase' | 'return' | 'payment' | 'party' | 'loan' | 'repair' | 'lab' | 'plan' | 'item' | 'order'
export type WaLang = 'en' | 'ur' | 'roman'
export interface WaMessage { text: string; name: string | null; phone: string | null; has_cost: boolean }
export type WaSrc =
  | { kind: WaDoc; id: string }
  /** a report: its address without `format`, its file name, the files it comes as, and how the
   *  other ways of sharing (Excel, CSV, another app) are opened */
  | { path: string; name: string; formats: string[]; other?: () => void }

interface WaState { src: WaSrc | null; open: (src: WaSrc) => void; close: () => void }
export const useWa = create<WaState>()((set) => ({ src: null, open: (src) => set({ src }), close: () => set({ src: null }) }))
export const openWa = (src: WaSrc) => useWa.getState().open(src)

/** the document's own A4 page, sent as a PDF beside the message */
const PAGE: Partial<Record<WaDoc, (id: string) => string>> = {
  sale: (id) => `/api/v1/sales/${id}/receipt?format=a4`,
  return: (id) => `/api/v1/returns/${id}/receipt?format=a4`,
  payment: (id) => `/api/v1/payments/${id}/receipt?format=a4`,
  repair: (id) => `/api/v1/repairs/${id}/job-sheet?x=1`,
}
const join = (path: string, q: string) => `${path}${path.includes('?') ? '&' : '?'}${q}`
/** printed pages are in English or Urdu; Roman Urdu readers get the English page */
const page = (lang: WaLang) => (lang === 'ur' ? 'ur' : 'en')

/** where the message comes from; cost and profit stay out of a report's message unless asked for */
export function messageUrl(src: WaSrc, lang: WaLang, cost: boolean): string {
  if ('kind' in src) return `/api/v1/share/message?kind=${src.kind}&id=${src.id}&lang=${lang}`
  const fmt = src.formats.includes('csv') ? 'csv' : src.formats[0]
  return join(src.path, `format=${fmt}&lang=${page(lang)}&rmsg=${lang}${cost ? '' : '&rnocost=1'}`)
}

/** the PDF that can go with it, when there is one */
export function pdfUrl(src: WaSrc, lang: WaLang, cost: boolean): string | null {
  if ('kind' in src) {
    const p = PAGE[src.kind]?.(src.id)
    return p ? join(p, `lang=${page(lang)}`) : null
  }
  return src.formats.includes('pdf') ? join(src.path, `format=pdf&lang=${page(lang)}${cost ? '' : '&rnocost=1'}`) : null
}

/** the person's chat, or WhatsApp's own list of chats when there is no number */
export function waLink(phone: string | null | undefined, text: string): string {
  return `https://wa.me/${phone ? waNumber(phone) : ''}?text=${encodeURIComponent(text)}`
}
