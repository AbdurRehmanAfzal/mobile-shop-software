/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { fileURLToPath, URL } from 'node:url'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import seoPages from './seo-pages'

/** 2026-11-30 (ADR-153): a mark of this build's own sources. The Android app carries its build
 *  inside the APK and does not update itself; the site publishes its mark as /version.json, and
 *  the app compares the two to say "a new version is ready". It is a hash of the source files, so
 *  the APK and the site built from the same commit carry the same mark whatever machine built
 *  them (line ends are evened out), and it changes only when the app itself changes. */
function buildMark(): string {
  const root = fileURLToPath(new URL('.', import.meta.url))
  const files: string[] = []
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const p = join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else files.push(p)
    }
  }
  walk(join(root, 'src'))
  files.push(join(root, 'index.html'), join(root, 'package.json'))
  const h = createHash('sha256')
  for (const f of files) {
    h.update(f.slice(root.length).split('\\').join('/'))
    h.update(readFileSync(f).toString('latin1').split('\r\n').join('\n'), 'latin1')
  }
  return h.digest('hex').slice(0, 12)
}
const BUILD = buildMark()

// `npm run dev:phone` (port 5174): https on the Wi-Fi link (self-signed), because a phone browser opens the camera
// inside the page only on https. Without it Android leaves the page for the camera app and may reload it.
export default defineConfig(({ mode }) => ({
  define: { __APP_BUILD__: JSON.stringify(BUILD) },
  plugins: [
    react(),
    // ADR-153: the site says which build it is (the Android app asks, to offer its update)
    { name: 'build-mark', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) }) } },
    // ADR-115: each shop-kind address of the landing page gets its own HTML head (not inside the APK)
    mode === 'native' ? null : seoPages(),
    mode === 'phone' ? basicSsl() : null,
    // the Android app (`vite build --mode native`) ships its files inside the APK: no service worker,
    // which could otherwise keep showing an older version after the app is updated
    mode === 'native' ? null : VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Mobile Shop · موبائل شاپ',
        short_name: 'Mobile Shop',
        description: 'Mobile shop management: stock, sales, used-mobile verification, repairs, accounts.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F4F3EE',
        theme_color: '#0E1613',
        lang: 'ur',
        dir: 'rtl',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell only. Shop data (API, uploads) is never cached: it is per-tenant and sensitive.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // the landing page's screenshots are for visitors, not the shop's phones (13 MB of data)
        globIgnores: ['landing/**'],
        navigateFallback: '/index.html',
        // the files for search / answer engines and the Android app are real files, never the app
        navigateFallbackDenylist: [/^\/api\//, /^\/health/, /^\/(robots\.txt|sitemap\.xml|llms\.txt|app\.apk|MobileShop-Setup\.exe)$/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rollupOptions: {
      output: {
        // each language in its own file: with a "?" and an example on every field (docs/33) the texts
        // are large, and one bundle would pass the 2 MB a service worker precaches (offline start)
        manualChunks: (id: string) => {
          const m = id.match(/i18n[\\/]locales[\\/](\w+)\.json/)
          return m ? `locale-${m[1]}` : undefined
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
      '/health': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
