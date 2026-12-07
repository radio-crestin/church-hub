import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { AccountChurch } from './accountChurch'

/** This app's own device on Church Hub Cloud (server /api/sync/cloud/device). */
export interface ThisCloudDevice {
  churchId: string
  deviceId: string
  /** The church computer's own; on the web app, the church computer reached over the internet. */
  isServer: boolean
  /** A Church Hub admin opened it. */
  isAdmin: boolean
  /** Unix seconds its access ends; null: never. */
  expiresAt: number | null
}

async function get<T>(url: string): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: T
    error?: string
  }>(url)
  if (status >= 400 || body.data === undefined) {
    throw new Error(body.error ?? `HTTP ${status}`)
  }
  return body.data
}

export function fetchThisCloudDevice(): Promise<ThisCloudDevice> {
  return get('/api/sync/cloud/device')
}

/** The churches the owner signed in on this computer opens on the web app. */
export async function fetchOwnerAccountChurches(): Promise<{
  email: string
  churches: AccountChurch[]
}> {
  const answer = await get<{
    email: string
    churches: Omit<AccountChurch, 'access'>[]
  }>('/api/sync/cloud/owner/account-churches')
  return {
    email: answer.email,
    churches: answer.churches.map((church) => ({
      ...church,
      access: 'member',
    })),
  }
}
