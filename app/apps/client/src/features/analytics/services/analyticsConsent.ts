import { fetcher } from '~/utils/fetcher'
import type { UsageDataAnswer } from '../../../../../server/src/service/analytics/types'

export type { UsageDataAnswer }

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
  return response.data
}

/** Never kept: PostHog starts only on an answer the server gave in this session. */
export async function fetchConsent(): Promise<AnalyticsConsent> {
  const { data } = await fetcher<{ data: AnalyticsConsent }>('/api/analytics')
  return data
}

/** PUT /api/analytics: the installation's switch, for every device. */
export const saveConsent = (enabled: boolean) =>
  send('/api/analytics', { enabled })

/** PUT /api/analytics/computer: the church computer's own answer. */
export const saveComputerAnswer = (accepted: boolean) =>
  send('/api/analytics/computer', { accepted })
