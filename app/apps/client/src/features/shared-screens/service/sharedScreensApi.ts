import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { SharedScreenInfo } from '../types'

export interface ShareScreenInput {
  screenId: number
  /** Hours the link works; null: until revoked. */
  expiresInHours: number | null
  followHidden: boolean
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: T
    error?: string
  }>(url, init)
  if (status >= 400 || body.data === undefined) {
    throw new Error(body.error ?? `Shared screens request failed (${status})`)
  }
  return body.data
}

/** A screen's links that stand, with how many watch each now. */
export const listSharedScreens = (screenId: number) =>
  request<SharedScreenInfo[]>(`/api/shared-screens?screenId=${screenId}`)

export const shareScreen = (input: ShareScreenInput) =>
  request<SharedScreenInfo>('/api/shared-screens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

export const unshareScreen = (id: string) =>
  request<{ revoked: boolean }>(`/api/shared-screens/${id}`, {
    method: 'DELETE',
  })

/** Shows the screen's newest link as a QR code on it, or its content again. */
export const showShareQr = (screenId: number, shown: boolean) =>
  request<{ screenId: number; url: string | null }>('/api/shared-screens/qr', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ screenId, shown }),
  })
