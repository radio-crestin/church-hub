import { SERVICE_UNREACHABLE } from '~/features/backend-status'
import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { FeedbackPayload } from '../types'

/** Past the app server's own minute, so its answer is the one that counts. */
const SUBMIT_TIMEOUT_MS = 65_000

export type FeedbackResult = 'sent' | 'rateLimited' | 'unreachable' | 'error'

/** Sends it to the app's server, which passes it to Church Hub, privately. */
export async function submitFeedback(
  payload: FeedbackPayload,
): Promise<FeedbackResult> {
  const { status, body } = await fetchJsonWithStatus<{
    error?: string
    code?: string
  } | null>('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    timeout: SUBMIT_TIMEOUT_MS,
  })
  if (status === 201) return 'sent'
  if (body?.code === 'rate_limited') return 'rateLimited'
  if (body?.error === SERVICE_UNREACHABLE) return 'unreachable'
  return 'error'
}
