import { fetchJsonWithStatus } from '~/utils/fetcher'

/** A chat request that must answer `expected`: its `data`, else an error. */
export async function chatRequest<T>(
  method: string,
  path: string,
  expected: number,
  payload?: unknown,
): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: T
    error?: string
  }>(path, {
    method,
    ...(payload !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  })
  if (status !== expected || body.data === undefined) {
    throw new Error(body.error ?? `${method} ${path} failed (HTTP ${status})`)
  }
  return body.data
}
