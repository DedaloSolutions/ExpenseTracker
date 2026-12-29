import { Capacitor, CapacitorHttp } from '@capacitor/core'
import type { PairResponse, PullResponse, PushResponse, SpacesResponse, TimeResponse } from '#shared/utils/sync'
import type { SyncTransport } from './engine'
import { SyncError } from './errors'

const TIMEOUT = 20_000

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE'
  token?: string
  body?: unknown
}

async function send(url: string, { method = 'GET', token, body }: RequestOptions): Promise<{ status: number, data: unknown }> {
  const headers: Record<string, string> = {}

  if (token)
    headers.Authorization = `Bearer ${token}`

  if (body !== undefined)
    headers['Content-Type'] = 'application/json'

  // Su Android la richiesta nativa permette anche un server HTTP nella rete di casa
  if (Capacitor.isNativePlatform())
    return CapacitorHttp.request({ url, method, headers, data: body, connectTimeout: TIMEOUT, readTimeout: TIMEOUT, responseType: 'json' })

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT)
  })

  return { status: response.status, data: response.status === 204 ? null : await response.json().catch(() => null) }
}

async function request<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { status, data } = await send(url, options).catch(() => {
    throw new SyncError('offline')
  })

  if (status === 401)
    throw new SyncError('unauthorized')

  if (status === 403)
    throw new SyncError('forbidden')

  if (status === 429)
    throw new SyncError('tooManyAttempts')

  if (status < 200 || status >= 300)
    throw new SyncError('server')

  return data as T
}

export function createHttpTransport(url: string, token: string): SyncTransport {
  return {
    time: () => request<TimeResponse>(`${url}/api/time`),
    spaces: () => request<SpacesResponse>(`${url}/api/sync/spaces`, { token }),
    push: (space, changes, cursor) => request<PushResponse>(`${url}/api/sync/push`, { method: 'POST', token, body: { space, changes, cursor } }),
    pull: (space, cursor) => request<PullResponse>(`${url}/api/sync/pull?space=${space}&cursor=${cursor}`, { token })
  }
}

export async function pairDevice(url: string, code: string, name: string): Promise<PairResponse> {
  try {
    return await request<PairResponse>(`${url}/api/pair`, { method: 'POST', body: { code, name } })
  } catch (error) {
    throw error instanceof SyncError && error.kind === 'unauthorized' ? new SyncError('invalidCode') : error
  }
}

export const unpairDevice = (url: string, token: string) =>
  request(`${url}/api/device`, { method: 'DELETE', token })
