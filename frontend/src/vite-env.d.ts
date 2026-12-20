/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  /** '1' only in the offline Android app's build (ADR-196) */
  readonly VITE_OFFLINE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
declare const __APP_BUILD__: string
