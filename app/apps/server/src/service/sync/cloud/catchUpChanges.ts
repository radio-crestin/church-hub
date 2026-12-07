import { getCloudIdentity } from './cloudIdentityStore'
import type { ChangeNotice } from './committedChanges'
import { hasNoticedChanges, noteChanges } from './noticedChanges'
import { runCloudSyncCycle } from './runCloudSyncCycle'

/** Cycles in a row one catch-up runs at most. */
const MAX_ROUNDS = 3

let catchingUp = false

/**
 * Another device committed `notice` (the mesh, or the backend's live
 * stream): unless this device has it already, a cycle runs now instead of
 * at the next poll. Notices that come while one runs are caught up by one
 * more cycle, never one each (each cycle takes the newest as it starts).
 */
export async function catchUpChanges(notice: ChangeNotice): Promise<void> {
  const identity = await getCloudIdentity()
  if (!identity || identity.seq >= notice.seq) return
  noteChanges(notice)
  if (catchingUp) return
  catchingUp = true
  try {
    for (let round = 0; hasNoticedChanges() && round < MAX_ROUNDS; round++) {
      await runCloudSyncCycle({ waitsItsTurn: true })
    }
  } finally {
    catchingUp = false
  }
}
