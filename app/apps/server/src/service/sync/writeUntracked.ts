import { withTriggersSuppressed } from './syncStateStore'
import { getRawDatabase } from '../../db'
import { saveInBackground } from '../../db/writeTurns'

/**
 * One piece of what a sync writes, in its turn and in one transaction, not
 * tracked as an edit made here. The flag that says so is set and cleared
 * inside the transaction: no other connection ever sees it on.
 */
export function writeUntracked(piece: () => void): Promise<void> {
  return saveInBackground(() =>
    getRawDatabase()
      .transaction(() => withTriggersSuppressed(piece))
      .immediate(),
  )
}
