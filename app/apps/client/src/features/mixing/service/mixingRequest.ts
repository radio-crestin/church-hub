import { fetchJsonWithStatus } from '~/utils/fetcher'
import { MixingRequestError } from './MixingRequestError'

/**
 * Calls /api/mixing/<path> (GET, or POST when there is a body) and returns its
 * `data`; throws MixingRequestError on any refusal.
 */
export async function mixingRequest<T>(
  path: string,
  body?: unknown,
  method: 'PUT' | 'DELETE' | null = null,
): Promise<T> {
  const { status, body: answer } = await fetchJsonWithStatus<{
    data?: T
    error?: string
    source?: string
  }>(`/api/mixing/${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers:
      body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (status >= 400) {
    throw new MixingRequestError(
      status,
      answer.error ?? `HTTP ${status}`,
      answer.data,
      answer.source,
    )
  }
  return answer.data as T
}
