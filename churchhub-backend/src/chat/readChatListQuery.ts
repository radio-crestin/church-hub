import { SyncError } from '../sync/SyncError'
import { CHAT_MAX_WAIT_SECONDS } from './constants'

const WHOLE = /^\d{1,15}$/

/**
 * A list call's `after` (default 0), `wait` in seconds (default 0, at most
 * 25) and the `oldestSeq` the device knows (null when it gives none), or 400.
 */
export function readChatListQuery(query: (name: string) => string | undefined) {
  const after = query('after') ?? '0'
  const wait = query('wait') ?? '0'
  const oldestSeq = query('oldestSeq')
  if (!WHOLE.test(after)) throw new SyncError(400, 'invalid_request', 'after must be a seq')
  if (oldestSeq !== undefined && !WHOLE.test(oldestSeq)) throw new SyncError(400, 'invalid_request', 'oldestSeq must be a seq')
  if (!WHOLE.test(wait) || Number(wait) > CHAT_MAX_WAIT_SECONDS) {
    throw new SyncError(400, 'invalid_request', `wait must be 0 to ${CHAT_MAX_WAIT_SECONDS} seconds`)
  }
  return { after: Number(after), waitMs: Number(wait) * 1000, oldestSeq: oldestSeq === undefined ? null : Number(oldestSeq) }
}
