import { SyncError } from '../sync/SyncError'
import { LIVE_ID_PATTERN } from './constants'
import { parseLiveState } from './parseLiveState'

const invalid = (message: string) => new SyncError(400, 'invalid_request', message)

/** A PUT's body `{ id, state, peerId? }`, or 400 invalid_request. */
export function parseLivePut(body: unknown): { id: string; state: object; peerId: string | null } {
  const { id, state, peerId } = (body ?? {}) as Record<string, unknown>
  if (typeof id !== 'string' || !LIVE_ID_PATTERN.test(id)) {
    throw invalid('id must be 8 to 64 base64url characters')
  }
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw invalid('state must be a JSON object')
  }
  if (peerId != null && (typeof peerId !== 'string' || !LIVE_ID_PATTERN.test(peerId))) {
    throw invalid('peerId must be 8 to 64 base64url characters')
  }
  return { id, state: parseLiveState(state), peerId: (peerId as string | null | undefined) ?? null }
}
