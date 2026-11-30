/** Which channel brought a visitor to a public page (ADR-156). The link's `utm_source` says it
 *  ("?utm_source=facebook"), else the kind of site the visitor came from, else "direct". It is
 *  remembered for the browser tab only, sent once per page, and nothing about the visitor goes
 *  with it. A logged-in user and the Android app are never counted. */

import { Capacitor } from '@capacitor/core'
import { post } from './api'
import { useAuth } from './auth'

const KEY = 'visit.src'
const SEEN = 'visit.seen'
const SITES: [RegExp, string][] = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, 'x'],
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, 'chatgpt'],
  [/(^|\.)perplexity\.ai$/, 'perplexity'],
  [/(^|\.)gemini\.google\.com$/, 'gemini'],
  [/(^|\.)oopsolutions\.com$/, 'oopsolutions'],
]

/** the source of a visit from the page's address and where the visitor came from */
export function sourceFrom(search: string, referrer: string, ownHost: string): string {
  const utm = new URLSearchParams(search).get('utm_source')?.trim().toLowerCase()
  if (utm && /^[a-z0-9][a-z0-9_.-]{0,39}$/.test(utm)) return utm
  let host = ''
  try {
    host = referrer ? new URL(referrer).hostname.toLowerCase() : ''
  } catch {
    host = ''
  }
  if (!host || host === ownHost) return 'direct'
  if (/(^|\.)gemini\.google\.com$/.test(host)) return 'gemini'
  return SITES.find(([re]) => re.test(host))?.[1] ?? 'other-site'
}

function store(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

/** this tab's source: decided on the first public page and kept while the visitor moves on */
export function visitSource(): string {
  const s = store()
  const kept = s?.getItem(KEY)
  if (kept) return kept
  const src = sourceFrom(window.location.search, document.referrer, window.location.hostname)
  try {
    s?.setItem(KEY, src)
  } catch {
    /* private window: the source is worked out again on the next page */
  }
  return src
}

/** count this public page once for this tab; never throws, never waits */
export function countVisit(path: string): void {
  if (Capacitor.isNativePlatform() || useAuth.getState().accessToken) return
  const s = store()
  const seen = (s?.getItem(SEEN) ?? '').split('|')
  if (seen.includes(path)) return
  try {
    s?.setItem(SEEN, [...seen.filter(Boolean), path].join('|'))
  } catch {
    /* counted again on a reload, at worst */
  }
  void post('/api/v1/public/visit', { path, source: visitSource() }, { auth: false }).catch(() => undefined)
}
