import { fetcher } from '~/utils/fetcher'
import type { UsageDataAnswer } from '../../../../../server/src/service/analytics/types'

export type { UsageDataAnswer }

const CACHE_KEY = 'church-hub:usage-data'

/** The church computer's own answer, sent only to its own windows. */
export interface ComputerConsent {
  answer: UsageDataAnswer | null
  deviceId: string | null
}

/** GET /api/analytics: the installation's switch and id (routes/analytics.ts). */
export interface AnalyticsConsent {
  enabled: boolean
  installId: string
  computer?: ComputerConsent
}

/**
 * The last answer the server gave on this device, so PostHog starts (or
 * stays off) at once on the next load. Null on a device that never asked.
 */
export function getCachedConsent(): AnalyticsConsent | null {
  const raw = localStorage.getItem(CACHE_KEY)
  return raw ? (JSON.parse(raw) as AnalyticsConsent) : null
}

function cacheConsent(consent: AnalyticsConsent): AnalyticsConsent {
  localStorage.setItem(CACHE_KEY, JSON.stringify(consent))
  return consent
}

async function send(
  path: string,
  body: Record<string, boolean>,
): Promise<AnalyticsConsent> {
  const response = await fetcher<{ data?: AnalyticsConsent; error?: string }>(
    path,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  )
  if (!response.data) throw new Error(response.error ?? 'Could not save')
  return cacheConsent(response.data)
}

export async function fetchConsent(): Promise<AnalyticsConsent> {
  const { data } = await fetcher<{ data: AnalyticsConsent }>('/api/analytics')
  return cacheConsent(data)
}

/** PUT /api/analytics: the installation's switch, for every device. */
export const saveConsent = (enabled: boolean) =>
  send('/api/analytics', { enabled })

/** PUT /api/analytics/computer: the church computer's own answer. */
export const saveComputerAnswer = (accepted: boolean) =>
  send('/api/analytics/computer', { accepted })
