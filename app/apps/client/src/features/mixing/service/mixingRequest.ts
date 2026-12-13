import { fetchJsonWithStatus } from '~/utils/fetcher'
import { MixingRequestError } from './MixingRequestError'

/** Calls /api/mixing/<path> and returns its `data`; throws MixingRequestError on any refusal. */
export async function mixingRequest<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  const { status, body: answer } = await fetchJsonWithStatus<{
    data?: T
    error?: string
  }>(`/api/mixing/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers:
      body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (status >= 400) {
    throw new MixingRequestError(
      status,
      answer.error ?? `HTTP ${status}`,
      answer.data,
    )
  }
  return answer.data as T
}
