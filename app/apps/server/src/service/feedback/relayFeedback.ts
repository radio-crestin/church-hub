import { backendUrl } from '../backend'

/** A picture of several MB on a church's slow upload: a minute, as every write. */
const RELAY_TIMEOUT_MS = 60_000

/**
 * Sends what a person wrote with the Feedback button on to Church Hub's
 * backend (`POST /feedback`), which checks it, keeps it privately and
 * limits it per address; its status and JSON answer come back unchanged.
 * It needs no password or token, so the app holds none.
 */
export async function relayFeedback(body: string) {
  const response = await fetch(backendUrl('/feedback'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(RELAY_TIMEOUT_MS),
  })
  const answer: unknown = await response
    .json()
    .catch(() => ({ error: `The backend answered ${response.status}` }))
  return { status: response.status, answer }
}
