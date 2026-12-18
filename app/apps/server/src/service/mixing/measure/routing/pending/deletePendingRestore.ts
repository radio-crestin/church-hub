import { rmSync } from 'node:fs'

import { pendingRestoreFile } from './pendingRestoreFile'

/** The routing was put back: nothing pending on this console. */
export function deletePendingRestore(consoleId: string): void {
  rmSync(pendingRestoreFile(consoleId), { force: true })
}
