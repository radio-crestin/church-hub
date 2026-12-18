import { fetchJsonWithStatus } from '~/utils/fetcher'
import { MixingRequestError } from './MixingRequestError'
import type { PlanText } from '../types'

/**
 * Calls /api/mixing/<path> (GET, or POST when there is a body) and returns its
 * `data`; throws MixingRequestError on any refusal. `timeoutMs`: for a call
 * that waits on purpose (a phone mic check), longer than the usual 15 s.
 */
export async function mixingRequest<T>(
  path: string,
  body?: unknown,
  method: 'PUT' | 'DELETE' | null = null,
  timeoutMs?: number,
): Promise<T> {
  const { status, body: answer } = await fetchJsonWithStatus<{
    data?: T
    error?: string
    code?: string
    source?: string
    said?: PlanText
  }>(`/api/mixing/${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers:
      body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    timeout: timeoutMs,
  })
  if (status >= 400) {
    throw new MixingRequestError(
      status,
      answer.error ?? `HTTP ${status}`,
      answer.data,
      { code: answer.code, source: answer.source, said: answer.said },
    )
  }
  return answer.data as T
}
