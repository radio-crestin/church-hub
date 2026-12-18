import { existsSync, realpathSync } from 'node:fs'
import { join, sep } from 'node:path'

import { DROPPED_FILES_DIR } from '../constants'

/**
 * Whether a path a viewer names is a file dropped on this session: inside
 * its `files/` folder once links are resolved, so a message can't hand the
 * agent any other file of this computer.
 */
export function isDroppedFile(sessionDir: string, path: string): boolean {
  const dir = join(sessionDir, DROPPED_FILES_DIR)
  if (!existsSync(path) || !existsSync(dir)) return false
  return realpathSync(path).startsWith(`${realpathSync(dir)}${sep}`)
}
