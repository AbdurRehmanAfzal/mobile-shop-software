/** Which build this is, and whether the site has a newer one (2026-11-30, ADR-153). The Android
 *  app carries its build inside the APK and does not update itself; the site publishes its own
 *  mark as /version.json (`vite.config.ts`). In the browser the page is always the site's build,
 *  so only the app ever needs to ask. */

import { BASE } from './files'

export const APP_BUILD: string = typeof __APP_BUILD__ === 'string' ? __APP_BUILD__ : ''

/** a newer build is out when the site names a build and it is not this one */
export function isNewer(mine: string, site: unknown): boolean {
  return typeof site === 'string' && site.length >= 6 && !!mine && site !== mine
}

/** the site's build mark, or null when it cannot be read (offline, an older server) */
export async function siteBuild(): Promise<string | null> {
  try {
    const r = await fetch(`${BASE}/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null
    const j = (await r.json()) as { build?: unknown }
    return typeof j.build === 'string' ? j.build : null
  } catch {
    return null
  }
}

/** where the app's new file is */
export const APK_URL = `${BASE}/app.apk`
