import { pendingRestoreFile } from './pendingRestoreFile'
import { readJsonOrNull } from '../../store/readJsonOrNull'
import type { PendingRestore } from '../types'

/** The routing a measurement on this console left to put back, if any. */
export function readPendingRestore(consoleId: string): PendingRestore | null {
  return readJsonOrNull(pendingRestoreFile(consoleId))
}
