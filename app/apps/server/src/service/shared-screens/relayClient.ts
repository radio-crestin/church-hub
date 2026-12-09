import type { SharedScreenSnapshot } from './types'
import { getSignalingBaseUrl } from '../signaling/signalingBaseUrl'

/** A relay that doesn't answer within this is tried again at the next change. */
const TIMEOUT_MS = 10_000

/**
 * The PC's calls to the shared screens' relay (churchhub-backend
 * routes/sharedScreens), each with the channel's publish key.
 */
function call(publishKey: string, path: string, init: RequestInit = {}) {
  return fetch(`${getSignalingBaseUrl()}/shared-screens/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${publishKey}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

export async function putBlob(
  publishKey: string,
  channel: string,
  hash: string,
  text: string,
): Promise<boolean> {
  const response = await call(publishKey, `${channel}/blobs/${hash}`, {
    method: 'PUT',
    body: text,
  })
  return response.ok
}

/**
 * Names the church's bucket object of a gallery file the screen shows: its
 * viewers read it through the relay, never learning the church's path.
 */
export async function putMediaKey(
  publishKey: string,
  channel: string,
  hash: string,
  key: string,
  expiresAt: number | null,
): Promise<boolean> {
  const response = await call(publishKey, `${channel}/media/${hash}`, {
    method: 'PUT',
    body: JSON.stringify({ key, expiresAt }),
  })
  return response.ok
}

/**
 * Sends the snapshot; the relay's status and, when it took it, its viewers
 * and the id of the store it keeps blobs in (new once it lost them).
 */
export async function putSnapshot(
  publishKey: string,
  channel: string,
  snapshot: SharedScreenSnapshot,
): Promise<{ status: number; viewers: number | null; store: string | null }> {
  const response = await call(publishKey, `${channel}/snapshot`, {
    method: 'PUT',
    body: JSON.stringify(snapshot),
  })
  if (!response.ok) {
    return { status: response.status, viewers: null, store: null }
  }
  const { viewers, store } = (await response.json()) as {
    viewers: number
    store?: string
  }
  return { status: response.status, viewers, store: store ?? null }
}

/** How many watch the channel through the relay now, or null when unknown. */
export async function relayViewers(
  publishKey: string,
  channel: string,
): Promise<number | null> {
  try {
    const response = await call(publishKey, `${channel}/viewers`)
    if (!response.ok) return null
    return ((await response.json()) as { viewers: number }).viewers
  } catch {
    return null
  }
}

/** Revokes the channel: the relay tells its viewers at once. */
export async function deleteChannel(
  publishKey: string,
  channel: string,
): Promise<boolean> {
  const response = await call(publishKey, channel, { method: 'DELETE' })
  return response.ok
}
