import { pendingRestoreFile } from './pendingRestoreFile'
import { writeJsonFile } from '../../../analysis/writeJsonFile'
import type { PendingRestore } from '../types'

/** Records a measurement's routing before it is written: what to put back if it never finishes. */
export function upsertPendingRestore(pending: PendingRestore): void {
  writeJsonFile(pendingRestoreFile(pending.consoleId), pending)
}
