import { type LiveTarget, liveUrl } from '../live-sync/liveUrl'

/** Signaling is tiny: an answer slower than this is lost. */
const TIMEOUT_MS = 10_000

/**
 * POSTs `body` to the church's live route `path` (the signal relay, a
 * ticket); its status and JSON answer. Throws when the backend can't be
 * reached.
 */
export async function meshRequest<T>(
  target: LiveTarget,
  headers: Record<string, string>,
  path: string,
  body: unknown,
): Promise<{ status: number; body: T | null }> {
  const response = await fetch(liveUrl(target, path), {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const json = response.status === 204 ? null : await response.json()
  return { status: response.status, body: json as T | null }
}
