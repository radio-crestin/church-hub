import { mkdirSync } from 'node:fs'

import { openInFileManager } from '../../utils/openInFileManager'
import { getLogsDir } from '../../utils/paths'

/**
 * Opens the logs folder in this computer's file manager. Made first when it
 * isn't there yet (a fresh install): a missing folder can't be opened.
 */
export async function openLogsFolder(): Promise<{ path: string }> {
  const dir = getLogsDir()
  mkdirSync(dir, { recursive: true })
  await openInFileManager(dir)
  return { path: dir }
}
