/** Minimal typed API client: bearer token, X-Shop-Id, one automatic refresh on 401, bilingual errors. */

import { hideHeader } from './hide'
import { deviceKey } from './deviceKey'
import { useAuth } from './auth'
import { useOffline } from './offline'
import { unlockToken, usePrivacy } from './privacy'
import { announce } from './toast'

const BASE = import.meta.env.VITE_API_URL?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  code: string
  messageEn: string
  messageUr: string
  status: number
  details: unknown

  constructor(status: number, body: { code: string; message_en: string; message_ur: string; details?: unknown }) {
    super(body.message_en)
    this.status = status
    this.code = body.code
    this.messageEn = body.message_en
    this.messageUr = body.message_ur
    this.details = body.details
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
export interface ApiOpts { auth?: boolean; idempotencyKey?: string; shopId?: string | null }
const OFFLINE = { code: 'offline', message_en: 'No internet connection. Check the network and try again.', message_ur: 'انٹرنیٹ نہیں ہے۔ نیٹ ورک چیک کر کے دوبارہ کوشش کریں۔' }

async function rawRequest<T>(method: Method, path: string, body?: unknown, auth = true, opts: ApiOpts = {}): Promise<T> {
  const state = useAuth.getState()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && state.accessToken) headers.Authorization = `Bearer ${state.accessToken}`
  const shopId = opts.shopId ?? state.activeShopId
  if (auth && shopId) headers['X-Shop-Id'] = shopId
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey
  headers['X-Device-Key'] = deviceKey() // login security (ADR-080)
  const unlock = auth ? unlockToken() : null // the owner's PIN lock is open (ADR-147)
  if (unlock) headers['X-Unlock'] = unlock
  const hide = hideHeader() // ADR-167: what the eye hides on this screen
  if (hide) headers['X-Hide'] = hide

  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    // the network, not the server: offline mode (lib/offline.ts) takes over
    useOffline.getState().setOnline(false)
    throw new ApiError(0, OFFLINE)
  }
  if (!useOffline.getState().online) useOffline.getState().setOnline(true)
  if (res.status === 204) return undefined as T
  const text = await res.text()
  const json = text ? JSON.parse(text) : null
  if (!res.ok) {
    const err = json?.error ?? {
      code: 'http_error',
      message_en: res.statusText || 'Request failed',
      message_ur: 'درخواست ناکام ہوئی',
    }
    throw new ApiError(res.status, err)
  }
  return json as T
}

let refreshing: Promise<boolean> | null = null

async function tryRefresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const { refreshToken, setTokens, logout } = useAuth.getState()
      if (!refreshToken) return false
      try {
        const tokens = await rawRequest<{ access_token: string; refresh_token: string }>(
          'POST',
          '/api/v1/auth/refresh',
          { refresh_token: refreshToken },
          false,
        )
        setTokens(tokens)
        return true
      } catch {
        logout()
        return false
      } finally {
        refreshing = null
      }
    })()
  }
  return refreshing
}

export async function api<T>(method: Method, path: string, body?: unknown, opts: ApiOpts = {}): Promise<T> {
  const auth = opts.auth ?? true
  // ADR-152: a write the server accepted is said on the screen ("Stock added", "Payment saved")
  const done = (r: T): T => { if (auth) announce(method, path); return r }
  try {
    return done(await rawRequest<T>(method, path, body, auth, opts))
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && auth && e.code !== 'bad_credentials') {
      if (await tryRefresh()) return done(await rawRequest<T>(method, path, body, auth, opts))
    }
    // ADR-147: the owner's PIN lock is closed on this — ask for the PIN; what the screen holds stays
    if (e instanceof ApiError && e.status === 403 && e.code === 'locked') usePrivacy.getState().setAsk(true)
    throw e
  }
}

export const get = <T>(path: string) => api<T>('GET', path)
export const post = <T>(path: string, body?: unknown, opts?: { auth?: boolean }) => api<T>('POST', path, body, opts)
export const patch = <T>(path: string, body?: unknown) => api<T>('PATCH', path, body)
