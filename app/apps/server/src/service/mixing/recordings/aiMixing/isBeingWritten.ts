import { statSync } from 'node:fs'

import { readManifest } from './readManifest'
import { isProcessRunning } from '../../../../utils/isProcessRunning'

/** No service lasts this long: past it, the process id in an old recording is another program's. */
const LONGEST_MS = 12 * 60 * 60_000

/** Whether AI Mixing records or imports it right now; `dir` is one of this computer's own (ownRecordingFolders). */
export function isBeingWritten(dir: string): boolean {
  if (Date.now() - statSync(dir).mtimeMs > LONGEST_MS) return false
  const { status, pid } = readManifest(dir).manifest
  return (
    (status === 'recording' || status === 'importing') &&
    pid !== undefined &&
    isProcessRunning(pid)
  )
}
