import { getCloudIdentity } from './cloudIdentityStore'
import type { ChangeNotice } from './committedChanges'
import { createHeardNotices, type NoticeSource } from './heardNotices'
import { hasNoticedChanges, noteChanges } from './noticedChanges'
import { runCloudSyncCycle } from './runCloudSyncCycle'
import { retryDelay } from '../../backend/retryDelay'
import { nextSyncRetryAt } from '../scheduler'

/** Cycles in a row one catch-up runs at most. */
const MAX_ROUNDS = 3
/** After a catch-up that failed, notices wait 15 s, 30 s … 5 min. */
const FAILED_BACKOFF = { firstMs: 15 * 1000, maxMs: 5 * 60 * 1000 }

let catchingUp = false
const heard = createHeardNotices()
let failuresInARow = 0
let retryAt = 0

/** While cycles fail, the scheduler's backoff (or this one's) decides when to read. */
const backingOff = (now: number) =>
  now < retryAt || now < (nextSyncRetryAt() ?? 0)

/**
 * Another device committed `notice` (`from` the backend's live stream, or
 * a mesh peer): unless this device has it already, or caught up on that
 * very notice already, a cycle runs now instead of at the next poll.
 * Notices that come while one runs are caught up by one more cycle, never
 * one each (each cycle takes the newest as it starts). While cycles fail,
 * notices don't add any.
 */
export async function catchUpChanges(
  notice: ChangeNotice,
  from: NoticeSource,
): Promise<void> {
  if (heard.has(notice)) return
  const identity = await getCloudIdentity()
  if (!identity || identity.seq >= notice.seq) return
  heard.remember(notice)
  noteChanges(notice, from)
  if (catchingUp || backingOff(Date.now())) return
  catchingUp = true
  try {
    for (let round = 0; hasNoticedChanges() && round < MAX_ROUNDS; round++) {
      const result = await runCloudSyncCycle({ waitsItsTurn: true })
      if (!result.success && !result.skipped) {
        failuresInARow++
        retryAt = Date.now() + retryDelay(failuresInARow, FAILED_BACKOFF)
        return
      }
      failuresInARow = 0
    }
  } finally {
    catchingUp = false
  }
}
