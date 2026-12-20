import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Android/iOS shell around the same React build (ADR-004).
 * The bundled app talks to the cloud API: build with VITE_API_URL=https://<app-domain>.
 * The backend must allow the app origin `https://localhost` in CORS_ORIGINS.
 */
/** The offline app (ADR-196, MOBILESHOP_OFFLINE=1): its server is on the phone itself, reached over
 *  plain http at 127.0.0.1, so its pages are served over http too (no mixed content). */
const offline = process.env.MOBILESHOP_OFFLINE === '1'

const config: CapacitorConfig = {
  appId: 'pk.mobileshop.app',
  appName: 'Mobile Shop',
  webDir: 'dist',
  android: { allowMixedContent: offline },
  server: offline ? { androidScheme: 'http', cleartext: true } : { androidScheme: 'https' },
}

export default config
