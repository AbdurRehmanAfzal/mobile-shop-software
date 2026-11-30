/** Open an address outside the app: WhatsApp, the PTA site, a message link (2026-11-30, ADR-153).
 *  In the browser a new tab; in the Android app the phone's own handler (WhatsApp, Chrome) — a
 *  plain `window.open` there stays inside the app's own window and can replace the screen. */

import { Capacitor } from '@capacitor/core'

export function openExternal(url: string): void {
  if (Capacitor.isNativePlatform()) {
    void import('@capacitor/app-launcher').then(({ AppLauncher }) => AppLauncher.openUrl({ url })).catch(() => { window.location.href = url })
    return
  }
  window.open(url, '_blank', 'noopener')
}
