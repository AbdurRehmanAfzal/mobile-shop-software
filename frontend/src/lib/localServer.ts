/** The offline Android app (2026-12-20, ADR-196): the shop's server runs inside the app, on the
 *  phone, and needs a few seconds after the app opens. Only a build made with `VITE_OFFLINE=1`
 *  (the offline APK) waits for it; the website and the ordinary app never run any of this. */

import { BASE } from './files'

export const OFFLINE_APP: boolean = import.meta.env.VITE_OFFLINE === '1'

/** the same names as backend/app/android.py and the app's LocalServer.java */
const ERROR_PATH = 'mobileshop/start-error.txt'

/** does the phone's own server answer yet? */
export async function serverUp(): Promise<boolean> {
  try {
    const r = await fetch(`${BASE}/health`, { cache: 'no-store' })
    return r.ok
  } catch {
    return false
  }
}

/** why the server did not start, as it wrote it down; null while there is nothing */
export async function startError(): Promise<string | null> {
  try {
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem')
    const { data } = await Filesystem.readFile({ path: ERROR_PATH, directory: Directory.Data, encoding: Encoding.UTF8 })
    return typeof data === 'string' && data.trim() ? data : null
  } catch {
    return null // no such file: nothing went wrong
  }
}
